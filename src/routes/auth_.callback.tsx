import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { touchProfile } from "@/lib/profile.functions";
import { startNewSession, track } from "@/lib/activity";
import { safeNext } from "@/lib/auth-utils";
import { CALLBACK_TIMEOUT_MS, PROFILE_UPSERT_TIMEOUT_MS, raceWithTimeout } from "@/lib/sign-out";

/** Sign-in errors arrive in the query or, for email links, in the URL fragment. */
function readLinkError(): string | null {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const get = (k: string) => query.get(k) ?? hash.get(k);
  return get("error_description") ?? get("error");
}

/** How long a landing without a session may stay on the spinner. */
const NO_SESSION_GRACE_MS = 3000;

// The trailing underscore in "auth_" keeps this page out of the /auth layout, which
// renders no nested page. The address is still /auth/callback.
export const Route = createFileRoute("/auth_/callback")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Completing sign-in — AMS Clinical Reference" },
      { name: "description", content: "Complete your secure sign-in to AMS Clinical Reference." },
      { property: "og:title", content: "Completing sign-in — AMS Clinical Reference" },
      {
        property: "og:description",
        content: "Complete your secure sign-in to AMS Clinical Reference.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): { next?: string } =>
    typeof s.next === "string" && s.next ? { next: s.next } : {},
  component: AuthCallback,
});

function AuthCallback() {
  const { next } = Route.useSearch();
  const dest = useMemo(() => safeNext(next || "/"), [next]);
  const { status } = useAuth();
  const touchProfileFn = useServerFn(touchProfile);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const exchangedRef = useRef(false);
  const finalizedRef = useRef(false);

  // Exchange the authorization code exactly once, through the official
  // provider method. Fragment-delivered magic links are handled by the auth
  // client's own URL detection during init, so no code param means wait.
  useEffect(() => {
    if (errorMessage || exchangedRef.current) return;
    let cancelled = false;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const linkError = readLinkError();
      const code = params.get("code");

      if (linkError) {
        if (!cancelled) setErrorMessage(linkError);
        return;
      }

      if (code) {
        exchangedRef.current = true;
        const res = await raceWithTimeout(
          // The auth client may already have exchanged this single-use code itself.
          supabase.auth
            .getSession()
            .then((r) => (r.data.session ? r : supabase.auth.exchangeCodeForSession(code))),
          CALLBACK_TIMEOUT_MS,
          "TIMEOUT" as const,
        );
        if (!cancelled) {
          if (res === "TIMEOUT") {
            setErrorMessage("Sign-in could not be completed. Check your connection and try again.");
          } else if (res.error) {
            setErrorMessage(res.error.message);
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [errorMessage]);

  // Wait for the centralized auth provider to report authenticated, then
  // upsert exactly one profile row and redirect exactly once to the safe
  // destination.
  useEffect(() => {
    // A signed-in user always continues, even if a slow restore showed an error first.
    if (finalizedRef.current || status !== "authenticated") return;
    finalizedRef.current = true;
    // The redirect below reloads the app, so the sign-in is recorded here. A failed
    // link opened while already signed in is not a new sign-in.
    if (!readLinkError()) {
      startNewSession();
      track({ event_type: "user_signed_in" });
    }
    // Bounded, background profile housekeeping: never delays the redirect.
    void raceWithTimeout(touchProfileFn(), PROFILE_UPSERT_TIMEOUT_MS, null)
      .catch(() => undefined)
      .finally(() => {
        window.location.href = dest;
      });
  }, [status, dest, touchProfileFn]);

  // Guard against a silent hang on a parameter-less / stale landing: if the
  // provider has not authenticated shortly after we tried to exchange,
  // surface a clear error instead of spinning indefinitely.
  useEffect(() => {
    if (errorMessage || finalizedRef.current || status === "authenticated") return;
    // A code exchange reports its own result or timeout.
    if (new URLSearchParams(window.location.search).has("code")) return;
    const t = window.setTimeout(
      () => {
        if (finalizedRef.current) return;
        setErrorMessage(
          "This sign-in link cannot be used because it is missing the required parameters or has expired.",
        );
      },
      status === "loading" ? 15000 : NO_SESSION_GRACE_MS,
    );
    return () => window.clearTimeout(t);
  }, [errorMessage, status]);

  if (errorMessage) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
        <Card className="w-full max-w-md p-8 text-center">
          <img
            src="/ams-logo.png"
            alt="America Medic &amp; Science"
            className="mx-auto h-16 w-16 rounded-2xl object-contain bg-white p-1.5 ring-1 ring-border shadow-sm"
          />
          <h1 className="mt-4 text-lg font-semibold text-foreground">
            This sign-in link could not be completed
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{errorMessage}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            It may have expired, already been used, or be invalid. Request a new sign-in link to
            continue.
          </p>
          <div className="mt-6 space-y-3">
            <Button asChild className="w-full">
              <Link to="/auth">Go to sign in</Link>
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link to="/">Back to search</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="mt-3 text-sm text-muted-foreground">Checking your sign-in status…</p>
    </div>
  );
}
