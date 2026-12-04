import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <section className="wi-card">
      <h1>Access denied</h1>
      <p>Your current role does not grant access to that resource.</p>
      <p className="wi-muted">Contact your workspace administrator.</p>
      <Link href="/" className="wi-link">Back to overview</Link>
    </section>
  );
}