import { betterAuth } from 'better-auth';
import type { Pool } from 'pg';
import { getPool } from '../db';

export function authOrigin(): string {
  const value = process.env.BETTER_AUTH_URL;
  if (!value) throw new Error('BETTER_AUTH_URL must be configured');
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
    url.pathname !== '/' || url.search || url.hash) {
    throw new Error('BETTER_AUTH_URL must be an origin, without a path');
  }
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('HTTPS is required outside local development');
  }
  return url.origin;
}

export function makeAuth(pool: Pool) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error('BETTER_AUTH_SECRET must be at least 32 characters');
  const baseURL = authOrigin();
  return betterAuth({
    database: pool,
    baseURL,
    secret,
    trustedOrigins: [baseURL],
    // Signup is used only by the offline account-provisioning script.
    // The HTTP handler exposes sign-in/sign-out only, not sign-up.
    emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128, autoSignIn: false },
    user: {
      additionalFields: {
        role: { type: ['viewer', 'analyst', 'admin'], required: true, defaultValue: 'viewer', input: false },
      },
    },
    session: { expiresIn: 60 * 60 * 24, updateAge: 0, disableSessionRefresh: true, cookieCache: { enabled: false } },
    rateLimit: { enabled: true, storage: 'database', window: 60, max: 100,
      customRules: { '/sign-in/email': { window: 60, max: 5 } } },
    advanced: { cookiePrefix: 'webintentos-auth' },
  });
}

let instance: ReturnType<typeof makeAuth> | undefined;
export function getAuth() {
  return instance ??= makeAuth(getPool());
}
