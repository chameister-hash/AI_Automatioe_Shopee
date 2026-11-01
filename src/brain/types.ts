/**
 * AI Brain Platform - Core Type Definitions
 * Covers model routing, orchestration, and agent communication
 */

// ============================================================================
// AI Model Routing
// ============================================================================

export type AIProvider = 'claude' | 'openai' | 'gemini' | 'ollama';
export type AIModel =
  | 'claude-opus-5-5'
  | 'claude-sonnet-4-6'
  | 'claude-haiku-5-5'
  | 'gpt-4o'
  | 'gpt-4o-mini'
  | 'gpt-4-turbo'
  | 'gemini-1.5-pro'
  | 'gemini-1.5-flash'
  | 'llama3.2'
  | 'llama3.1:8b'
  | 'mistral'
  | 'qwen2.5';

export type TaskCategory =
  | 'financial_analysis'    // → Ollama (sensitive, local)
  | 'code_generation'       // → Claude Sonnet
  | 'creative_content'      // → Claude Opus
  | 'product_analysis'      // → GPT-4o
  | 'simple_query'          // → Gemini Flash / Claude Haiku
  | 'image_analysis'        // → GPT-4o Vision
  | 'workflow_generation'   // → Claude Sonnet
  | 'email_draft'           // → Claude Sonnet
  | 'content_caption'       // → Claude Haiku
  | 'data_extraction'       // → Ollama (privacy)
  | 'translation';          // → Gemini

export interface ModelRoutingDecision {
  provider: AIProvider;
  model: AIModel;
  reason: string;
  estimatedCostUSD: number;
  latencyClass: 'realtime' | 'fast' | 'quality';
}

export interface TaskContext {
  category: TaskCategory;
  containsSensitiveData: boolean;
  requiresHighQuality: boolean;
  maxLatencyMs?: number;
  language?: string;
}

// ============================================================================
// Agent State Machine (LangGraph-style)
// ============================================================================

export type AgentState =
  | 'IDLE'
  | 'PLANNING'
  | 'EXECUTING'
  | 'WAITING_HUMAN'
  | 'REVIEWING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface AgentMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolName?: string;
  toolResult?: unknown;
  timestamp: Date;
}

export interface AgentContext {
  agentId: string;
  sessionId: string;
  userId: string;
  state: AgentState;
  task: string;
  messages: AgentMessage[];
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface AgentStep {
  stepId: string;
  name: string;
  execute: (ctx: AgentContext) => Promise<AgentStepResult>;
}

export interface AgentStepResult {
  success: boolean;
  output?: unknown;
  nextState?: AgentState;
  error?: string;
  requiresHumanApproval?: boolean;
  approvalRequest?: HumanApprovalRequest;
}

// ============================================================================
// Human-in-the-Loop
// ============================================================================

export interface HumanApprovalRequest {
  requestId: string;
  agentId: string;
  userId: string;
  channel: 'telegram' | 'line';
  chatId: string;
  title: string;
  description: string;
  payload: unknown;
  actions: ApprovalAction[];
  expiresAt: Date;
}

export interface ApprovalAction {
  id: string;
  label: string;
  style: 'primary' | 'danger' | 'secondary';
  value: string;
}

export interface HumanApprovalResponse {
  requestId: string;
  userId: string;
  approved: boolean;
  selectedAction: string;
  respondedAt: Date;
}

// ============================================================================
// Workflow Definitions
// ============================================================================

export interface WorkflowTrigger {
  type: 'telegram' | 'line' | 'schedule' | 'webhook' | 'manual';
  config: Record<string, unknown>;
}

export interface WorkflowNode {
  id: string;
  type: 'llm' | 'tool' | 'condition' | 'human_approval' | 'notification';
  config: Record<string, unknown>;
  nextNodes: string[];
  onError?: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  trigger: WorkflowTrigger;
  nodes: WorkflowNode[];
  createdBy: string;
  createdAt: Date;
  enabled: boolean;
}

export interface WorkflowRun {
  runId: string;
  workflowId: string;
  status: 'running' | 'completed' | 'failed' | 'waiting';
  currentNodeId: string;
  variables: Record<string, unknown>;
  startedAt: Date;
  completedAt?: Date;
}

// ============================================================================
// Content Pipeline
// ============================================================================

export type ContentPlatform = 'tiktok' | 'youtube' | 'facebook' | 'instagram' | 'shopee';

export interface ContentJob {
  jobId: string;
  userId: string;
  platform: ContentPlatform;
  sourceUrl: string;
  productName?: string;
  status: 'queued' | 'processing' | 'review' | 'publishing' | 'done' | 'failed';
  script?: string;
  videoPath?: string;
  thumbnailPath?: string;
  caption?: string;
  hashtags?: string[];
  publishedUrl?: string;
  createdAt: Date;
}

// ============================================================================
// Email Automation
// ============================================================================

export interface EmailTask {
  taskId: string;
  userId: string;
  type: 'reply' | 'compose' | 'forward' | 'summarize';
  subject: string;
  originalEmail?: string;
  draftContent?: string;
  approvalStatus: 'pending' | 'approved' | 'rejected' | 'sent';
  approvalChannel: 'telegram' | 'line';
  approvalChatId: string;
  createdAt: Date;
}

// ============================================================================
// Dashboard Metrics
// ============================================================================

export interface SystemMetrics {
  activeWorkflows: number;
  pendingApprovals: number;
  contentJobsToday: number;
  totalMessages: number;
  modelsUsed: Record<AIModel, number>;
  estimatedCostToday: number;
  errorRate: number;
  uptime: number;
}
