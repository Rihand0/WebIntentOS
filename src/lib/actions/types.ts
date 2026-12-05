import type Database from 'better-sqlite3';
import type { z } from 'zod';
import type { RiskLevel, Role, SessionUser, UIEffect } from '@/lib/types';

export interface ActionExecutionContext {
  db: Database.Database;
  session: SessionUser;
  runId: string;
}

export interface ActionExecutionResult {
  data: Record<string, unknown>;
  uiEffects: UIEffect[];
  beforeState: unknown;
  afterState: unknown;
}

export interface ActionVerificationResult {
  ok: boolean;
  message: string;
}

export interface ActionDefinition<TParams = Record<string, unknown>> {
  name: string;
  description: string;
  paramsSchema: z.ZodType<TParams, z.ZodTypeDef, unknown>;
  allowedRoles: Role[];
  riskLevel: RiskLevel;
  idempotent: boolean;
  execute: (
    params: TParams,
    ctx: ActionExecutionContext
  ) => Promise<ActionExecutionResult> | ActionExecutionResult;
  verify: (
    params: TParams,
    result: ActionExecutionResult,
    ctx: ActionExecutionContext
  ) => Promise<ActionVerificationResult> | ActionVerificationResult;
}
