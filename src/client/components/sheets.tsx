import { useState } from "react";
import { useNavigate } from "react-router";
import { CATEGORIES } from "../../shared/types";
import { api, ApiError, invalidate } from "../lib/api";
import { authClient, useSession } from "../lib/auth";
import { Sheet } from "../ui/Sheet";
import { notify } from "../ui/Toaster";
import { Button, TextInput } from "../ui/primitives";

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

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="size-4" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

export function SignInSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { providers } = useSession();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function social(provider: "github" | "google") {
    await authClient.signIn.social({ provider, callbackURL: window.location.pathname });
  }

  async function submit(form: FormData) {
    setPending(true);
    setError(null);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "") || email.split("@")[0];
    const res =
      mode === "up"
        ? await authClient.signUp.email({ email, password, name })
        : await authClient.signIn.email({ email, password });
    setPending(false);
    if (res.error) {
      setError(res.error.message ?? "That didn't work. Try again.");
      return;
    }
    invalidate("/");
    onOpenChange(false);
    notify(mode === "up" ? "Welcome to Stacks" : "Signed in");
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={mode === "up" ? "Create your account" : "Sign in to Stacks"}>
      <div className="mt-5 flex flex-col gap-2.5">
        {providers?.github && (
          <Button size="md" className="h-11 w-full" onClick={() => social("github")}>
            <GitHubMark /> Continue with GitHub
          </Button>
        )}
        {providers?.google && (
          <Button size="md" className="h-11 w-full" onClick={() => social("google")}>
            <GoogleMark /> Continue with Google
          </Button>
        )}
        {(providers?.github || providers?.google) && (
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
      notify(res.existed ? "Already in Stacks" : "Publication added", res.existed ? undefined : `${res.added} posts imported`);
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
        <TextInput name="url" required placeholder="https://example.substack.com" aria-label="Substack URL" autoFocus />
        <select
          name="category"
          aria-label="Category"
          defaultValue="Culture"
          className="h-10 rounded-[var(--radius-sm)] border border-line-strong bg-bg px-3 text-[14px] max-md:h-12 max-md:rounded-[18px]"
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
