import { getDb, type Db } from '@/lib/db';
import type { AuditLogEntry, PlannedStep, Role } from '@/lib/types';

export interface AppendAuditInput {
  runId: string;
  userName: string;
  role: Role;
  intent: string;
  plan: PlannedStep[];
  stepId: string;
  action: string;
  params: Record<string, unknown>;
  status: string;
  error?: string | null;
  beforeState?: unknown;
  afterState?: unknown;
}

export async function appendAuditLog(input: AppendAuditInput, db: Db = getDb()): Promise<number> {
  const sql = `
    INSERT INTO audit_logs (
      run_id, timestamp, user_name, role, intent, plan_json, step_id,
      action, params_json, status, error, before_state_json, after_state_json
    ) VALUES (
      @run_id, @timestamp, @user_name, @role, @intent, @plan_json, @step_id,
      @action, @params_json, @status, @error, @before_state_json, @after_state_json
    )
  RETURNING id
  `;

  const result = await db.one(sql, {
    run_id: input.runId,
    timestamp: new Date().toISOString(),
    user_name: input.userName,
    role: input.role,
    intent: input.intent,
    plan_json: JSON.stringify(input.plan),
    step_id: input.stepId,
    action: input.action,
    params_json: JSON.stringify(input.params),
    status: input.status,
    error: input.error ?? null,
    before_state_json: input.beforeState !== undefined ? JSON.stringify(input.beforeState) : null,
    after_state_json: input.afterState !== undefined ? JSON.stringify(input.afterState) : null,
  });

  return Number(result!.id);
}

export async function listAuditLogs(filters?: {
  status?: string;
  action?: string;
  runId?: string;
  limit?: number;
}): Promise<AuditLogEntry[]> {
  const db = getDb();
  const conditions: string[] = [];
  const params: Record<string, string | number> = {};

  if (filters?.status && filters.status !== 'all') {
    conditions.push('status = @status');
    params.status = filters.status;
  }
  if (filters?.action && filters.action !== 'all') {
    conditions.push('action = @action');
    params.action = filters.action;
  }
  if (filters?.runId) {
    conditions.push('run_id = @runId');
    params.runId = filters.runId;
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = filters?.limit ?? 200;
  params.limit = limit;

  return await db.all(`SELECT * FROM audit_logs ${where} ORDER BY id DESC LIMIT @limit`, params) as AuditLogEntry[];
}
