/**
 * Anthropic Claude Client
 * Wraps the Anthropic SDK for use in the AI Brain Platform.
 * Supports text generation, streaming, and tool use.
 */

import Anthropic from '@anthropic-ai/sdk';
import logger from '../../utils/logger';

export interface ClaudeMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ClaudeTool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface ClaudeOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  tools?: ClaudeTool[];
}

const DEFAULT_MODEL = 'claude-sonnet-4-6';
const DEFAULT_MAX_TOKENS = 4096;

export class ClaudeClient {
  private client: Anthropic;

  constructor(apiKey?: string) {
    this.client = new Anthropic({ apiKey: apiKey ?? process.env.ANTHROPIC_API_KEY });
  }

  async chat(messages: ClaudeMessage[], options: ClaudeOptions = {}): Promise<string> {
    const model = options.model ?? DEFAULT_MODEL;

    logger.debug('Claude chat request', { model, messageCount: messages.length });

    const response = await this.client.messages.create({
      model,
      max_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
      ...(options.systemPrompt && { system: options.systemPrompt }),
      ...(options.temperature !== undefined && { temperature: options.temperature }),
      messages,
      ...(options.tools?.length && {
        tools: options.tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.input_schema as Anthropic.Messages.Tool['input_schema'],
        })),
      }),
    });

    const textBlock = response.content.find((b) => b.type === 'text');
    if (!textBlock || textBlock.type !== 'text') {
      throw new Error('No text content in Claude response');
    }

    logger.debug('Claude response received', {
      model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    });

    return textBlock.text;
  }

  async generate(prompt: string, options: ClaudeOptions = {}): Promise<string> {
    return this.chat([{ role: 'user', content: prompt }], options);
  }

  // Workflow generation: produce a structured JSON workflow definition
  async generateWorkflow(description: string): Promise<string> {
    return this.generate(
      `Generate a JSON workflow definition for: ${description}\n\nReturn only valid JSON with this structure: { "id": string, "name": string, "description": string, "nodes": [...], "trigger": {...} }`,
      {
        model: 'claude-sonnet-4-6',
        systemPrompt:
          'You are a workflow automation architect. Generate precise, executable workflow JSON definitions. Return only valid JSON with no explanation.',
        temperature: 0.2,
      }
    );
  }

  // Email draft: produce a professional email in Thai or English
  async draftEmail(
    context: string,
    language: 'th' | 'en' = 'th',
    tone: 'formal' | 'friendly' = 'formal'
  ): Promise<string> {
    const langInstruction = language === 'th' ? 'Write in Thai (ภาษาไทย)' : 'Write in English';
    return this.generate(
      `${langInstruction}, draft a ${tone} email for this context:\n\n${context}`,
      {
        model: 'claude-sonnet-4-6',
        systemPrompt: `You are a professional email writer. ${langInstruction}. Output only the email body, no explanation.`,
        temperature: 0.6,
      }
    );
  }

  // Content caption: fast caption + hashtags for social media
  async generateCaption(productInfo: string, platform: string): Promise<string> {
    return this.generate(
      `Write a compelling ${platform} caption with 5-10 relevant hashtags for:\n${productInfo}`,
      {
        model: 'claude-haiku-5-5',
        systemPrompt:
          'You are a social media expert specializing in Thai/SE Asian markets. Write engaging captions with emojis and hashtags.',
        temperature: 0.8,
        maxTokens: 512,
      }
    );
  }
}

export const claudeClient = new ClaudeClient();
