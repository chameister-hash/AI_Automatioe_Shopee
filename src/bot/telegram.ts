/**
 * Telegram Bot Service
 * Handles bot interactions and message routing
 * Based on SRS FR-001 (Telegram Bot Interface)
 */

import { Telegraf, Context } from 'telegraf';
import { message } from 'telegraf/filters';
import config from '../config';
import logger from '../utils/logger';
import { UserRequest, TelegramImage, Notification, NotificationType } from '../types';
import { validateInput } from '../utils/validation';
import { formatErrorForUser } from '../utils/errors';

export class TelegramBot {
  private bot: Telegraf;
  private messageHandlers: Map<string, (request: UserRequest) => Promise<void>>;

  constructor() {
    this.bot = new Telegraf(config.telegram.botToken);
    this.messageHandlers = new Map();
    this.setupHandlers();
  }

  /**
   * Setup bot command and message handlers
   */
  private setupHandlers(): void {
    // Start command
    this.bot.command('start', async (ctx) => {
      await this.handleStart(ctx);
    });

    // Help command
    this.bot.command('help', async (ctx) => {
      await this.handleHelp(ctx);
    });

    // Message with photo
    this.bot.on(message('photo'), async (ctx) => {
      await this.handlePhotoMessage(ctx);
    });

    // Text message
    this.bot.on(message('text'), async (ctx) => {
      await this.handleTextMessage(ctx);
    });

    // Error handling
    this.bot.catch((err, ctx) => {
      logger.error('Bot error', { error: err, user_id: ctx.from?.id });
    });
  }

  /**
   * Handle /start command
   */
  private async handleStart(ctx: Context): Promise<void> {
    const welcomeMessage = `
🎉 ยินดีต้อนรับสู่ระบบสร้างวีดีโอ Shopee Affiliate อัตโนมัติ!

📹 วิธีใช้งาน:
1. ส่ง link สินค้าจาก Shopee
2. แนบรูปสินค้าหรือ screenshot หน้าสินค้า
3. รอระบบสร้างวีดีโอให้ (ประมาณ 15-20 นาที)
4. รับ link วีดีโอ Facebook Reel พร้อมแชร์!

💡 ตัวอย่าง:
https://shopee.co.th/product/xxxxx
[แนบรูปสินค้า]

พิมพ์ /help เพื่อดูคำแนะนำเพิ่มเติม
`;

    await ctx.reply(welcomeMessage);
    logger.info('User started bot', { user_id: ctx.from?.id });
  }

  /**
   * Handle /help command
   */
  private async handleHelp(ctx: Context): Promise<void> {
    const helpMessage = `
📖 คู่มือการใช้งาน

✅ วิธีส่งคำขอ:
1. ส่งข้อความที่มี link สินค้า Shopee
2. แนบรูปสินค้าในข้อความเดียวกัน
3. กดส่ง

📝 ข้อกำหนด:
• Link: จาก shopee.co.th เท่านั้น
• รูปภาพ: JPG, PNG หรือ WEBP
• ขนาดรูป: ไม่เกิน 10MB
• ความละเอียด: อย่างน้อย 800x800px

⏱ ระยะเวลา:
• รับคำขอ: ทันที (< 5 วินาที)
• สร้างวีดีโอ: 15-20 นาที
• ได้รับลิงก์: หลังสร้างเสร็จ

❓ ปัญหา:
ติดต่อ @support
`;

    await ctx.reply(helpMessage);
  }

