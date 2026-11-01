/**
 * Ollama Local LLM Client
 * Handles all inference that must stay on-device:
 *  - Sensitive financial analysis (PDPA / BOT compliance)
 *  - PII extraction
 *  - Any task where data cannot leave the local machine
 */

import logger from '../../utils/logger';

export interface OllamaMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaResponse {
  model: string;
  message: OllamaMessage;
  done: boolean;
  total_duration?: number;
  eval_count?: number;
}

export interface OllamaChatOptions {
  temperature?: number;
  num_ctx?: number;
  top_k?: number;
  top_p?: number;
}

export class OllamaClient {
  private baseUrl: string;

  constructor(baseUrl = 'http://localhost:11434') {
    this.baseUrl = baseUrl;
  }

  async isAvailable(): Promise<boolean> {
    try {
      const resp = await fetch(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(3000),
      });
      return resp.ok;
    } catch {
      return false;
    }
  }

  async listModels(): Promise<string[]> {
    const resp = await fetch(`${this.baseUrl}/api/tags`);
    if (!resp.ok) throw new Error(`Ollama list models failed: ${resp.status}`);
    const data = await resp.json() as { models: Array<{ name: string }> };
    return data.models.map((m) => m.name);
  }

  async chat(
    model: string,
    messages: OllamaMessage[],
    options?: OllamaChatOptions
  ): Promise<string> {
    const body = {
      model,
      messages,
      stream: false,
      options: {
        temperature: options?.temperature ?? 0.7,
        num_ctx: options?.num_ctx ?? 4096,
        ...(options?.top_k !== undefined && { top_k: options.top_k }),
        ...(options?.top_p !== undefined && { top_p: options.top_p }),
      },
    };

    logger.debug('Ollama chat request', { model, messageCount: messages.length });

    const resp = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Ollama chat failed (${resp.status}): ${text}`);
    }

    const data = await resp.json() as OllamaResponse;
    logger.debug('Ollama chat response', {
      model,
      tokens: data.eval_count,
      durationMs: data.total_duration ? Math.round(data.total_duration / 1_000_000) : undefined,
    });
    return data.message.content;
  }

  async generate(model: string, prompt: string, options?: OllamaChatOptions): Promise<string> {
    return this.chat(model, [{ role: 'user', content: prompt }], options);
  }

  // Specialized: analyze financial/sensitive text locally
  async analyzeFinancial(text: string): Promise<string> {
    const messages: OllamaMessage[] = [
      {
        role: 'system',
        content:
          'You are a financial analyst assistant. Analyze the provided financial data and give concise insights. All analysis stays local and confidential.',
      },
      { role: 'user', content: text },
    ];
    return this.chat('llama3.1:8b', messages, { temperature: 0.3 });
  }

  // Specialized: extract PII-safe structured data
  async extractStructured(text: string, schema: string): Promise<string> {
    const messages: OllamaMessage[] = [
      {
        role: 'system',
        content: `Extract structured data matching this JSON schema: ${schema}. Return only valid JSON.`,
      },
      { role: 'user', content: text },
    ];
    return this.chat('qwen2.5', messages, { temperature: 0.1 });
  }
}

export const ollamaClient = new OllamaClient(
  process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434'
);
