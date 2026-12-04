"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";

export function SignOut() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setMessage("Sign out failed. Please retry.");
        return;
      }
      window.location.replace("/login");
    } catch {
      setMessage("Sign out failed. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wi-auth-signout">
      <button className="wi-button" type="button" disabled={busy}
        onClick={signOut}>{busy ? "Signing out..." : "Sign out"}</button>
      {message && <p className="wi-auth-error" role="alert">{message}</p>}
    </div>
  );
}