import { readFileSync, readdirSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ result: { data: null as unknown, error: null as unknown } }));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => client(),
}));

function client() {
  const q = { select: () => q, eq: () => q, maybeSingle: async () => h.result };
  return { from: () => q };
}

import { ACCOUNT_BLOCKED_MESSAGE, assertActiveAccount } from "./account-status";
import { activeOnly } from "./mcp/active-only";

const check = () => assertActiveAccount(client() as never, "u1");
const ctx = (token?: string) =>
  ({ getToken: () => token, getUserId: () => token && "u1" }) as never;

beforeEach(() => {
  h.result = { data: { status: "active" }, error: null };
});

describe("suspended accounts", () => {
  it("lets active accounts and brand-new users through", async () => {
    await expect(check()).resolves.toBeUndefined();
    h.result = { data: null, error: null };
    await expect(check()).resolves.toBeUndefined();
  });

  it.each(["suspended", "deleted"])("refuses a %s account", async (status) => {
    h.result = { data: { status }, error: null };
    await expect(check()).rejects.toThrow(ACCOUNT_BLOCKED_MESSAGE);
  });

  it("refuses when the status cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.result = { data: null, error: { message: "timeout" } };
    await expect(check()).rejects.toThrow(/could not confirm/);
  });

  it("protects every server function", () => {
    const files = readdirSync("src/lib").filter((f) => f.endsWith(".functions.ts"));
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const src = readFileSync(`src/lib/${f}`, "utf8");
      const functions = src.split("= createServerFn(").length - 1;
      const guarded = src.split(".middleware([requireActiveUser])").length - 1;
      expect({ f, guarded }).toEqual({ f, guarded: functions });
    }
  });

  it("protects every MCP tool", () => {
    for (const f of readdirSync("src/lib/mcp/tools")) {
      expect(readFileSync(`src/lib/mcp/tools/${f}`, "utf8")).toContain("handler: activeOnly(");
    }
  });

  it("stops MCP tools for suspended or anonymous callers only", async () => {
    const tool = vi.fn(() => ({ content: [] }));
    await activeOnly(tool)({}, ctx("t"));
    expect(tool).toHaveBeenCalledTimes(1);
    expect(await activeOnly(tool)({}, ctx())).toMatchObject({ isError: true });
    h.result = { data: { status: "suspended" }, error: null };
    expect(await activeOnly(tool)({}, ctx("t"))).toMatchObject({
      isError: true,
      content: [{ text: ACCOUNT_BLOCKED_MESSAGE }],
    });
    expect(tool).toHaveBeenCalledTimes(1);
  });
});
