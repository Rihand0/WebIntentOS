'use client';

import type { Role } from '@/lib/types';

const ROLE_STYLES: Record<Role, string> = {
  viewer: 'bg-slate-100 text-slate-700 border-slate-300',
  analyst: 'bg-sky-50 text-sky-700 border-sky-300',
  admin: 'bg-indigo-50 text-indigo-700 border-indigo-300',
};

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${ROLE_STYLES[role]}`}
    >
      {role}
    </span>
  );
}
