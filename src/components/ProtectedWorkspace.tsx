import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth/session';
import { AppShell } from './AppShell';

export default async function ProtectedWorkspace({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect('/login');
  return <AppShell session={session}>{children}</AppShell>;
}
