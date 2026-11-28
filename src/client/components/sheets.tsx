import { useState } from "react";
import { useNavigate } from "react-router";
import { CATEGORIES } from "../../shared/types";
import { ApiError, api, invalidate } from "../lib/api";
import { getAuthClient, useAuthConfig } from "../lib/auth";
import { Button } from "../ui/primitives";
import { Sheet } from "../ui/Sheet";
import { notify } from "../ui/Toaster";
import { TextInput } from "../ui/text-input";

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8z"
      />
    </svg>
  );
}

export function SignInSheet({ open, onOpenChange, reason }: { open: boolean; onOpenChange: (o: boolean) => void; reason?: string }) {
  const providers = useAuthConfig();
  const navigate = useNavigate();
  // A contextual prompt ("Sign up to rate this") starts on sign-up; the header button on sign-in.
  const [mode, setMode] = useState<"in" | "up">(reason ? "up" : "in");
  const [lastReason, setLastReason] = useState(reason);
  if (reason !== lastReason) {
    setLastReason(reason);
    setMode(reason ? "up" : "in");
  }
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function social(provider: "github") {
    await (await getAuthClient()).signIn.social({ provider, callbackURL: window.location.pathname });
  }

  async function submit(form: FormData) {
    setPending(true);
    setError(null);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "") || email.split("@")[0];
    const authClient = await getAuthClient();
    const res = mode === "up" ? await authClient.signUp.email({ email, password, name }) : await authClient.signIn.email({ email, password });
    setPending(false);
    if (res.error) {
      setError(res.error.message ?? "That didn't work. Try again.");
      return;
    }
    invalidate("/");
    onOpenChange(false);
    // New accounts go through onboarding (skippable, resumable) instead of a toast.
    if (mode === "up") navigate("/welcome");
    else notify("Signed in");
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={mode === "up" ? (reason ?? "Create your account") : "Sign in to Stxcks"}>
      {mode === "up" && (
        <p className="mt-1.5 text-center text-[14px] leading-[1.5] text-muted md:text-left">
          Rate what you read on Substack, keep a shelf, and see what other readers think. Free.
        </p>
      )}
      <div className="mt-5 flex flex-col gap-2.5">
        {providers?.github && (
          <Button size="md" className="h-11 w-full" onClick={() => social("github")}>
            <GitHubMark /> Continue with GitHub
          </Button>
        )}
        {providers?.github && (
          <div className="my-1 flex items-center gap-3 text-[12px] text-muted">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>
        )}
        <form
          className="flex flex-col gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(new FormData(e.currentTarget));
          }}
        >
          {mode === "up" && <TextInput name="name" placeholder="Name" autoComplete="name" aria-label="Name" />}
          <TextInput name="email" type="email" required placeholder="Email" autoComplete="email" aria-label="Email" />
          <TextInput
            name="password"
            type="password"
            required
            minLength={8}
            placeholder="Password"
            autoComplete={mode === "up" ? "new-password" : "current-password"}
            aria-label="Password"
          />
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" size="md" className="h-11 w-full max-md:h-[50px] max-md:rounded-[24px]" disabled={pending}>
            {mode === "up" ? "Create account" : "Sign in"}
          </Button>
        </form>
        <button
          type="button"
          className="mt-1 min-h-[44px] text-[13px] text-muted hover:text-fg"
          onClick={() => {
            setMode(mode === "up" ? "in" : "up");
            setError(null);
          }}
        >
          {mode === "up" ? "Have an account? Sign in" : "New here? Create an account"}
        </button>
      </div>
    </Sheet>
  );
}

export function AddPublicationSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(form: FormData) {
    setPending(true);
    setError(null);
    try {
      const res = await api<{ slug: string; added: number; existed: boolean }>("/publications", {
        method: "POST",
        json: { url: form.get("url"), category: form.get("category") },
      });
      invalidate("/");
      onOpenChange(false);
      notify(res.existed ? "Already in Stxcks" : "Publication added", res.existed ? undefined : `${res.added} posts imported`);
      navigate(`/p/${res.slug}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Add a publication">
      <form
        className="mt-4 flex flex-col gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(new FormData(e.currentTarget));
        }}
      >
        <TextInput
          name="url"
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="go"
          required
          placeholder="https://example.substack.com"
          aria-label="Substack URL"
          autoFocus
        />
        <select
          name="category"
          aria-label="Category"
          defaultValue="Culture"
          className="h-10 rounded-[var(--radius-sm)] border border-line-strong bg-bg px-3 text-[14px] max-md:h-12 max-md:rounded-[18px] max-md:text-[16px]"
        >
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <p className="text-[13px] text-muted">We read its public RSS feed and link every post back to Substack.</p>
        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" className="h-11 w-full max-md:h-[50px] max-md:rounded-[24px]" disabled={pending}>
          {pending ? "Adding…" : "Add publication"}
        </Button>
      </form>
    </Sheet>
  );
}
