/**
 * AI Model Router
 * Routes tasks to the optimal AI model based on task type, sensitivity,
 * quality requirements, and cost constraints.
 *
 * Routing strategy:
 *  - Sensitive/financial data → Ollama (local, never leaves the machine)
 *  - Creative/complex reasoning → Claude Opus/Sonnet
 *  - Vision tasks → GPT-4o
 *  - Simple/high-volume tasks → Claude Haiku or Gemini Flash
 *  - Translation → Gemini
 */

import type {
  AIModel,
  AIProvider,
  ModelRoutingDecision,
  TaskCategory,
  TaskContext,
} from './types';

// Cost estimates per 1000 tokens (USD) — approximate, update as pricing changes
const MODEL_COSTS: Record<AIModel, number> = {
  'claude-opus-5-5':   0.075,
  'claude-sonnet-4-6': 0.015,
  'claude-haiku-5-5':  0.00125,
  'gpt-4o':            0.01,
  'gpt-4o-mini':       0.00015,
  'gpt-4-turbo':       0.03,
  'gemini-1.5-pro':    0.00875,
  'gemini-1.5-flash':  0.000075,
  'llama3.2':          0,
  'llama3.1:8b':       0,
  'mistral':           0,
  'qwen2.5':           0,
};

// Routing table: task category → preferred model chain
const ROUTING_TABLE: Record<
  TaskCategory,
  { provider: AIProvider; model: AIModel; latencyClass: ModelRoutingDecision['latencyClass'] }
> = {
  financial_analysis: { provider: 'ollama',   model: 'llama3.1:8b',       latencyClass: 'quality' },
  data_extraction:    { provider: 'ollama',   model: 'qwen2.5',            latencyClass: 'fast' },
  code_generation:    { provider: 'claude',   model: 'claude-sonnet-4-6',  latencyClass: 'quality' },
  creative_content:   { provider: 'claude',   model: 'claude-opus-5-5',    latencyClass: 'quality' },
  workflow_generation:{ provider: 'claude',   model: 'claude-sonnet-4-6',  latencyClass: 'quality' },
  email_draft:        { provider: 'claude',   model: 'claude-sonnet-4-6',  latencyClass: 'quality' },
  product_analysis:   { provider: 'openai',   model: 'gpt-4o',             latencyClass: 'quality' },
  image_analysis:     { provider: 'openai',   model: 'gpt-4o',             latencyClass: 'quality' },
  simple_query:       { provider: 'claude',   model: 'claude-haiku-5-5',   latencyClass: 'realtime' },
  content_caption:    { provider: 'claude',   model: 'claude-haiku-5-5',   latencyClass: 'realtime' },
  translation:        { provider: 'gemini',   model: 'gemini-1.5-flash',   latencyClass: 'realtime' },
};

const ROUTING_REASONS: Record<TaskCategory, string> = {
  financial_analysis:  'Financial data must stay local (PDPA/BOT compliance) — using Ollama',
  data_extraction:     'PII/sensitive extraction runs locally on Ollama',
  code_generation:     'Claude Sonnet excels at structured code with long context',
  creative_content:    'Claude Opus for highest-quality creative output',
  workflow_generation: 'Claude Sonnet best for structured JSON workflow generation',
  email_draft:         'Claude Sonnet for professional Thai/English email drafts',
  product_analysis:    'GPT-4o for multimodal product understanding',
  image_analysis:      'GPT-4o Vision for image content analysis',
  simple_query:        'Claude Haiku for fast, cheap simple answers',
  content_caption:     'Claude Haiku for bulk caption generation at low cost',
  translation:         'Gemini Flash for fast, accurate multilingual translation',
};

function estimateCost(model: AIModel, estimatedTokens = 1000): number {
  return MODEL_COSTS[model] * (estimatedTokens / 1000);
}

export function route(context: TaskContext): ModelRoutingDecision {
  // Override: always use Ollama for sensitive data
  if (context.containsSensitiveData) {
    const localModel: AIModel = 'llama3.2';
    return {
      provider: 'ollama',
      model: localModel,
      reason: 'Sensitive data detected — forced to local Ollama model (data never leaves machine)',
      estimatedCostUSD: 0,
      latencyClass: 'fast',
    };
  }

  // Override: high-quality + no sensitivity → upgrade to a better model
  let entry = ROUTING_TABLE[context.category];

  if (context.requiresHighQuality && entry.provider === 'claude' && entry.model === 'claude-haiku-5-5') {
    entry = { provider: 'claude', model: 'claude-sonnet-4-6', latencyClass: 'quality' };
  }

  // Override: realtime constraint → downgrade if needed
  if (context.maxLatencyMs && context.maxLatencyMs < 2000) {
    if (entry.latencyClass === 'quality') {
      entry = { provider: 'claude', model: 'claude-haiku-5-5', latencyClass: 'realtime' };
    }
  }

  return {
    provider: entry.provider,
    model: entry.model,
    reason: ROUTING_REASONS[context.category],
    estimatedCostUSD: estimateCost(entry.model),
    latencyClass: entry.latencyClass,
  };
}

export function routeMultiple(contexts: TaskContext[]): ModelRoutingDecision[] {
  return contexts.map(route);
}

export function estimateDailyCost(taskBreakdown: Partial<Record<TaskCategory, number>>): number {
  return Object.entries(taskBreakdown).reduce((total, [category, count]) => {
    const decision = route({ category: category as TaskCategory, containsSensitiveData: false, requiresHighQuality: false });
    return total + (decision.estimatedCostUSD * (count ?? 0));
  }, 0);
}