  /**
   * Handle message with photo
   * FR-001.2: Message Reception with Image
   */
  private async handlePhotoMessage(ctx: Context): Promise<void> {
    try {
      const userId = ctx.from?.id.toString();
      const chatId = ctx.chat?.id.toString();
      const messageId = ctx.message?.message_id;

      if (!userId || !chatId || !messageId) {
        return;
      }

      // Get the highest resolution photo
      // @ts-ignore - Telegraf types can be tricky with message filters
      const photos = ctx.message.photo;
      const photo = photos[photos.length - 1];

      // Get caption (text with the photo)
      // @ts-ignore
      const caption = ctx.message.caption || '';

      // Extract telegram image info
      const telegramImage: TelegramImage = {
        file_id: photo.file_id,
        file_unique_id: photo.file_unique_id,
        file_size: photo.file_size || 0,
        width: photo.width,
        height: photo.height,
        mime_type: 'image/jpeg', // Telegram photos are always JPEG
      };

      // Validate input (link + image)
      const validation = await validateInput(caption, telegramImage);

      if (!validation.valid || !validation.shopeeLink) {
        // Send error message to user
        await ctx.reply(formatErrorForUser(validation.error!));
        logger.warn('Invalid input from user', {
          user_id: userId,
          error: validation.error?.code,
        });
        return;
      }

      // FR-001.1: Send acknowledgment within 5 seconds
      await ctx.reply('✅ รับข้อมูลแล้ว!\n\nกำลังวิเคราะห์สินค้า...\nรอสักครู่นะครับ');

      // Get file path for download
      const file = await ctx.telegram.getFile(photo.file_id);
      telegramImage.file_path = `https://api.telegram.org/file/bot${config.telegram.botToken}/${file.file_path}`;

      // Create user request
      const userRequest: UserRequest = {
        user_id: userId,
        chat_id: chatId,
        message_id: messageId,
        timestamp: new Date(),
        shopee_link: validation.shopeeLink,
        image: telegramImage,
      };

      logger.info('Received valid request', {
        user_id: userId,
        job_id: `pending`,
        shopee_link: validation.shopeeLink,
      });

      // Call registered message handler
      await this.processUserRequest(userRequest);
    } catch (error: any) {
      logger.error('Error handling photo message', { error: error.message });
      await ctx.reply(
        '❌ เกิดข้อผิดพลาดในการประมวลผล\n\n💡 กรุณาลองใหม่อีกครั้งนะครับ'
      );
    }
  }

  /**
   * Handle text-only message
   */
  private async handleTextMessage(ctx: Context): Promise<void> {
    try {
      // @ts-ignore
      const text = ctx.message.text || '';

      // Skip commands
      if (text.startsWith('/')) {
        return;
      }

      // Check if there's a Shopee link
      const validation = await validateInput(text);

      if (!validation.valid) {
        await ctx.reply(
          '💡 กรุณาส่ง link สินค้า Shopee พร้อมรูปภาพในข้อความเดียวกันนะครับ\n\nตัวอย่าง:\nhttps://shopee.co.th/product/xxxxx\n[แนบรูปสินค้า]'
        );
        return;
      }

      // Has link but no image
      await ctx.reply(
        '📸 เจอ link สินค้าแล้ว!\n\n💡 แต่ยังขาดรูปสินค้านะครับ\nกรุณาส่ง link พร้อมรูปในข้อความเดียวกันเลย'
      );
    } catch (error: any) {
      logger.error('Error handling text message', { error: error.message });
    }
  }

  /**
   * Process user request
   * Routes to registered handler
   */
  private async processUserRequest(request: UserRequest): Promise<void> {
    const handler = this.messageHandlers.get('default');
    if (handler) {
      await handler(request);
    } else {
      logger.error('No message handler registered');
    }
  }

  /**
   * Register message handler
   * This will be called when a valid request is received
   */
  public onMessage(handler: (request: UserRequest) => Promise<void>): void {
    this.messageHandlers.set('default', handler);
  }

  /**
   * Send notification to user
   * FR-001.4: Status Messaging
   */
  public async sendNotification(notification: Notification): Promise<void> {
    try {
      const options: any = {};
      if (notification.reply_to_message_id) {
        options.reply_to_message_id = notification.reply_to_message_id;
      }

      await this.bot.telegram.sendMessage(
        notification.chat_id,
        notification.message,
        options
      );

      logger.info('Notification sent', {
        chat_id: notification.chat_id,
        type: notification.type,
      });
    } catch (error: any) {
      logger.error('Failed to send notification', {
        error: error.message,
        chat_id: notification.chat_id,
      });
    }
  }

  /**
   * Create notification helper
   */
  public createNotification(
    type: NotificationType,
    chatId: string,
    message: string,
    replyToMessageId?: number
  ): Notification {
    return {
      type,
      chat_id: chatId,
      message,
      reply_to_message_id: replyToMessageId,
    };
  }

  /**
   * Start bot (long polling)
   * IR-001.2: Using Long Polling for MVP
   */
  public async start(): Promise<void> {
    try {
      logger.info('Starting Telegram bot...');
      await this.bot.launch();
      logger.info('Telegram bot started successfully');

      // Enable graceful stop
      process.once('SIGINT', () => this.stop('SIGINT'));
      process.once('SIGTERM', () => this.stop('SIGTERM'));
    } catch (error: any) {
      logger.error('Failed to start bot', { error: error.message });
      throw error;
    }
  }

  /**
   * Stop bot gracefully
   */
  public async stop(signal?: string): Promise<void> {
    logger.info('Stopping Telegram bot...', { signal });
    await this.bot.stop(signal);
    logger.info('Telegram bot stopped');
  }
}

export default TelegramBot;
