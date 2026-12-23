import { readFileSync } from "node:fs";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";

const h = vi.hoisted(() => ({
  status: "unauthenticated",
  getSession: vi.fn(),
  exchange: vi.fn(),
  track: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => ({ next: "/" }) }),
  Link: ({ children }: { children: unknown }) => children,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: h.getSession, exchangeCodeForSession: h.exchange } },
}));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ status: h.status }) }));
vi.mock("@/lib/profile.functions", () => ({ touchProfile: () => new Promise(() => {}) }));
vi.mock("@/lib/activity", () => ({ startNewSession: vi.fn(), track: h.track }));
vi.mock("@/lib/sign-out", () => ({
  CALLBACK_TIMEOUT_MS: 10000,
  PROFILE_UPSERT_TIMEOUT_MS: 5000,
  raceWithTimeout: (p: Promise<unknown>) => p,
}));

import { Route } from "./auth_.callback";

const Page = (Route as unknown as { options: { component: ComponentType } }).options.component;

beforeEach(() => {
  h.status = "unauthenticated";
  h.track.mockReset();
  h.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null });
  h.exchange.mockReset().mockResolvedValue({ data: {}, error: null });
});

async function open(url: string) {
  window.history.replaceState({}, "", url);
  await act(async () => {
    render(<Page />);
  });
}

describe("/auth/callback", () => {
  it("is not nested under /auth, which would hide it behind the sign-in form", () => {
    const tree = readFileSync("src/routeTree.gen.ts", "utf8");
    expect(tree).toContain("path: '/auth/callback'");
    expect(tree).not.toContain("AuthRouteChildren");
  });

  it("explains an expired email link, whose error is in the URL fragment", async () => {
    await open(
      "/auth/callback?next=%2F#error=access_denied&error_description=Email+link+has+expired+100%25",
    );
    expect(screen.getByText("Email link has expired 100%")).toBeTruthy();
  });

  it("does not spin forever when there is nothing to sign in with", async () => {
    vi.useFakeTimers();
    try {
      await open("/auth/callback?next=%2F");
      expect(screen.queryByText(/could not be completed/)).toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(3100);
      });
      expect(screen.getByText(/could not be completed/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not exchange a code the auth client already used", async () => {
    h.getSession.mockResolvedValue({ data: { session: {} }, error: null });
    await open("/auth/callback?code=abc");
    expect(h.getSession).toHaveBeenCalled();
    expect(h.exchange).not.toHaveBeenCalled();
  });

  it("records one sign-in", async () => {
    h.status = "authenticated";
    await open("/auth/callback?next=%2F");
    expect(h.track).toHaveBeenCalledTimes(1);
    expect(h.track).toHaveBeenCalledWith({ event_type: "user_signed_in" });
  });
});
