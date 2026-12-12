"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function Field({
  id,
  label,
  value,
  onChange,
  autoComplete,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  hint?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className="pr-12"
          required
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
          aria-label={show ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Current + new + confirm. Used for the forced first-sign-in change and from the account menu. */
export function ChangePasswordForm({
  currentLabel = "Current password",
  submitLabel = "Change password",
  onDone,
  id = "change-password",
}: {
  currentLabel?: string;
  submitLabel?: string;
  onDone?: () => void;
  id?: string;
}) {
  const setOwnPassword = useMutation(api.users.setOwnPassword);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (next.length < 10) return setError("Use at least 10 characters for the new password.");
    if (next !== confirm) return setError("The two new passwords do not match.");
    setBusy(true);
    try {
      const res = await setOwnPassword({ currentPassword: current, newPassword: next });
      if (!res.ok) return setError(res.error);
      toast.success("Password changed");
      setCurrent("");
      setNext("");
      setConfirm("");
      onDone?.();
    } catch {
      setError("Could not change the password. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id={id} onSubmit={onSubmit} className="space-y-5" noValidate>
      <Field id={`${id}-current`} label={currentLabel} value={current} onChange={setCurrent} autoComplete="current-password" />
      <Field
        id={`${id}-new`}
        label="New password"
        value={next}
        onChange={setNext}
        autoComplete="new-password"
        hint="At least 10 characters. Avoid common words and names."
      />
      <Field id={`${id}-confirm`} label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
      {error && (
        <p role="alert" className="rounded-lg band-bg-due30 px-3 py-2.5 text-[13px] font-semibold text-band-due30-fg">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy || !current || !next || !confirm}>
        {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}
        {submitLabel}
      </Button>
    </form>
  );
}
