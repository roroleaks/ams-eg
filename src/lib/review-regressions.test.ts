// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import { COMPLAINT_INDEX } from "@/data/complaints";
import { normalizeComplaint, scrubReference } from "./activity-privacy";
import { dailySeries, endOfRange } from "./activity.server";
import type { EventRow } from "./activity-metrics";
import { safeNext } from "./auth-utils";
import { csvCell } from "./csv";

vi.mock("@/lib/session.functions", () => ({
  startUserSession: vi.fn(),
  recordSessionHeartbeat: vi.fn(),
  endUserSession: vi.fn(),
}));

const DIMS = 512;
const file = (path: string) => {
  const b = fs.readFileSync(`public${path}`);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const serve = async (path: string) => ({ ok: true, arrayBuffer: async () => file(path) });

describe("complaint matching", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn(serve));
  });
  afterEach(() => vi.unstubAllGlobals());

  const vectorFor = (label: string, all: Float32Array) => {
    const i = COMPLAINT_INDEX.findIndex((c) => c.label === label);
    return all.slice(i * DIMS, (i + 1) * DIMS);
  };

  it("never reuses results computed with another query's vector", async () => {
    const m = await import("./complaint-match");
    const all = await m.loadComplaintEmbeddings();
    const names = (v: Float32Array) => m.matchProducts("pcos", v).map((x) => x.product);
    expect(names(vectorFor("Erectile dysfunction", all))).toContain("PenaMax");
    expect(names(vectorFor("PCOS", all))).not.toContain("PenaMax");
    expect(names(vectorFor("PCOS", all))).toContain("Polysitol");
  });

  it("returns each product for every one of its own indications, keyword-only", async () => {
    const { matchProducts } = await import("./complaint-match");
    const missing = COMPLAINT_INDEX.filter(
      (c) => !matchProducts(c.label, null).some((m) => m.product === c.product),
    );
    expect(missing).toEqual([]);
  });

  it("retries both embedding files after a failed download", async () => {
    const { loadComplaintEmbeddings } = await import("./complaint-match");
    const { loadEmbeddings } = await import("./search");
    for (const load of [loadComplaintEmbeddings, loadEmbeddings]) {
      vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
      await expect(load()).rejects.toThrow("offline");
      expect((await load()).length).toBeGreaterThan(0);
    }
  });
});

describe("stored references", () => {
  it("keeps paper and record identifiers intact", () => {
    for (const id of [
      "10.1016/j.fertnstert.2021.01.005",
      "34567890",
      "PMC8765432",
      "3f2b1c4d-1234-4567-8901-123456789012",
    ])
      expect(scrubReference(id)).toBe(id);
  });

  it("still scrubs personal data", () => {
    expect(scrubReference("jane@clinic.com")).toBeNull();
    expect(scrubReference("+20 100 123 4567")).toBeNull();
    expect(scrubReference("10.1234/jane@clinic.com")).not.toContain("jane@clinic.com");
    expect(normalizeComplaint("Mrs Hassan 38 years old PCOS 01001234567")).toBe("pcos");
  });
});

describe("safeNext", () => {
  it("rejects control characters that browsers strip while parsing", () => {
    for (const next of ["/\t/evil.com", "/\n/evil.com", "/\r\\evil.com"])
      expect(safeNext(next)).toBe("/");
  });
});

describe("csvCell", () => {
  it("neutralises spreadsheet formulas and quotes separators", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("a,b\r\nc")).toBe('"a,b\r\nc"');
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
  });
});

describe("admin analytics", () => {
  it("includes the whole of the selected end date", () => {
    expect(endOfRange("2026-12-23")).toBe("2026-12-24T00:00:00.000Z");
  });

  it("counts a search once in the trend, whatever else was logged with it", () => {
    const at = new Date().toISOString();
    const row = (category: string, event_type: string) =>
      ({ category, event_type, created_at: at }) as EventRow;
    const [today] = dailySeries(
      [
        row("search", "complaint_shortcut_selected"),
        row("search", "search_performed"),
        row("search", "search_no_result"),
        row("product", "product_favorited"),
        row("report", "report_generated"),
        row("report", "report_exported"),
      ],
      1,
    );
    expect(today).toMatchObject({ searches: 1, views: 0, reports: 1 });
  });
});

describe("device detection", () => {
  it("identifies iPhone, Opera and Edge correctly", async () => {
    const { detectBrowser, detectOS } = await import("./session");
    const iphone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
    expect(detectOS(iphone)).toBe("iOS");
    expect(detectBrowser(iphone)).toBe("Safari");
    const chromium = "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36";
    expect(detectBrowser(`${chromium} OPR/120.0`)).toBe("Opera");
    expect(detectBrowser(`${chromium} Edg/140.0`)).toBe("Edge");
    expect(detectBrowser(chromium)).toBe("Chrome");
  });
});
