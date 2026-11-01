/**
 * AI Brain Orchestrator
 * LangGraph-style state machine that manages agent execution,
 * human-in-the-loop approvals, and workflow coordination.
 */

import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';
import type {
  AgentContext,
  AgentMessage,
  AgentState,
  AgentStep,
  AgentStepResult,
  HumanApprovalRequest,
  HumanApprovalResponse,
} from './types';

type ApprovalHandler = (response: HumanApprovalResponse) => void;

export class BrainOrchestrator extends EventEmitter {
  private sessions = new Map<string, AgentContext>();
  private pendingApprovals = new Map<string, ApprovalHandler>();
  private approvalTimeouts = new Map<string, NodeJS.Timeout>();

  // ── Session management ──────────────────────────────────────────────────

  createSession(userId: string, task: string): AgentContext {
    const ctx: AgentContext = {
      agentId: uuidv4(),
      sessionId: uuidv4(),
      userId,
      state: 'IDLE',
      task,
      messages: [],
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.sessions.set(ctx.sessionId, ctx);
    logger.info('Brain session created', { sessionId: ctx.sessionId, userId, task });
    return ctx;
  }

  getSession(sessionId: string): AgentContext | undefined {
    return this.sessions.get(sessionId);
  }

  listActiveSessions(): AgentContext[] {
    return Array.from(this.sessions.values()).filter(
      (s) => s.state !== 'COMPLETED' && s.state !== 'FAILED' && s.state !== 'CANCELLED'
    );
  }

  // ── Step execution ──────────────────────────────────────────────────────

  async runPipeline(sessionId: string, steps: AgentStep[]): Promise<AgentContext> {
    const ctx = this.sessions.get(sessionId);
    if (!ctx) throw new Error(`Session not found: ${sessionId}`);

    this.transition(ctx, 'PLANNING');

    for (const step of steps) {
      if (ctx.state === 'CANCELLED' || ctx.state === 'FAILED') break;

      logger.info('Executing step', { sessionId, step: step.name });
      this.transition(ctx, 'EXECUTING');

      let result: AgentStepResult;
      try {
        result = await step.execute(ctx);
      } catch (err: any) {
        logger.error('Step execution error', { sessionId, step: step.name, error: err.message });
        this.transition(ctx, 'FAILED');
        ctx.metadata.lastError = err.message;
        this.emit('sessionFailed', ctx);
        return ctx;
      }

      if (!result.success) {
        this.transition(ctx, 'FAILED');
        ctx.metadata.lastError = result.error;
        this.emit('sessionFailed', ctx);
        return ctx;
      }

      // Human approval gate
      if (result.requiresHumanApproval && result.approvalRequest) {
        this.transition(ctx, 'WAITING_HUMAN');
        const approved = await this.requestApproval(result.approvalRequest);
        if (!approved) {
          this.transition(ctx, 'CANCELLED');
          this.emit('sessionCancelled', ctx);
          return ctx;
        }
        this.transition(ctx, 'REVIEWING');
      }

      if (result.nextState) {
        this.transition(ctx, result.nextState);
      }

      this.emit('stepCompleted', { ctx, step: step.name, result });
    }

    if (ctx.state !== 'FAILED' && ctx.state !== 'CANCELLED') {
      this.transition(ctx, 'COMPLETED');
      this.emit('sessionCompleted', ctx);
    }

    return ctx;
  }

  // ── Message helpers ─────────────────────────────────────────────────────

  addMessage(ctx: AgentContext, msg: Omit<AgentMessage, 'timestamp'>): void {
    ctx.messages.push({ ...msg, timestamp: new Date() });
    ctx.updatedAt = new Date();
  }

  getHistory(ctx: AgentContext): string {
    return ctx.messages
      .filter((m) => m.role !== 'tool')
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n');
  }

  // ── Human-in-the-loop ───────────────────────────────────────────────────

  private requestApproval(request: HumanApprovalRequest): Promise<boolean> {
    return new Promise((resolve) => {
      this.emit('approvalRequired', request);

      const timeoutMs = request.expiresAt.getTime() - Date.now();

      const handler: ApprovalHandler = (response) => {
        clearTimeout(this.approvalTimeouts.get(request.requestId));
        this.pendingApprovals.delete(request.requestId);
        this.approvalTimeouts.delete(request.requestId);
        resolve(response.approved);
      };

      this.pendingApprovals.set(request.requestId, handler);

      const timer = setTimeout(() => {
        if (this.pendingApprovals.has(request.requestId)) {
          logger.warn('Approval request timed out', { requestId: request.requestId });
          this.pendingApprovals.delete(request.requestId);
          resolve(false);
        }
      }, Math.max(timeoutMs, 30_000));

      this.approvalTimeouts.set(request.requestId, timer);
    });
  }

  respondToApproval(response: HumanApprovalResponse): boolean {
    const handler = this.pendingApprovals.get(response.requestId);
    if (!handler) return false;
    handler(response);
    return true;
  }

  getPendingApprovals(): string[] {
    return Array.from(this.pendingApprovals.keys());
  }

  // ── Private helpers ─────────────────────────────────────────────────────

  private transition(ctx: AgentContext, next: AgentState): void {
    const prev = ctx.state;
    ctx.state = next;
    ctx.updatedAt = new Date();
    logger.debug('State transition', { sessionId: ctx.sessionId, from: prev, to: next });
    this.emit('stateChange', { ctx, from: prev, to: next });
  }
}

export const orchestrator = new BrainOrchestrator();
