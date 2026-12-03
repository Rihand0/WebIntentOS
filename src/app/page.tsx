import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <p className="text-sm font-semibold text-emerald-600">
        CHUNK 1 / FOUNDATION
      </p>
      <h1 className="mt-3 text-4xl font-bold">
        WebIntentOS
      </h1>
      <p className="mt-4 text-lg text-slate-600">
        Intent-driven workflows, backed by PostgreSQL.
      </p>
      <Link
        href="/api/health"
        className="mt-8 inline-block rounded-lg bg-slate-900
                   px-5 py-3 text-white"
      >
        Check database health
      </Link>
    </main>
  );
}