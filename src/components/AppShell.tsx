'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Bug,
  CreditCard,
  History,
  Package,
  ShoppingCart,
} from 'lucide-react';
import { IntentBar } from './IntentBar';
import { WorkflowPanel } from './WorkflowPanel';
import { RoleBadge } from './RoleBadge';
import { useIntentStore } from '@/store/useIntentStore';
import type { FailureInjectionMode, Role, SessionUser } from '@/lib/types';

const NAV_ITEMS = [
  { href: '/products', label: 'Products', icon: Package },
  { href: '/orders', label: 'Orders', icon: ShoppingCart },
  { href: '/payments', label: 'Payments', icon: CreditCard },
  { href: '/reports', label: 'Reports', icon: BarChart3 },
  { href: '/history', label: 'Action History', icon: History },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { session, setSession, failureInjection, setFailureInjection } = useIntentStore();

  useEffect(() => {
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data: { session?: SessionUser }) => {
        if (data.session) {
          setSession(data.session);
        }
      })
      .catch(() => {
        // ignore initial fetch error
      });
  }, [setSession]);

  async function handleRoleChange(newRole: Role) {
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: newRole }),
    });
    if (res.ok) {
      const sessionRes = await fetch('/api/auth/session');
      const data = (await sessionRes.json()) as { session?: SessionUser };
      if (data.session) {
        setSession(data.session);
      }
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-800 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/payments" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500 text-white">
                <Activity className="h-4 w-4" />
              </span>
              <span>WebIntentOS</span>
            </Link>

            <nav className="flex flex-wrap items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs">
              <Bug
                className={`h-3.5 w-3.5 ${
                  failureInjection !== 'none' ? 'text-amber-400' : 'text-slate-400'
                }`}
              />
              <span className="text-slate-300">Inject Failure:</span>
              <select
                aria-label="Failure injection mode"
                value={failureInjection}
                onChange={(e) => setFailureInjection(e.target.value as FailureInjectionMode)}
                className="bg-transparent font-medium text-white focus:outline-none"
              >
                <option value="none" className="bg-slate-900">
                  Off
                </option>
                <option value="transient" className="bg-slate-900">
                  Transient (Safe Retry)
                </option>
                <option value="hard" className="bg-slate-900">
                  Hard Failure (Stop)
                </option>
              </select>
            </div>

            <div className="flex items-center gap-2 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs">
              <RoleBadge role={session.role} />
              <select
                aria-label="Demo role switcher"
                value={session.role}
                onChange={(e) => void handleRoleChange(e.target.value as Role)}
                className="bg-transparent font-medium text-white focus:outline-none"
              >
                <option value="viewer" className="bg-slate-900">
                  Viewer (Read-Only)
                </option>
                <option value="analyst" className="bg-slate-900">
                  Analyst (Reports & CSV)
                </option>
                <option value="admin" className="bg-slate-900">
                  Admin (Full Access)
                </option>
              </select>
            </div>
          </div>
        </div>
      </header>

      <IntentBar />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row">
        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
        <WorkflowPanel />
      </div>
    </div>
  );
}
