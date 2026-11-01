/**
 * LINE Bot Integration
 * Provides a LINE Messaging API interface for the AI Brain Platform.
 * Mirrors the Telegram interface so users can choose either channel.
 *
 * Supports:
 *  - Natural language commands → workflow triggers
 *  - Human-in-the-loop approval cards (flex messages)
 *  - Content job status notifications
 */

import * as crypto from 'crypto';
import logger from '../../utils/logger';
import type { HumanApprovalRequest } from '../../brain/types';

export interface LineTextMessage {
  type: 'text';
  text: string;
}

export interface LineFlexMessage {
  type: 'flex';
  altText: string;
  contents: Record<string, unknown>;
}

export type LineMessage = LineTextMessage | LineFlexMessage;

export interface LineWebhookEvent {
  type: string;
  source: { userId: string; groupId?: string; roomId?: string };
  message?: { type: string; text?: string; id: string };
  replyToken?: string;
  postback?: { data: string };
  timestamp: number;
}

export interface LineWebhookBody {
  destination: string;
  events: LineWebhookEvent[];
}

type CommandHandler = (userId: string, args: string) => Promise<void>;

export class LineBot {
  private channelAccessToken: string;
  private channelSecret: string;
  private commandHandlers = new Map<string, CommandHandler>();
  private approvalHandlers = new Map<string, (approved: boolean) => void>();
  private baseUrl = 'https://api.line.me/v2/bot';

  constructor(accessToken: string, channelSecret: string) {
    this.channelAccessToken = accessToken;
    this.channelSecret = channelSecret;
  }

  // ── Command registration ────────────────────────────────────────────────

  onCommand(command: string, handler: CommandHandler): void {
    this.commandHandlers.set(command.toLowerCase(), handler);
  }

  // ── Webhook processing ──────────────────────────────────────────────────

  verifySignature(body: string, signature: string): boolean {
    const digest = crypto
      .createHmac('sha256', this.channelSecret)
      .update(body)
      .digest('base64');
    return digest === signature;
  }

  async handleWebhook(body: LineWebhookBody): Promise<void> {
    for (const event of body.events) {
      try {
        await this.processEvent(event);
      } catch (err: any) {
        logger.error('LINE event processing error', { error: err.message, event });
      }
    }
  }

  private async processEvent(event: LineWebhookEvent): Promise<void> {
    if (event.type === 'message' && event.message?.type === 'text' && event.message.text) {
      await this.handleTextMessage(event);
    } else if (event.type === 'postback' && event.postback) {
      await this.handlePostback(event);
    }
  }

  private async handleTextMessage(event: LineWebhookEvent): Promise<void> {
    const text = event.message?.text?.trim() ?? '';
    const userId = event.source.userId;

    if (text.startsWith('/')) {
      const [cmd, ...argParts] = text.slice(1).split(' ');
      const command = cmd.toLowerCase();
      const args = argParts.join(' ');

      const handler = this.commandHandlers.get(command);
      if (handler) {
        await handler(userId, args);
      } else {
        await this.replyText(event.replyToken!, `ไม่รู้จักคำสั่ง /${command}\n\nพิมพ์ /help เพื่อดูคำสั่งที่ใช้ได้`);
      }
    } else {
      // Natural language — pass to brain orchestrator via event
      logger.info('LINE natural language message', { userId, text: text.slice(0, 100) });
    }
  }

  private async handlePostback(event: LineWebhookEvent): Promise<void> {
    const data = event.postback?.data ?? '';
    const params = new URLSearchParams(data);
    const action = params.get('action');
    const requestId = params.get('requestId');
    const value = params.get('value');

    if (action === 'approve' && requestId) {
      const handler = this.approvalHandlers.get(requestId);
      if (handler) {
        handler(value === 'approve');
        this.approvalHandlers.delete(requestId);
        await this.replyText(
          event.replyToken!,
          value === 'approve' ? '✅ อนุมัติแล้ว' : '❌ ปฏิเสธแล้ว'
        );
      }
    }
  }

  // ── Messaging ───────────────────────────────────────────────────────────

  async replyText(replyToken: string, text: string): Promise<void> {
    await this.reply(replyToken, [{ type: 'text', text }]);
  }

  async reply(replyToken: string, messages: LineMessage[]): Promise<void> {
    await this.apiCall('/message/reply', { replyToken, messages });
  }

  async pushText(userId: string, text: string): Promise<void> {
    await this.push(userId, [{ type: 'text', text }]);
  }

  async push(userId: string, messages: LineMessage[]): Promise<void> {
    await this.apiCall('/message/push', { to: userId, messages });
  }

  // ── Human-in-the-loop flex card ─────────────────────────────────────────

  async sendApprovalRequest(userId: string, request: HumanApprovalRequest): Promise<boolean> {
    const flexCard = this.buildApprovalFlex(request);
    await this.push(userId, [flexCard]);

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.approvalHandlers.has(request.requestId)) {
          this.approvalHandlers.delete(request.requestId);
          logger.warn('LINE approval timed out', { requestId: request.requestId });
          resolve(false);
        }
      }, request.expiresAt.getTime() - Date.now());

      this.approvalHandlers.set(request.requestId, (approved) => {
        clearTimeout(timer);
        resolve(approved);
      });
    });
  }

  private buildApprovalFlex(request: HumanApprovalRequest): LineFlexMessage {
    const buttons = request.actions.map((action) => ({
      type: 'button',
      style: action.style === 'danger' ? 'secondary' : 'primary',
      color: action.style === 'danger' ? '#e74c3c' : '#27ae60',
      action: {
        type: 'postback',
        label: action.label,
        data: `action=approve&requestId=${request.requestId}&value=${action.value}`,
      },
    }));

    return {
      type: 'flex',
      altText: `${request.title} — รออนุมัติ`,
      contents: {
        type: 'bubble',
        header: {
          type: 'box',
          layout: 'vertical',
          backgroundColor: '#2c3e50',
          contents: [
            { type: 'text', text: '🤖 AI Brain — รออนุมัติ', color: '#ffffff', weight: 'bold', size: 'md' },
          ],
        },
        body: {
          type: 'box',
          layout: 'vertical',
          spacing: 'md',
          contents: [
            { type: 'text', text: request.title, weight: 'bold', size: 'lg', wrap: true },
            { type: 'separator' },
            { type: 'text', text: request.description, size: 'sm', color: '#555555', wrap: true },
          ],
        },
        footer: {
          type: 'box',
          layout: 'horizontal',
          spacing: 'sm',
          contents: buttons,
        },
      },
    };
  }

  // ── HTTP helper ─────────────────────────────────────────────────────────

  private async apiCall(endpoint: string, body: Record<string, unknown>): Promise<void> {
    const resp = await fetch(`${this.baseUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.channelAccessToken}`,
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`LINE API error (${resp.status}): ${text}`);
    }
  }
}

let _lineBot: LineBot | null = null;

export function getLineBot(): LineBot | null {
  if (!_lineBot && process.env.LINE_CHANNEL_ACCESS_TOKEN && process.env.LINE_CHANNEL_SECRET) {
    _lineBot = new LineBot(
      process.env.LINE_CHANNEL_ACCESS_TOKEN,
      process.env.LINE_CHANNEL_SECRET
    );
  }
  return _lineBot;
}
