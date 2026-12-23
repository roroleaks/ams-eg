import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  embed: vi.fn(),
  report: vi.fn(),
  literature: vi.fn(),
  log: vi.fn(),
  save: vi.fn(),
  attach: vi.fn(),
  toggle: vi.fn(),
  track: vi.fn(),
  roles: { isAdmin: false, isCoAdmin: false },
  match: vi.fn(),
  uploads: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ ...options, useSearch: () => ({}) }),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/embed.functions", () => ({ embedQuery: h.embed }));
vi.mock("@/lib/product-report.functions", () => ({ summarizeProductReport: h.report }));
vi.mock("@/lib/literature.functions", () => ({ searchLiterature: h.literature }));
vi.mock("@/lib/uploaded-docs.functions", () => ({ searchUploadedDocuments: h.uploads }));
vi.mock("@/lib/analytics.functions", () => ({ logSearch: h.log }));
vi.mock("@/lib/admin.functions", () => ({ isAdmin: async () => h.roles }));
vi.mock("@/lib/profile.functions", () => ({
  touchProfile: async () => ({}),
  saveSearchHistory: h.save,
  attachReportToHistory: h.attach,
  toggleFavorite: h.toggle,
  listFavorites: async () => ({ favorites: [] }),
}));
vi.mock("@/lib/activity", () => ({ track: h.track, startNewSession: vi.fn() }));
vi.mock("@/lib/session", () => ({ useSessionTracker: () => {} }));
vi.mock("@/components/auth-gate", () => ({ AuthGate: () => null, useAuthGate: () => ({}) }));
vi.mock("@/lib/auth-context", () => {
  const user = { id: "u1", email: "doc@clinic.com", metadata: {} };
  return { useAuth: () => ({ status: "authenticated", user, signInCount: 0, signOut: vi.fn() }) };
});
vi.mock("@/lib/search", () => ({ loadEmbeddings: async () => null }));
vi.mock("@/lib/complaint-match", () => ({
  loadComplaintEmbeddings: async () => null,
  matchProducts: h.match,
}));

import { Route } from "./index";
const Index = (Route as unknown as { component: React.ComponentType }).component;

const product = (name: string) => ({
  product: name,
  score: 0.9,
  matchedIndications: ["x"],
  otherIndications: [],
  allIndications: ["x"],
  passages: [],
  guidelineScore: 0,
});
const search = (q: string) =>
  fireEvent.change(screen.getByLabelText(/Search by patient complaint/), { target: { value: q } });
