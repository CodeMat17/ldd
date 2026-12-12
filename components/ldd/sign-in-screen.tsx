"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { motion } from "framer-motion";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EASE } from "@/lib/bands";
import { Mark } from "./wordmark";
import { ThemeToggle } from "./theme-toggle";

function describeError(userError: { error: string; [k: string]: unknown }): string {
  switch (userError.error) {
    case "USER_NOT_FOUND":
    case "INVALID_CREDENTIALS":
      return "That username and password do not match our records.";
    case "RATE_LIMITED":
      return "Too many attempts. Wait a minute, then try again.";
    case "USERNAME_TAKEN":
      return "That username is already in use.";
    case "PASSWORD_TOO_SHORT":
      return `Use at least ${userError.minimumLength ?? 8} characters for the password.`;
    case "PASSWORD_TOO_COMMON":
      return "That password is too common. Choose a less predictable one.";
    case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
      return "The password cannot start or end with a space.";
    case "USERNAME_HAS_INVALID_CHARACTERS":
      return "The username contains characters that are not allowed.";
    case "OTHER_ERROR": {
      const cause = userError.cause as { data?: unknown; message?: string } | undefined;
      if (typeof cause?.data === "string") return cause.data;
      return "We could not reach the server. Check your connection and try again.";
    }
    default:
      return "Something went wrong. Try again.";
  }
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  disabled?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          name={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          required
          disabled={disabled}
          className="pr-12"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground hover:text-foreground"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}

function BrandPanel() {
  return (
    <div className="relative overflow-hidden bg-[oklch(0.32_0.07_158)] text-white dark:bg-[oklch(0.24_0.05_160)]">
      <div aria-hidden className="perforation absolute inset-y-0 left-0 w-12 opacity-[0.05]" />
      <div aria-hidden className="perforation absolute inset-y-0 right-0 w-12 opacity-[0.05]" />
      <div className="relative flex h-full flex-col px-8 py-8 md:px-16 md:py-14">
        <div className="flex items-center gap-3">
          <Mark className="size-12" />
          <span className="text-[13px] font-extrabold tracking-[0.18em] text-white/80">NFVCB</span>
        </div>
        <div className="mt-10 md:mt-auto">
          <p className="text-[13px] font-bold tracking-[0.16em] text-white/70 uppercase">
            National Film and Video Censors Board
          </p>
          <h1 className="mt-3 max-w-md text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em] md:text-[40px]">
            Library &amp; Documentation Department
          </h1>
          <div className="mt-6 h-px w-24 bg-[var(--accent-gold)]" />
          <p className="mt-6 hidden max-w-sm text-[15px] text-white/75 md:block">
            The official registry of distribution, exhibition, rental and sales licences across the six
            geopolitical zones and the FCT.
          </p>
        </div>
        <p className="mt-auto hidden pt-10 text-[12px] font-semibold text-white/55 md:block">
          Authorised staff only. Activity is recorded.
        </p>
      </div>
    </div>
  );
}

export function SignInScreen() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const needsSetup = useQuery(api.users.needsSetup);
  const setName = useMutation(api.users.setName);
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);

  const [name, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hello, setHello] = useState<string | null>(null);
  const pending = signingIn || signingUp;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- time-aware greeting is client-only
    setHello(greeting());
  }, []);

  useEffect(() => {
    if (!isLoading && isAuthenticated) router.replace("/");
  }, [isLoading, isAuthenticated, router]);

  const setup = needsSetup === true;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const creds = { username: username.trim().toLowerCase(), password };
    if (setup) {
      if (name.trim().length < 2) return setError("Enter your full name.");
      if (password !== confirm) return setError("The two passwords do not match.");
      const res = await signUp(creds);
      if (res.status !== "complete") return setError(describeError(res.userError));
      await setName({ name });
    } else {
      const res = await signIn(creds);
      if (res.status !== "complete") return setError(describeError(res.userError));
    }
    router.replace("/");
  }

  return (
    <div className="grid min-h-dvh md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <BrandPanel />
      <div className="relative flex flex-col bg-background">
        <div className="flex justify-end p-3">
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-start justify-center px-4 pb-12 md:items-center md:px-10">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="w-full max-w-[400px]"
          >
            <p className="micro">{setup ? "First-time setup" : "Staff sign-in"}</p>
            <h2 className="mt-1.5 text-[22px] font-extrabold tracking-[-0.02em] md:text-[28px]">
              {setup ? "Create the administrator account" : "Sign in to the registry"}
            </h2>
            <p className="mt-1 min-h-[22px] text-[15px] text-muted-foreground">
              {setup
                ? "This account can approve and revoke licences. Self-registration closes once it exists."
                : hello && `${hello}. Use your departmental username.`}
            </p>

            {needsSetup === undefined ? (
              <div className="mt-8 space-y-4">
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
              </div>
            ) : (
              <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
                {setup && (
                  <div className="space-y-2">
                    <Label htmlFor="name">Full name</Label>
                    <Input
                      id="name"
                      value={name}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      required
                      disabled={pending}
                    />
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    name="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    disabled={pending}
                  />
                </div>
                <PasswordField
                  id="password"
                  label="Password"
                  value={password}
                  onChange={setPassword}
                  autoComplete={setup ? "new-password" : "current-password"}
                  disabled={pending}
                />
                {setup && (
                  <PasswordField
                    id="confirm"
                    label="Confirm password"
                    value={confirm}
                    onChange={setConfirm}
                    autoComplete="new-password"
                    disabled={pending}
                  />
                )}

                {error && (
                  <p role="alert" className="rounded-lg band-bg-due30 px-3 py-2.5 text-[13px] font-semibold text-band-due30-fg">
                    {error}
                  </p>
                )}

                <Button type="submit" size="lg" className="w-full" disabled={pending || !username || !password}>
                  {pending ? <Loader2 className="animate-spin" /> : setup ? <ShieldCheck /> : null}
                  {setup ? "Create account and sign in" : "Sign in"}
                </Button>
              </form>
            )}
            {!setup && needsSetup !== undefined && (
              <p className="mt-6 text-[13px] text-muted-foreground">
                No account? Ask the department administrator to set one up for you.
              </p>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
