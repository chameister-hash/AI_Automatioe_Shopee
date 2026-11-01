/**
 * Command Dispatcher
 * Handles natural language and slash commands from Telegram and LINE,
 * routing them to the appropriate brain agent.
 *
 * Supported commands:
 *  /post [url]           → Trigger content pipeline (TikTok + Facebook)
 *  /email [subject]      → Start email draft flow
 *  /workflow [describe]  → Generate a new workflow
 *  /status               → Show active sessions + pending approvals
 *  /help                 → List commands
 */

import logger from '../utils/logger';
import { contentAgent } from '../brain/agents/contentAgent';
import { emailAgent } from '../brain/agents/emailAgent';
import { workflowAgent } from '../brain/agents/workflowAgent';
import { orchestrator } from '../brain/orchestrator';
import type { ContentPlatform, EmailTask } from '../brain/types';
import { v4 as uuidv4 } from 'uuid';

export type ReplyFn = (text: string) => Promise<void>;

export interface CommandContext {
  userId: string;
  chatId: string;
  channel: 'telegram' | 'line';
  reply: ReplyFn;
}

export async function dispatch(
  command: string,
  args: string,
  ctx: CommandContext
): Promise<void> {
  logger.info('Command dispatch', { command, userId: ctx.userId, channel: ctx.channel });

  switch (command.toLowerCase()) {
    case 'post':
      await handlePost(args, ctx);
      break;
    case 'email':
      await handleEmail(args, ctx);
      break;
    case 'workflow':
    case 'flow':
      await handleWorkflow(args, ctx);
      break;
    case 'status':
      await handleStatus(ctx);
      break;
    case 'help':
      await handleHelp(ctx);
      break;
    default:
      await ctx.reply(`ไม่รู้จักคำสั่ง /${command}\nพิมพ์ /help เพื่อดูคำสั่งทั้งหมด`);
  }
}

// ── Handlers ─────────────────────────────────────────────────────────────────

async function handlePost(args: string, ctx: CommandContext): Promise<void> {
  const url = args.trim();
  if (!url) {
    await ctx.reply('กรุณาระบุลิงก์\nตัวอย่าง: /post https://shopee.co.th/...');
    return;
  }

  await ctx.reply('🎬 เริ่มสร้างคอนเทนต์...\nจะส่งไปยัง TikTok + Facebook');

  const platforms: ContentPlatform[] = ['tiktok', 'facebook'];
  for (const platform of platforms) {
    const job = contentAgent.createJob(ctx.userId, url, platform);
    contentAgent.processContentJob(job).then(async () => {
      await ctx.reply(`✅ ${platform.toUpperCase()} — เผยแพร่แล้ว!\n${job.publishedUrl ?? ''}`);
    }).catch(async (err: Error) => {
      await ctx.reply(`❌ ${platform.toUpperCase()} — เกิดข้อผิดพลาด: ${err.message}`);
    });
  }
}

async function handleEmail(args: string, ctx: CommandContext): Promise<void> {
  const subject = args.trim();
  if (!subject) {
    await ctx.reply('กรุณาระบุหัวข้ออีเมล\nตัวอย่าง: /email ขอเสนอราคาโปรเจค XYZ');
    return;
  }

  await ctx.reply(`📧 กำลังร่างอีเมล: "${subject}"\nรอสักครู่...`);

  const task: EmailTask = {
    taskId: uuidv4(),
    userId: ctx.userId,
    type: 'compose',
    subject,
    approvalStatus: 'pending',
    approvalChannel: ctx.channel,
    approvalChatId: ctx.chatId,
    createdAt: new Date(),
  };

  emailAgent.processEmailTask(task).catch(async (err: Error) => {
    await ctx.reply(`❌ เกิดข้อผิดพลาด: ${err.message}`);
  });
}

async function handleWorkflow(args: string, ctx: CommandContext): Promise<void> {
  const description = args.trim();
  if (!description) {
    const samples = workflowAgent.getSampleDescriptions();
    const sampleText = samples.slice(0, 3).map((s, i) => `${i + 1}. ${s}`).join('\n');
    await ctx.reply(`กรุณาอธิบาย workflow ที่ต้องการ\n\nตัวอย่าง:\n${sampleText}`);
    return;
  }

  await ctx.reply('🔧 กำลังสร้าง workflow...');

  const workflow = await workflowAgent.generateFromText(description, ctx.userId);
  if (!workflow) {
    await ctx.reply('❌ ไม่สามารถสร้าง workflow ได้ กรุณาลองอีกครั้ง');
    return;
  }

  const explanation = workflowAgent.explainWorkflow(workflow);
  await ctx.reply(`✅ สร้าง workflow สำเร็จ!\n\n${explanation}\n\n⚠️ Workflow ยังไม่ได้เปิดใช้งาน\nพิมพ์ /status เพื่อดูและจัดการ`);
}

async function handleStatus(ctx: CommandContext): Promise<void> {
  const sessions = orchestrator.listActiveSessions().filter((s) => s.userId === ctx.userId);
  const pending = sessions.filter((s) => s.state === 'WAITING_HUMAN');

  if (sessions.length === 0) {
    await ctx.reply('ไม่มี session ที่กำลังทำงาน');
    return;
  }

  const lines = sessions.map((s) => {
    const emoji = s.state === 'COMPLETED' ? '✅' : s.state === 'FAILED' ? '❌' : s.state === 'WAITING_HUMAN' ? '⏳' : '🔄';
    return `${emoji} ${s.task.slice(0, 50)} [${s.state}]`;
  });

  const summary = [
    `📊 สถานะของคุณ`,
    `Active: ${sessions.length} | รออนุมัติ: ${pending.length}`,
    '',
    ...lines,
  ].join('\n');

  await ctx.reply(summary);
}

async function handleHelp(ctx: CommandContext): Promise<void> {
  const help = [
    '🤖 AI Brain Platform — คำสั่งที่ใช้ได้',
    '',
    '/post [url]        — สร้างวิดีโอจากลิงก์ Shopee',
    '/email [subject]   — ร่างและส่งอีเมลอัตโนมัติ',
    '/workflow [desc]   — สร้าง workflow จากคำอธิบาย',
    '/status            — ดูสถานะ sessions ของคุณ',
    '/help              — แสดงคำสั่งทั้งหมด',
    '',
    '💡 หรือพิมพ์ข้อความธรรมดาเพื่อสั่งงาน AI',
  ].join('\n');

  await ctx.reply(help);
}
