"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="wi-card">
      <h2>Unable to load this page</h2>
      <p className="wi-muted">
        Check the database connection and try again.
      </p>
      <button className="wi-button" onClick={reset}>
        Try again
      </button>
    </section>
  );
}