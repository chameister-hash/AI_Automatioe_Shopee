/**
 * Email Automation Agent
 * Handles email drafting, summarization, and sending with
 * mandatory human-in-the-loop approval before any send action.
 *
 * Flow:
 *  1. Receive email task (from Telegram/LINE command)
 *  2. Draft content using Claude Sonnet
 *  3. Send approval card to user
 *  4. On approval → send email via SMTP/Gmail API
 *  5. Notify user of send result
 */

import { v4 as uuidv4 } from 'uuid';
import nodemailer from 'nodemailer';
import logger from '../../utils/logger';
import { claudeClient } from '../../integrations/anthropic/claudeClient';
import { orchestrator } from '../orchestrator';
import type { AgentContext, AgentStep, EmailTask, HumanApprovalRequest } from '../types';

export class EmailAgent {
  private transporter: nodemailer.Transporter | null = null;

  constructor() {
    if (process.env.SMTP_HOST) {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT ?? '587'),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────

  async processEmailTask(task: EmailTask): Promise<void> {
    const session = orchestrator.createSession(task.userId, `Email: ${task.type} — ${task.subject}`);
    const steps = this.buildSteps(task);
    session.metadata.emailTask = task;

    await orchestrator.runPipeline(session.sessionId, steps);
  }

  // ── Pipeline steps ──────────────────────────────────────────────────────

  private buildSteps(task: EmailTask): AgentStep[] {
    return [
      this.stepDraft(task),
      this.stepApprove(task),
      this.stepSend(task),
    ];
  }

  private stepDraft(task: EmailTask): AgentStep {
    return {
      stepId: uuidv4(),
      name: 'draft_email',
      execute: async (ctx: AgentContext) => {
        logger.info('Drafting email', { taskId: task.taskId, type: task.type });

        const context = task.originalEmail
          ? `Subject: ${task.subject}\n\nOriginal email:\n${task.originalEmail}`
          : `Subject: ${task.subject}`;

        const draft = await claudeClient.draftEmail(context, 'th', 'formal');
        task.draftContent = draft;
        ctx.metadata.draft = draft;

        orchestrator.addMessage(ctx, {
          role: 'assistant',
          content: `Email draft ready:\n\n${draft}`,
        });

        return { success: true };
      },
    };
  }

  private stepApprove(task: EmailTask): AgentStep {
    return {
      stepId: uuidv4(),
      name: 'request_approval',
      execute: async (ctx: AgentContext) => {
        const draft = ctx.metadata.draft as string;

        const approvalRequest: HumanApprovalRequest = {
          requestId: uuidv4(),
          agentId: ctx.agentId,
          userId: task.userId,
          channel: task.approvalChannel,
          chatId: task.approvalChatId,
          title: `อนุมัติส่งอีเมล: ${task.subject}`,
          description: draft.slice(0, 300) + (draft.length > 300 ? '...' : ''),
          payload: { draft, subject: task.subject },
          actions: [
            { id: 'approve', label: '✅ อนุมัติส่ง', style: 'primary', value: 'approve' },
            { id: 'reject',  label: '❌ ยกเลิก',    style: 'danger',  value: 'reject' },
          ],
          expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 min
        };

        return {
          success: true,
          requiresHumanApproval: true,
          approvalRequest,
        };
      },
    };
  }

  private stepSend(task: EmailTask): AgentStep {
    return {
      stepId: uuidv4(),
      name: 'send_email',
      execute: async (ctx: AgentContext) => {
        const draft = ctx.metadata.draft as string;

        if (!this.transporter) {
          logger.warn('SMTP not configured — email send skipped');
          task.approvalStatus = 'approved';
          ctx.metadata.sendResult = 'skipped (SMTP not configured)';
          return { success: true };
        }

        try {
          const info = await this.transporter.sendMail({
            from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
            to: process.env.SMTP_TO,
            subject: task.subject,
            text: draft,
          });

          task.approvalStatus = 'sent';
          ctx.metadata.sendResult = info.messageId;
          logger.info('Email sent', { taskId: task.taskId, messageId: info.messageId });
          return { success: true };
        } catch (err: any) {
          return { success: false, error: `Send failed: ${err.message}` };
        }
      },
    };
  }

  // ── Quick helpers ───────────────────────────────────────────────────────

  async summarizeEmail(emailText: string): Promise<string> {
    return claudeClient.generate(
      `Summarize this email in 3 bullet points (Thai language):\n\n${emailText}`,
      { model: 'claude-haiku-5-5', maxTokens: 256 }
    );
  }
}

export const emailAgent = new EmailAgent();
