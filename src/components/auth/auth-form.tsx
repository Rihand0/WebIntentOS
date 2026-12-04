"use client";
import { useState } from "react";
import type { FormEvent } from "react";
import { authClient } from "@/lib/auth/client";

export function AuthForm({ allowSignUp }: { allowSignUp: boolean }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const registering = allowSignUp && mode === "signup";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    setBusy(true);
    setMessage("");

    try {
      const result = registering
        ? await authClient.signUp.email({
            email, password,
            name: String(fields.get("name") ?? "").trim(),
          })
        : await authClient.signIn.email({ email, password });

      if (result.error) {
        setMessage(registering
          ? "Registration failed. Check the details or sign in."
          : "Sign in failed. Check your email and password.");
        return;
      }

      window.location.replace("/");
    } catch {
      setMessage("Unable to contact authentication. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" className="wi-auth-form" onSubmit={submit}>
      {registering && <label>Name
        <input name="name" autoComplete="name" required maxLength={80} />
      </label>}
      <label>Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>Password
        <input name="password" type="password"
          autoComplete={registering ? "new-password" : "current-password"}
          minLength={12} maxLength={128} required />
      </label>
      {message && <p className="wi-auth-error" role="alert">{message}</p>}
      <button type="submit" className="wi-button" disabled={busy}>
        {busy ? "Please wait..." : registering ? "Create account" : "Sign in"}
      </button>
      {allowSignUp && <button type="button" className="wi-auth-switch"
        disabled={busy} onClick={() => {
          setMode(registering ? "signin" : "signup");
          setMessage("");
        }}>
        {registering ? "Back to sign in" : "Create a local test account"}
      </button>}
    </form>
  );
}