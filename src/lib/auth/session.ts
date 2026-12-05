import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { Role, SessionUser } from '@/lib/types';

export const SESSION_COOKIE_NAME = 'webintent_session';

const VALID_ROLES: Role[] = ['viewer', 'analyst', 'admin'];

const ROLE_PERSONAS: Record<Role, { userId: string; userName: string }> = {
  viewer: { userId: 'usr_viewer', userName: 'Alex Rivera (Viewer)' },
  analyst: { userId: 'usr_analyst', userName: 'Jordan Chen (Analyst)' },
  admin: { userId: 'usr_admin', userName: 'Morgan Vance (Admin)' },
};

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || 'webintent-os-dev-secret-change-me';
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
}

export function createSessionToken(role: Role): string {
  const safeRole: Role = VALID_ROLES.includes(role) ? role : 'viewer';
  const persona = ROLE_PERSONAS[safeRole];
  const session: SessionUser & { iat: number } = {
    userId: persona.userId,
    userName: persona.userName,
    role: safeRole,
    iat: Date.now(),
  };
  const encoded = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  const signature = signPayload(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = signPayload(encoded);

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionUser;
    if (!VALID_ROLES.includes(parsed.role)) return null;
    return {
      userId: parsed.userId,
      userName: parsed.userName,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export function getDefaultSession(): SessionUser {
  return {
    ...ROLE_PERSONAS.analyst,
    role: 'analyst',
  };
}

export async function getServerSession(): Promise<SessionUser> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const verified = verifySessionToken(raw);
    if (verified) return verified;
  } catch {
    // Outside request context (e.g. unit tests) fall back cleanly
  }
  return getDefaultSession();
}

export function isValidRole(value: unknown): value is Role {
  return typeof value === 'string' && VALID_ROLES.includes(value as Role);
}
