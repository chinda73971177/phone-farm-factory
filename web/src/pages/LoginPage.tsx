import { FormEvent, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

export function LoginPage() {
  const { token, login } = useAuth();
  const [username, setUsername] = useState("zidane");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (token) return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-ztc-bg px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-[360px] rounded-lg border border-ztc-border bg-white p-6 shadow-card"
      >
        <h1 className="text-[15px] font-semibold text-ztc-text">Phone Farm</h1>
        <p className="mt-1 text-[13px] text-ztc-muted">Sign in with your username.</p>
        <label className="mt-6 block text-[13px] text-ztc-text">
          Username
          <input
            className="field-input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            type="text"
            autoComplete="username"
            required
          />
        </label>
        <label className="mt-4 block text-[13px] text-ztc-text">
          Password
          <input
            className="field-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <div className="mt-3 text-[13px] text-ztc-red">{error}</div>}
        <button disabled={busy} className="btn-primary mt-6 w-full">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
