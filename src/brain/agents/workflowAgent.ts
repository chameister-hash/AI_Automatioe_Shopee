/**
 * Natural Language Workflow Generation Agent
 * Users describe what they want in plain Thai/English,
 * and this agent generates an executable workflow definition.
 *
 * Example inputs:
 *  "ทุกวัน 9 โมง ดึงข้อมูลราคา แล้ว LINE มาหาฉัน"
 *  "When I get an email from @boss, summarize it and reply with approval request"
 *  "Post Shopee deals to TikTok and Facebook every day at 6pm"
 */

import { v4 as uuidv4 } from 'uuid';
import logger from '../../utils/logger';
import { claudeClient } from '../../integrations/anthropic/claudeClient';
import type { WorkflowDefinition } from '../types';

const WORKFLOW_SYSTEM_PROMPT = `You are a workflow automation architect for the AI Brain Platform.
Convert natural language descriptions into JSON workflow definitions.

Available node types:
- "llm": Call an AI model { model, prompt_template }
- "tool": Execute a tool { tool_name, params } (tools: send_line, send_telegram, send_email, fetch_url, post_facebook, post_tiktok)
- "condition": Branch on a condition { expression, true_branch, false_branch }
- "human_approval": Pause for human approval { channel, message }
- "notification": Send notification { channel, message_template }

Available triggers:
- "schedule": Cron-based { cron }
- "telegram": Telegram message { command_prefix }
- "line": LINE message { keyword }
- "webhook": HTTP webhook { path }

Return ONLY valid JSON. No explanation.`;

export class WorkflowAgent {

  async generateFromText(description: string, userId: string): Promise<WorkflowDefinition | null> {
    logger.info('Generating workflow from natural language', { userId, description: description.slice(0, 100) });

    try {
      const jsonText = await claudeClient.generateWorkflow(description);

      // Extract JSON from response (handle markdown code blocks)
      const cleaned = jsonText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();

      const parsed = JSON.parse(cleaned) as Partial<WorkflowDefinition>;

      const workflow: WorkflowDefinition = {
        id: uuidv4(),
        name: parsed.name ?? 'Generated Workflow',
        description: parsed.description ?? description,
        trigger: parsed.trigger ?? { type: 'manual', config: {} },
        nodes: parsed.nodes ?? [],
        createdBy: userId,
        createdAt: new Date(),
        enabled: false, // Require explicit enable
      };

      logger.info('Workflow generated', { workflowId: workflow.id, nodeCount: workflow.nodes.length });
      return workflow;
    } catch (err: any) {
      logger.error('Workflow generation failed', { error: err.message });
      return null;
    }
  }

  async improveWorkflow(existing: WorkflowDefinition, feedback: string): Promise<WorkflowDefinition | null> {
    const prompt = `Improve this workflow based on feedback:\n\nWorkflow:\n${JSON.stringify(existing, null, 2)}\n\nFeedback: ${feedback}`;
    const jsonText = await claudeClient.generate(prompt, {
      model: 'claude-sonnet-4-6',
      systemPrompt: WORKFLOW_SYSTEM_PROMPT,
      temperature: 0.2,
    });

    try {
      const cleaned = jsonText.replace(/^```json\s*/i, '').replace(/\s*```$/, '').trim();
      const updated = JSON.parse(cleaned) as Partial<WorkflowDefinition>;
      return {
        ...existing,
        ...updated,
        id: existing.id,
        createdBy: existing.createdBy,
        createdAt: existing.createdAt,
        enabled: false,
      };
    } catch {
      return null;
    }
  }

  explainWorkflow(workflow: WorkflowDefinition): string {
    const triggerDesc = this.describeTrigger(workflow.trigger);
    const stepsDesc = workflow.nodes
      .map((n, i) => `  ${i + 1}. ${this.describeNode(n)}`)
      .join('\n');

    return `📋 ${workflow.name}\n\n🔔 เริ่มต้น: ${triggerDesc}\n\n📌 ขั้นตอน:\n${stepsDesc}`;
  }

  private describeTrigger(trigger: WorkflowDefinition['trigger']): string {
    switch (trigger.type) {
      case 'schedule': return `ตามกำหนดการ: ${(trigger.config as any).cron ?? 'manual'}`;
      case 'telegram': return `รับข้อความจาก Telegram`;
      case 'line':     return `รับข้อความจาก LINE`;
      case 'webhook':  return `HTTP Webhook`;
      case 'manual':   return `เปิดใช้งานด้วยตนเอง`;
      default:         return trigger.type;
    }
  }

  private describeNode(node: WorkflowDefinition['nodes'][0]): string {
    switch (node.type) {
      case 'llm':             return `เรียก AI model (${(node.config as any).model ?? 'default'})`;
      case 'tool':            return `เรียกใช้เครื่องมือ: ${(node.config as any).tool_name ?? node.id}`;
      case 'condition':       return `ตรวจสอบเงื่อนไข`;
      case 'human_approval':  return `รอการอนุมัติจากผู้ใช้`;
      case 'notification':    return `ส่งการแจ้งเตือน`;
      default:                return node.type;
    }
  }

  // Sample workflows for onboarding
  getSampleDescriptions(): string[] {
    return [
      'ทุกวัน 9 โมงเช้า สรุปอีเมลที่ยังไม่ได้อ่าน แล้วส่ง LINE มาหาฉัน',
      'เมื่อได้รับลิงก์ Shopee จาก Telegram ให้สร้างวิดีโอ TikTok อัตโนมัติ',
      'ดึงราคาหุ้น PTT ทุกชั่วโมงแล้วแจ้งเตือนเมื่อเปลี่ยนแปลงเกิน 2%',
      'When I send /post [url], analyze the product and post to Facebook and TikTok',
      'Every Sunday night, generate a weekly summary of content performance',
    ];
  }
}

export const workflowAgent = new WorkflowAgent();