/** Advances in small steps so React re-renders between timers, as in a browser. */
const wait = async (ms: number) => {
  for (let t = 0; t < ms; t += 100)
    await act(async () => void (await vi.advanceTimersByTimeAsync(100)));
};
/** Each query's vector carries its own marker, so a mismatch is detectable. */
const marker: Record<string, number> = { PCOS: 1, "Male infertility": 2 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  h.roles = { isAdmin: false, isCoAdmin: false };
  h.embed.mockImplementation(async ({ data }) => ({ vec: [marker[data.query]] }));
  h.literature.mockResolvedValue({ items: [], error: null });
  h.log.mockResolvedValue({});
  h.uploads.mockResolvedValue({ passages: [] });
  h.save.mockImplementation(async ({ data }) => ({ id: `history:${data.query}` }));
  h.attach.mockResolvedValue({});
  // The semantic pass finds one more product, which used to log the search twice.
  h.match.mockImplementation((_q: string, v: Float32Array | null) =>
    v ? [product("A"), product("B")] : [product("A")],
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("search page", () => {
  it("only ever scores a query with its own vector", async () => {
    render(<Index />);
    search("PCOS");
    await wait(3000);
    search("Male infertility");
    await wait(3000);
    const scored = h.match.mock.calls.filter(([, v]) => v);
    expect(scored.map(([q]) => q)).toEqual(expect.arrayContaining(["PCOS", "Male infertility"]));
    for (const [q, v] of scored) expect(v[0]).toBe(marker[q]);
  });

  it("records one search per query, with its final result", async () => {
    // Slower than the 1.2s logging delay: keyword results used to be logged first.
    h.embed.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve({ vec: [1] }), 2000)),
    );
    render(<Index />);
    search("PCOS");
    await wait(5000);
    expect(h.log).toHaveBeenCalledTimes(1);
    expect(h.save).toHaveBeenCalledTimes(1);
    expect(h.save.mock.calls[0][0].data.result_count).toBe(2);
    expect(h.track.mock.calls.filter(([e]) => e.event_type === "search_performed")).toHaveLength(1);
  });

  it("never shows or files a report under a different complaint", async () => {
    let finish!: (v: { markdown: string }) => void;
    h.report.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    render(<Index />);
    search("PCOS");
    await wait(3000);
    fireEvent.click(screen.getByText("Clinical Evidence Report"));
    await wait(100);
    search("Male infertility");
    await wait(3000);
    await act(async () => finish({ markdown: "## Executive Summary\nPCOS-only text" }));
    expect(screen.queryByText(/PCOS-only text/)).toBeNull();
    expect(h.attach.mock.calls[0][0].data.id).toBe("history:PCOS");
  });

  it("keeps references in the printed report while they are collapsed on screen", async () => {
    h.report.mockResolvedValue({
      markdown: "## Executive Summary\nBody\n## References\nSmith 2024",
    });
    render(<Index />);
    search("PCOS");
    await wait(3000);
    fireEvent.click(screen.getByText("Clinical Evidence Report"));
    await wait(100);
    expect(screen.getByText("Smith 2024").closest(".print\\:block")).not.toBeNull();
  });

  it("reverts a favourite that could not be saved", async () => {
    h.toggle.mockRejectedValue(new Error("offline"));
    render(<Index />);
    search("PCOS");
    await wait(3000);
    fireEvent.click(screen.getByText("Save complaint"));
    await wait(100);
    expect(screen.queryByText("Save complaint")).not.toBeNull();
  });

  it("stores and sends out only the clinical part of a search", async () => {
    h.report.mockResolvedValue({ markdown: "## Executive Summary\nBody" });
    h.toggle.mockResolvedValue({ favorited: true });
    render(<Index />);
    search("Fatma Hassan 01012345678 PCOS");
    await wait(3000);
    fireEvent.click(screen.getByText("Clinical Evidence Report"));
    fireEvent.click(screen.getByText("Save complaint"));
    await wait(100);
    for (const fn of [h.log, h.save, h.literature, h.uploads, h.report, h.toggle, h.track]) {
      expect(fn).toHaveBeenCalled();
      expect(JSON.stringify(fn.mock.calls)).not.toMatch(/fatma|hassan|0101/i);
    }
    expect(h.save.mock.calls[0][0].data.query).toBe("PCOS");
    expect(h.literature.mock.calls[0][0].data.query).toBe("PCOS");
  });

  it("records an unrecognised search without its text", async () => {
    h.match.mockReturnValue([]);
    render(<Index />);
    search("Fatma Hassan");
    await wait(3000);
    expect(h.log.mock.calls[0][0].data.query).toBe("(no recognised clinical terms)");
    expect(h.save).not.toHaveBeenCalled();
    expect(h.literature).not.toHaveBeenCalled();
  });

  it("shows uploaded passages, even without a product, and never under another complaint", async () => {
    const passage = { documentId: "d", title: "New guideline", page: 4, products: ["A"], score: 1 };
    h.match.mockReturnValue([]);
    h.uploads.mockImplementation(async ({ data }) => ({
      passages: data.query === "PCOS" ? [{ ...passage, text: "PCOS passage" }] : [],
    }));
    render(<Index />);
    search("PCOS");
    await wait(1000);
    expect(screen.getByText("PCOS passage")).toBeTruthy();
    expect(screen.getByText("New guideline · p. 4 · A")).toBeTruthy();
    expect(h.uploads).toHaveBeenCalledTimes(1);
    search("Male infertility");
    await wait(100);
    expect(screen.queryByText("PCOS passage")).toBeNull();
  });

  it("gives the report uploaded passages only for the product they name", async () => {
    h.report.mockResolvedValue({ markdown: "## Executive Summary\nBody" });
    h.uploads.mockResolvedValue({
      passages: [
        { documentId: "d", title: "G", page: 1, text: "About A", products: ["A"], score: 1 },
        { documentId: "d", title: "G", page: 2, text: "General", products: [], score: 1 },
      ],
    });
    render(<Index />);
    search("PCOS");
    await wait(3000);
    fireEvent.click(screen.getByText("Clinical Evidence Report"));
    await wait(100);
    const sent = h.report.mock.calls[0][0].data.products;
    expect(sent.map((p: any) => p.passages.map((x: any) => x.text))).toEqual([["About A"], []]);
  });

  it("shows the admin link to view-only co-admins", async () => {
    h.roles = { isAdmin: false, isCoAdmin: true };
    render(<Index />);
    await wait(100);
    expect(screen.getByText("Admin")).toBeTruthy();
  });
});
