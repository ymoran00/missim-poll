"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function EditorLogin({ title }: { title: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/editor/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(payload?.error ?? "הכניסה נכשלה");
        return;
      }
      setPassword("");
      router.refresh();
    } catch {
      setError("הכניסה נכשלה");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={login}>
      <h1 className="text-center text-2xl font-semibold">{title}</h1>
      <label className="flex flex-col gap-2 text-sm">
        סיסמה
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="min-h-12 rounded-xl border border-line bg-card px-3 text-base"
        />
      </label>
      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
      <button
        type="submit"
        className="min-h-12 rounded-xl bg-accent text-white disabled:opacity-60"
        disabled={pending || password.length === 0}
      >
        כניסה
      </button>
    </form>
  );
}
