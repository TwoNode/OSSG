"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { MIN_PASSWORD_LENGTH, type SetupStatus } from "@/ossg/domain/setup";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { AuthSplitLayout } from "@/ossg/host/web/auth";
import { useTheme } from "@/ossg/host/web/shell";
import {
  Alert,
  AlertDescription,
  Button,
  Input,
  Label,
  PasswordInput,
} from "@/ossg/host/web/ui";
import { errorText, ossgFetch, OssgApiError } from "@/ossg/web/apiClient";

const { colors } = OSSG_CONFIG;

type Stage = "loading" | "closed" | "open" | "done";

/** The first message in a failed request: a field's own text when the server gave one. */
function failureText(err: unknown): string {
  if (err instanceof OssgApiError && err.details) {
    const found = (value: unknown): string | undefined => {
      if (typeof value === "string") return value;
      if (value && typeof value === "object") {
        for (const inner of Object.values(value)) {
          const text = found(inner);
          if (text) return text;
        }
      }
      return undefined;
    };
    const text = found(err.details);
    if (text) return text;
  }
  return errorText(err);
}

/** First-run setup: creates the first Super Admin, guarded by the SETUP_TOKEN setting. */
export default function SetupScreen() {
  const { theme } = useTheme();
  const [stage, setStage] = useState<Stage>("loading");
  const [token, setToken] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    ossgFetch<SetupStatus>("/setup")
      .then((status) => live && setStage(status.open ? "open" : "closed"))
      .catch((err) => {
        if (!live) return;
        setError(errorText(err));
        setStage("closed");
      });
    return () => {
      live = false;
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await ossgFetch("/setup", {
        method: "POST",
        body: { token, firstName, lastName, email, password },
      });
      setPassword("");
      setConfirm("");
      setToken("");
      setStage("done");
    } catch (err) {
      if (err instanceof OssgApiError && err.status === 409) {
        // Someone else finished setup first.
        setStage("closed");
      }
      setError(failureText(err));
    } finally {
      setBusy(false);
    }
  }

  const heading = theme === "dark" ? "#fff" : colors.dark;
  const button = {
    background: `linear-gradient(90deg, ${colors.dark}, ${colors.green})`,
  };
  const buttonClass =
    "w-full px-6 py-3 h-auto text-white dark:text-white rounded-lg font-semibold text-lg shadow hover:opacity-90 transition";

  return (
    <AuthSplitLayout
      accent={colors.green}
      accentDark={colors.dark}
      background={`linear-gradient(135deg, ${colors.deep} 0%, ${colors.green} 100%)`}
      logoSrc={OSSG_CONFIG.logoPath}
      logoAlt="Office of the Surveyor-General"
      eyebrow={OSSG_CONFIG.name}
      headline="Office of the State Surveyor-General."
      description="First-time setup: create the Super Admin account."
    >
      <div className="bg-white dark:bg-surface dark:border dark:border-white/10 rounded-2xl shadow-xl dark:shadow-none p-8 max-w-md w-full flex flex-col items-center">
        <img
          src={OSSG_CONFIG.logoPath}
          alt="Office of the Surveyor-General"
          className="w-20 h-20 rounded-full shadow-lg border-4 object-contain bg-white mb-6"
          style={{ borderColor: `${colors.green}22` }}
        />

        {stage === "loading" && (
          <Loader2
            className="h-8 w-8 animate-spin"
            style={{ color: colors.green }}
            aria-label="Loading"
          />
        )}

        {stage === "closed" && (
          <div className="w-full flex flex-col items-center gap-4 text-center">
            <AlertCircle
              className="h-10 w-10"
              style={{ color: colors.green }}
            />
            <h1 className="text-2xl font-extrabold" style={{ color: heading }}>
              Setup is closed
            </h1>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {error ??
                "This page is only for the very first account. Sign in with yours."}
            </p>
            <Link href={OSSG_CONFIG.loginPath}>
              <Button
                className="px-6 py-3 h-auto text-white dark:text-white rounded-lg font-semibold shadow hover:opacity-90 transition"
                style={button}
              >
                Go to sign in
              </Button>
            </Link>
          </div>
        )}

        {stage === "done" && (
          <div className="w-full flex flex-col items-center gap-4 text-center">
            <CheckCircle2
              className="h-10 w-10"
              style={{ color: colors.green }}
            />
            <h1 className="text-2xl font-extrabold" style={{ color: heading }}>
              Super Admin created
            </h1>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Sign in with the email and password you just chose. This page is
              now closed.
            </p>
            <Link href={OSSG_CONFIG.loginPath}>
              <Button
                className="px-6 py-3 h-auto text-white dark:text-white rounded-lg font-semibold shadow hover:opacity-90 transition"
                style={button}
              >
                Continue to sign in
              </Button>
            </Link>
          </div>
        )}

        {stage === "open" && (
          <>
            <h1
              className="text-3xl font-extrabold mb-2 text-center"
              style={{ color: heading }}
            >
              Set up OSSG
            </h1>
            <p
              className="mb-6 text-base font-medium text-center"
              style={{ color: colors.green }}
            >
              Create the Super Admin. You add the other officers after signing
              in.
            </p>

            {error && (
              <Alert variant="destructive" className="mb-4 text-left">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <form
              onSubmit={submit}
              className="w-full flex flex-col gap-4 text-left"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="setupToken">Setup token</Label>
                <PasswordInput
                  id="setupToken"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  required
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="firstName">First name</Label>
                  <Input
                    id="firstName"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                    maxLength={80}
                    autoComplete="given-name"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="lastName">Last name</Label>
                  <Input
                    id="lastName"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                    maxLength={80}
                    autoComplete="family-name"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">Password</Label>
                <PasswordInput
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  autoComplete="new-password"
                />
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  At least {MIN_PASSWORD_LENGTH} characters.
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="confirmPassword">Confirm password</Label>
                <PasswordInput
                  id="confirmPassword"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  autoComplete="new-password"
                />
              </div>

              <Button
                type="submit"
                disabled={busy}
                className={buttonClass}
                style={button}
              >
                {busy ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  "Create Super Admin"
                )}
              </Button>
            </form>
          </>
        )}
      </div>
    </AuthSplitLayout>
  );
}
