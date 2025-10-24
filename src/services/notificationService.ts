/**
 * Notification Service
 * Formats and sends user notifications
 * Based on SRS FR-008 (Notification System)
 */

import { TelegramBot } from '../bot/telegram';
import { Notification, NotificationType, Job, PublishedReel } from '../types';
import logger from '../utils/logger';

export class NotificationService {
  constructor(private bot: TelegramBot) {}

  /**
   * FR-008.1: Processing Start Notification
   * Timing: Within 5 seconds of receiving input
   */
  async sendProcessingStart(job: Job): Promise<void> {
    const message = `✅ รับข้อมูลแล้ว!\n\nกำลังวิเคราะห์สินค้า...\nรอสักครู่นะครับ`;

    const notification = this.bot.createNotification(
      'PROCESSING_START',
      job.chat_id,
      message,
      job.chat_id ? parseInt(job.chat_id) : undefined
    );

    await this.bot.sendNotification(notification);
    logger.info('Sent processing start notification', { job_id: job.job_id });
  }

  /**
   * FR-008.2: Progress Updates
   */
  async sendProgressUpdate(job: Job, milestone: string): Promise<void> {
    let message = '';

    switch (milestone) {
      case 'analysis_complete':
        message = `✅ วิเคราะห์รูปภาพเสร็จแล้ว\n\nสินค้า: ${job.product_analysis?.product_name}\n\n🎬 กำลังสร้างวีดีโอ (ใช้เวลา ~15-20 นาที)`;
        break;

      case 'video_creating':
        message = `🎬 กำลังสร้างวีดีโอ...\n\n⏳ โปรดรอสักครู่นะครับ\n(ประมาณ 15-20 นาที)`;
        break;

      case 'video_waiting':
        message = `⏳ กำลังรอวีดีโอสร้างเสร็จ...\n\nใกล้เสร็จแล้วครับ`;
        break;

      case 'video_downloading':
        message = `📥 ดาวน์โหลดวีดีโอ...\n\n📤 กำลังเตรียมอัพโหลดไปยัง Facebook`;
        break;

      case 'uploading':
        message = `📤 กำลังอัพโหลดไปยัง Facebook...\n\nใกล้เสร็จแล้วครับ`;
        break;

      default:
        message = `⏳ กำลังประมวลผล...\n\nสถานะ: ${milestone}`;
    }

    const notification = this.bot.createNotification(
      'PROGRESS_UPDATE',
      job.chat_id,
      message,
      job.chat_id ? parseInt(job.chat_id) : undefined
    );

    await this.bot.sendNotification(notification);
    logger.info('Sent progress update', { job_id: job.job_id, milestone });
  }

  /**
   * FR-008.3: Completion Notification
   * Sent when video is successfully published
   */
  async sendCompletion(job: Job, reel: PublishedReel, durationMinutes: number): Promise<void> {
    const message = `🎉 สร้างวีดีโอเสร็จแล้ว!

📹 ดูวีดีโอได้ที่:
${reel.reel_url}

🔗 Link สินค้า:
${reel.affiliate_link}

💡 Tips: แชร์ในกลุ่มขายของหรือหน้าตัวเองเพื่อเพิ่มยอดขาย!

⏱ เวลาที่ใช้: ${durationMinutes} นาที`;

    const notification = this.bot.createNotification(
      'COMPLETION',
      job.chat_id,
      message,
      job.chat_id ? parseInt(job.chat_id) : undefined
    );

    await this.bot.sendNotification(notification);
    logger.info('Sent completion notification', { job_id: job.job_id });
  }

  /**
   * FR-008.4: Error Notification
   * Sent when an error occurs with suggested solution
   */
  async sendError(chatId: string, errorMessage: string, jobId?: string): Promise<void> {
    const notification = this.bot.createNotification('ERROR', chatId, errorMessage);

    await this.bot.sendNotification(notification);
    logger.info('Sent error notification', { job_id: jobId, chat_id: chatId });
  }

  /**
   * Send custom notification
   */
  async sendCustomNotification(
    type: NotificationType,
    chatId: string,
    message: string,
    replyToMessageId?: number
  ): Promise<void> {
    const notification = this.bot.createNotification(
      type,
      chatId,
      message,
      replyToMessageId
    );

    await this.bot.sendNotification(notification);
  }
}
