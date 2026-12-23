import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { PRODUCT_DB } from "@/data/complaints";
import { complaintPhrases, complaintTokens } from "@/lib/complaint-phrases";

export interface UploadedPassage {
  documentId: string;
  title: string;
  page: number | null;
  text: string;
  /** AMS products the passage (or its document title) names. */
  products: string[];
  score: number;
}

interface IndexedPassage extends Omit<UploadedPassage, "score"> {
  words: Set<string>;
  vec: Float32Array | null;
}

const DIMS = 512;
const PAGE = 500; // as returned by searchable_passages
const MAX_PASSAGES = 20000;

/** Decodes the `\x…` hex form in which the database returns stored vectors. */
export function decodeEmbedding(hex: string | null): Float32Array | null {
  if (!hex?.startsWith("\\x") || hex.length !== 2 + DIMS * 8) return null;
  const bytes = new Uint8Array(DIMS * 4);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(2 + i * 2, 4 + i * 2), 16);
  return new Float32Array(bytes.buffer);
}

const wordsOf = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []);

function productsNamedIn(text: string): string[] {
  const plain = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  return PRODUCT_DB.map((p) => p.name).filter((n) =>
    plain.includes(
      ` ${n
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()} `,
    ),
  );
}

export function toPassage(row: {
  documentId: string;
  title: string;
  page: number | null;
  text: string;
  embedding: string | null;
}): IndexedPassage {
  return {
    documentId: row.documentId,
    title: row.title,
    page: row.page,
    text: row.text,
    products: productsNamedIn(`${row.title} ${row.text}`),
    words: wordsOf(row.text),
    vec: decodeEmbedding(row.embedding),
  };
}

/**
 * Best passages for a complaint. Thresholds are absolute, so an unrelated upload
 * returns nothing instead of its least unrelated page. Unrelated monograph passages
 * score about 0.34 against a complaint (0.40 at most is typical); related ones 0.67+.
 */
export function rankPassages(
  query: string,
  vec: number[] | null,
  passages: IndexedPassage[],
  limit = 8,
): UploadedPassage[] {
  const df = new Map<string, number>();
  for (const p of passages) for (const w of p.words) df.set(w, (df.get(w) ?? 0) + 1);
  const n = passages.length;
  const weight = (t: string) => {
    const d = df.get(t) ?? 0;
    return Math.log(1 + (n - d + 0.5) / (d + 0.5));
  };
  // Every known wording of the complaint counts, e.g. "asthenozoospermia".
  const wordings = complaintPhrases(query)
    .map((p) => [...new Set(complaintTokens(p))])
    .filter((t) => t.length);

  const seen = new Set<string>();
  return passages
    .map((p) => {
      let keyword = 0;
      for (const tokens of wordings) {
        let hit = 0;
        let all = 0;
        for (const t of tokens) {
          all += weight(t);
          if (p.words.has(t)) hit += weight(t);
        }
        keyword = Math.max(keyword, hit / all);
      }
      let cosine = 0;
      if (vec && p.vec) for (let d = 0; d < DIMS; d++) cosine += vec[d] * p.vec[d];
      const semantic = Math.min(1, Math.max(0, (cosine - 0.35) / 0.45));
      const score = vec && p.vec ? (keyword + semantic) / 2 : keyword;
      return { p, score, relevant: keyword >= 0.6 || cosine >= 0.5 };
    })
    .filter((r) => r.relevant)
    .sort((a, b) => b.score - a.score)
    .filter(({ p }) => {
      const key = p.text.slice(0, 160).toLowerCase();
      return seen.has(key) ? false : (seen.add(key), true);
    })
    .slice(0, limit)
    .map(({ p, score }) => ({
      documentId: p.documentId,
      title: p.title,
      page: p.page,
      text: p.text,
      products: p.products,
      score,
    }));
}

/** Passages per document, reloaded only when that document is re-indexed or replaced. */
const cache = new Map<string, { stamp: string; passages: IndexedPassage[] }>();

export async function searchUploadedPassages(
  supabase: SupabaseClient<Database>,
  query: string,
  vec: number[] | null,
  limit?: number,
): Promise<UploadedPassage[]> {
  // Read on every search with the caller's own access, so deleted documents vanish at once.
  const { data: docs, error } = await supabase.rpc("searchable_documents");
  if (error) throw new Error(error.message);

  const current = new Set((docs ?? []).map((d) => d.id));
  for (const id of cache.keys()) if (!current.has(id)) cache.delete(id);

  const all: IndexedPassage[] = [];
  for (const doc of docs ?? []) {
    const stamp = [doc.title, doc.version, doc.indexed_at, doc.chunk_count].join("|");
    let entry = cache.get(doc.id);
    if (entry?.stamp !== stamp) {
      const passages: IndexedPassage[] = [];
      for (let from = 0; from < MAX_PASSAGES; from += PAGE) {
        const { data: rows, error: rowError } = await supabase.rpc("searchable_passages", {
          p_document_id: doc.id,
          p_from: from,
        });
        if (rowError) throw new Error(rowError.message);
        for (const r of rows ?? [])
          passages.push(
            toPassage({
              documentId: doc.id,
              title: doc.title,
              page: r.page,
              text: r.content,
              embedding: r.embedding,
            }),
          );
        if ((rows?.length ?? 0) < PAGE) break;
      }
      entry = { stamp, passages };
      // An incomplete read must not be remembered.
      if (passages.length === doc.chunk_count) cache.set(doc.id, entry);
    }
    all.push(...entry.passages);
    if (all.length >= MAX_PASSAGES) break;
  }
  return rankPassages(query, vec, all, limit);
}
