import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'WebIntentOS — Intent-Based Payments & Orders Admin',
  description: 'Intent-based workflow planner and executor over real PostgreSQL state.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
