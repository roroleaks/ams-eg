import { BrandLogo } from "@/components/brand-logo";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { AUTH_RESTORE_TIMEOUT_MS, markSuspended, raceWithTimeout } from "@/lib/sign-out";

type SessionOutcome = Awaited<ReturnType<typeof supabase.auth.getSession>>;
type UserOutcome = Awaited<ReturnType<typeof supabase.auth.getUser>>;

function AuthLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center brand-backdrop bg-background">
      <div className="flex flex-col items-center gap-4">
        <BrandLogo className="h-28 sm:h-32" />
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
        <p className="text-sm font-medium text-muted-foreground">Checking your session…</p>
      </div>
    </div>
  );
}

/** How often an open page re-checks that the account is still active. */
const STATUS_CHECK_MS = 5 * 60_000;

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    // Bounded session check so a stalled provider can never leave a protected
    // route frozen on the loading screen — it degrades to the auth page.
    const dest =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/";
    const toAuth = (): never => {
      throw redirect({ to: "/auth", search: { next: dest !== "/auth" ? dest : "/" } });
    };

    const res = await raceWithTimeout<SessionOutcome, "TIMEOUT">(
      supabase.auth.getSession(),
      AUTH_RESTORE_TIMEOUT_MS,
      "TIMEOUT",
    );
    if (res === "TIMEOUT") toAuth();
    const sessionOutcome = res as SessionOutcome;
    if (sessionOutcome.error || !sessionOutcome.data.session) toAuth();

    const userRes = await raceWithTimeout<UserOutcome, "TIMEOUT">(
      supabase.auth.getUser(),
      AUTH_RESTORE_TIMEOUT_MS,
      "TIMEOUT",
    );
    if (userRes === "TIMEOUT") toAuth();
    const userOutcome = userRes as UserOutcome;
    if (userOutcome.error || !userOutcome.data.user) toAuth();
    return { user: userOutcome.data.user! };
  },
  component: ProtectedLayout,
});

function ProtectedLayout() {
  const { user } = Route.useRouteContext();
  const { signOut } = useAuth();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("status")
        .eq("id", user.id)
        .maybeSingle();
      if (!mounted) return;
      // A failed read must not sign the user out; the server and the database
      // enforce suspension themselves.
      if (error) {
        setReady(true);
        return;
      }
      // Only an explicit suspension/deletion blocks access; a missing benign
      // profile row is not a reason to log the user out.
      if (profile && (profile.status === "suspended" || profile.status === "deleted")) {
        markSuspended();
        void signOut();
        return;
      }
      setReady(true);
    };
    void check();
    const timer = window.setInterval(() => void check(), STATUS_CHECK_MS);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [user.id, signOut]);

  if (!ready) return <AuthLoading />;
  return <Outlet />;
}