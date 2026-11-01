/**
 * Dashboard API Routes
 * Express-compatible route handlers for the Next.js dashboard.
 * Exposes system metrics, active sessions, pending approvals,
 * and workflow management endpoints.
 */

import type { Request, Response } from 'express';
import { orchestrator } from '../brain/orchestrator';
import { route } from '../brain/router';
import type { SystemMetrics, TaskCategory } from '../brain/types';

// ── Metrics ─────────────────────────────────────────────────────────────────

export async function getMetrics(_req: Request, res: Response): Promise<void> {
  const activeSessions = orchestrator.listActiveSessions();
  const pendingApprovals = activeSessions.filter((s) => s.state === 'WAITING_HUMAN');

  const metrics: SystemMetrics = {
    activeWorkflows: activeSessions.length,
    pendingApprovals: pendingApprovals.length,
    contentJobsToday: 0, // TODO: wire to persistent store
    totalMessages: 0,    // TODO: wire to persistent store
    modelsUsed: {} as SystemMetrics['modelsUsed'],
    estimatedCostToday: 0,
    errorRate: 0,
    uptime: process.uptime(),
  };

  res.json({ success: true, data: metrics });
}

// ── Sessions ─────────────────────────────────────────────────────────────────

export function getSessions(_req: Request, res: Response): void {
  const sessions = orchestrator.listActiveSessions().map((s) => ({
    sessionId: s.sessionId,
    userId: s.userId,
    state: s.state,
    task: s.task.slice(0, 80),
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    messageCount: s.messages.length,
  }));
  res.json({ success: true, data: sessions });
}

export function getSession(req: Request, res: Response): void {
  const { sessionId } = req.params;
  const session = orchestrator.getSession(sessionId);
  if (!session) {
    res.status(404).json({ success: false, error: 'Session not found' });
    return;
  }
  res.json({ success: true, data: session });
}

// ── Approvals ─────────────────────────────────────────────────────────────────

export function respondApproval(req: Request, res: Response): void {
  const { requestId } = req.params;
  const { approved, userId, selectedAction } = req.body as {
    approved: boolean;
    userId: string;
    selectedAction: string;
  };

  const handled = orchestrator.respondToApproval({
    requestId,
    userId,
    approved,
    selectedAction,
    respondedAt: new Date(),
  });

  if (!handled) {
    res.status(404).json({ success: false, error: 'Approval request not found or expired' });
    return;
  }

  res.json({ success: true });
}

// ── Model routing info ────────────────────────────────────────────────────────

export function getRoutingDecision(req: Request, res: Response): void {
  const { category, sensitive, quality } = req.query as {
    category?: string;
    sensitive?: string;
    quality?: string;
  };

  if (!category) {
    res.status(400).json({ success: false, error: 'category query param required' });
    return;
  }

  const decision = route({
    category: category as TaskCategory,
    containsSensitiveData: sensitive === 'true',
    requiresHighQuality: quality === 'true',
  });

  res.json({ success: true, data: decision });
}

// ── Health ────────────────────────────────────────────────────────────────────

export function healthCheck(_req: Request, res: Response): void {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? '1.0.0',
  });
}

// ── Route registration helper ─────────────────────────────────────────────────

export function registerDashboardRoutes(
  app: { get: Function; post: Function }
): void {
  app.get('/api/health',                   healthCheck);
  app.get('/api/metrics',                  getMetrics);
  app.get('/api/sessions',                 getSessions);
  app.get('/api/sessions/:sessionId',      getSession);
  app.post('/api/approvals/:requestId',    respondApproval);
  app.get('/api/routing',                  getRoutingDecision);
}
