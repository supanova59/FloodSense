"use client";
import { useState, type FormEvent } from "react";
import Modal from "./Modal";
import { useT } from "./I18n";

export type User = { id: string; name: string; role: "resident" | "admin" };

/** Sign-in / registration for the neighbourhood service, opened on demand. */
export default function AuthDialog({
  onClose,
  onSignedIn,
}: {
  onClose: () => void;
  onSignedIn: (user: User) => void;
}) {
  const { t, tx } = useT();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/street/${register ? "auth/register" : "auth/login"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            Object.fromEntries(new FormData(e.currentTarget)),
          ),
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Sign-in failed.");
      onSignedIn(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      titleId="auth-title"
      kicker={t("Report a condition")}
      title={register ? t("Create an account") : t("Sign in to report")}
      sub={t("Reports are reviewed before they change street conditions.")}
      busy={busy}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        {register && (
          <div>
            <label htmlFor="auth-name" className="field-label">
              {t("Name")}
            </label>
            <input
              id="auth-name"
              className="field"
              name="name"
              required
              maxLength={80}
              autoComplete="name"
            />
          </div>
        )}
        <div>
          <label htmlFor="auth-email" className="field-label">
            {t("Email")}
          </label>
          <input
            id="auth-email"
            className="field"
            name="email"
            type="email"
            required
            autoComplete="email"
            autoFocus
          />
        </div>
        <div>
          <label htmlFor="auth-password" className="field-label">
            {t("Password")}
          </label>
          <input
            id="auth-password"
            className="field"
            name="password"
            type="password"
            required
            minLength={register ? 12 : 1}
            maxLength={128}
            aria-describedby={register ? "auth-password-hint" : undefined}
            autoComplete={register ? "new-password" : "current-password"}
          />
          {register && (
            <p id="auth-password-hint" className="mt-1 text-xs text-slate-600">
              {t("At least 12 characters.")}
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm font-semibold text-rose-700">
            {tx(error)}
          </p>
        )}
        <button className="btn-primary w-full" disabled={busy}>
          {busy
            ? t("Please wait…")
            : register
              ? t("Create account")
              : t("Sign in")}
        </button>
        <button
          type="button"
          className="min-h-11 w-full text-sm font-semibold text-blue-700 underline"
          onClick={() => {
            setRegister(!register);
            setError("");
          }}
        >
          {register
            ? t("Already registered? Sign in")
            : t("New contributor? Create an account")}
        </button>
      </form>
    </Modal>
  );
}
