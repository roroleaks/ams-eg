import { describe, expect, it, vi } from "vitest";
import {
  decodeEmbedding,
  rankPassages,
  searchUploadedPassages,
  toPassage,
} from "./uploaded-docs.server";

const unit = (i: number) => Array.from({ length: 512 }, (_, d) => (d === i ? 1 : 0));
const hex = (v: number[]) => "\\x" + Buffer.from(new Float32Array(v).buffer).toString("hex");
const row = (text: string, axis: number, title = "Guide") =>
  toPassage({ documentId: "d1", title, page: 3, text, embedding: hex(unit(axis)) });

describe("uploaded document search", () => {
  it("decodes stored vectors and rejects malformed ones", () => {
    expect(Array.from(decodeEmbedding(hex(unit(7)))!)).toEqual(unit(7));
    expect(decodeEmbedding("\\x00")).toBeNull();
    expect(decodeEmbedding(null)).toBeNull();
  });

  const passages = [
    row("Inositol improves ovulation in PCOS. MFS Plus is one option.", 0),
    row("Iron deficiency is treated with oral iron.", 1),
    row("Storage conditions and shelf life.", 2),
  ];

  it("finds passages by keyword, names their product, and ignores the rest", () => {
    const found = rankPassages("PCOS", null, passages);
    expect(found.map((p) => p.page)).toEqual([3]);
    expect(found[0].text).toContain("Inositol");
    expect(found[0].products).toEqual(["MFS Plus"]);
    expect(found[0]).not.toHaveProperty("vec");
  });

  it("finds passages by meaning when no word matches", () => {
    expect(rankPassages("anaemia", unit(1), passages).map((p) => p.text)).toEqual([
      "Iron deficiency is treated with oral iron.",
    ]);
  });

  it("returns nothing for an unrelated complaint", () => {
    expect(rankPassages("breast pain", unit(9), passages)).toEqual([]);
    expect(rankPassages("PCOS", unit(9), [])).toEqual([]);
  });

  it("reuses passages until the document changes and drops deleted documents", async () => {
    let docs = [{ id: "d1", title: "Guide", version: 1, indexed_at: "t1", chunk_count: 1 }];
    let content = "PCOS first version";
    const readChunks = vi.fn();
    const supabase = {
      rpc: async (fn: string) => {
        if (fn === "searchable_documents") return { data: docs, error: null };
        readChunks();
        return { data: [{ page: 1, content, embedding: null }], error: null };
      },
    } as any;
    const texts = async () =>
      (await searchUploadedPassages(supabase, "PCOS", null)).map((p) => p.text);
    expect(await texts()).toEqual(["PCOS first version"]);
    await texts();
    expect(readChunks).toHaveBeenCalledTimes(1);
    content = "PCOS second version";
    docs = [{ ...docs[0], version: 2, indexed_at: "t2" }];
    expect(await texts()).toEqual(["PCOS second version"]);
    docs = [];
    expect(await texts()).toEqual([]);
  });
});
