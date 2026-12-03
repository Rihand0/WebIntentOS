import Link from "next/link";

export default function PaymentNotFound() {
  return (
    <section className="wi-card">
      <h2>Payment not found</h2>
      <p>Check the payment ID and try again.</p>
      <Link className="wi-link" href="/payments">Back to payments</Link>
    </section>
  );
}