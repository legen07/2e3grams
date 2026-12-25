"use client";

import { useState } from "react";
import { api } from "../../lib/client.ts";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const from =
    typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("from") ?? "/")
      : "/";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api<{ ok: boolean }>("/api/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      window.location.href = from;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <h1>
            2e3<em>grams</em>
          </h1>
          <p className="login-subtitle">Control panel — sign in</p>
        </div>
        <form onSubmit={submit} className="login-form">
          <div className="fld">
            <label htmlFor="pw">Panel access password</label>
            <input
              id="pw"
              type="password"
              className="txt"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          {error && <div className="err">✖ {error}</div>}
          <div className="actions">
            <button className="btn" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </div>
        </form>
        {error === null && password.length > 0 && <div className="err">✖ Invalid password.</div>}
      </div>
      <p className="login-note">
        Set <code>system.admin_password</code> in <code>cordis.yml</code> to enable access control.
        Without it, the panel is open to anyone on this machine.
      </p>
    </div>
  );
}
