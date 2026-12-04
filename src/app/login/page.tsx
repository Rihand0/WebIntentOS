import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/access";
import { signupOpen } from "@/lib/auth/config";
import { AuthForm } from "@/components/auth/auth-form";

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="wi-auth-wait">Checking session...</p>}>
      <LoginContent />
    </Suspense>
  );
}

async function LoginContent() {
  if (await getActor()) redirect("/");

  return (
    <main className="wi-auth-screen">
      <section className="wi-auth-card">
        <p className="wi-auth-brand">WebIntentOS</p>
        <h1>Operations workspace</h1>
        <p className="wi-muted">Sign in with your authorized account.</p>
        <AuthForm allowSignUp={signupOpen()} />
      </section>
    </main>
  );
}