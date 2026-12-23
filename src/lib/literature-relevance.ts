/** Deterministic, conservative clinical evidence rules shared with regression tests. */
import { INGREDIENT_DEFS, PRODUCT_INGREDIENTS } from "@/data/product-ingredients";

export interface EvidenceCandidate {
  title: string;
  abstract: string;
  pubType: string;
  year: string;
  doi?: string | null;
  pmid?: string | null;
  pmcid?: string | null;
}

const normalize = (s: string) => s.toLowerCase().replace(/[‐‑–—]/g, "-").replace(/[^a-z0-9]+/g, " ").trim();
export function mentions(text: string, phrase: string): boolean {
  const p = normalize(phrase);
  return !!p && (` ${normalize(text)} `).includes(` ${p} `);
}

const NOTICE = /\b(retract(?:ed|ion)|erratum|corrigendum|expression of concern|author'?s? reply|study protocol|protocol for)\b|^(?:correction|comment|letter|reply)\b/i;
const PRECLINICAL = /\b(mice|mouse|murine|rats?|rodents?|zebrafish|rabbits?|chickens?|roosters?|poultry|broilers?|heifers?|bovine|porcine|ovine|sheep|ewes?|lambs|goats?|piglets?|sows|cattle|dairy cows|mares|hamsters?|livestock|cell lines?|cell culture|granulosa cells|animal model|in vitro study|in vitro experiment)\b/i;
const SYSTEMATIC = /\b(systematic (?:review|literature review)|meta[ -]analys(?:is|es)|practice guideline|consensus statement)\b/i;
const TRIAL = /\b(randomi[sz]ed(?: controlled)? (?:clinical )?(?:trial|study)|randomi[sz]ed[ ,\w-]{0,50}(?:placebo|double[ -]blind|controlled)|placebo[ -]controlled|double[ -]blind)\b/i;

export function evidenceTier(i: EvidenceCandidate): number {
  if (NOTICE.test(i.title) || /\b(protocol|preprint|editorial|letter|comment|retracted publication|retraction of publication)\b/i.test(i.pubType)) return 9;
  if (PRECLINICAL.test(i.title) || PRECLINICAL.test(i.abstract)) return 9;
  // A narrative review is not an RCT just because it discusses randomized trials.
  if (/\b(narrative|scoping|umbrella) review\b/i.test(i.title)) return 9;
  if (SYSTEMATIC.test(i.title) || /^(?:.*;\s*)?(?:Guideline|Practice Guideline|Consensus Development Conference|Systematic Review|Meta-Analysis)(?:;|$)/i.test(i.pubType)) return 1;
  const methods = i.abstract.match(/\b(?:materials and methods|methods?|methodology|study design|design)\s*[:.]?\s*([\s\S]*?)(?=\b(?:results?|conclusions?)\s*[:.]|$)/i)?.[1] ?? "";
  if (/\b(non[ -]randomi[sz]ed|observational|retrospective|single[ -]arm)\b/i.test(`${i.title} ${methods}`)) return 9;
  if (PRECLINICAL.test(methods)) return 9;
  if (/\breview\b/i.test(i.pubType) || /\b(?:literature|narrative|scoping) review\b/i.test(methods)) {
    return /\bsystematic\b/i.test(methods) && /\b(search|database|studies|trials)\b/i.test(methods) ? 1 : 9;
  }
  if (/\brandomi[sz]ed controlled trial\b/i.test(i.pubType) || TRIAL.test(i.title)) return 2;
  if (/\bsystematic\b/i.test(methods) && /\b(search|database|review)\b/i.test(methods)) return 1;
  // Require the paper's own allocation/design, not background references to RCTs.
  if (TRIAL.test(methods) || /\b(?:patients|women|men|participants|subjects)\b[^.!?]{0,120}\b(?:randomly assigned|randomi[sz]ed|randomly allocated)\b/i.test(i.abstract)) return 2;
  return 9;
}

export function qualifiesEvidence(i: EvidenceCandidate, phrases: string[], core: string[], ingredients: string[], from: number, to: number): boolean {
  const year = Number(i.year);
  if (!/^\d{4}$/.test(i.year) || year < from || year > to || i.abstract.length <= 50 || !i.title.trim()) return false;
  if (!i.doi && !i.pmid && !i.pmcid) return false;
  if (NOTICE.test(i.title) || evidenceTier(i) > 2) return false;
  const topic = (text: string) => phrases.some(p => mentions(text, p)) || (core.length > 0 && core.every(t => mentions(text, t)));
  // Both must occur in the abstract: a wrongly associated publisher abstract must
  // never inherit evidence strength or relevance from its unrelated title.
  if (!topic(i.abstract) || !ingredients.some(t => mentions(i.abstract, t))) return false;
  // Biomarker/prevalence surveys are not evidence of administering the ingredient.
  if (!/\b(supplement(?:s|ation|ed)?|treat(?:ment|ed|ing)?|therap(?:y|ies|eutic)|administ(?:ered|ration)|intervention|efficacy|placebo|prophylaxis|prevention|safety|adverse)\b/i.test(i.abstract)) return false;
  const sentences = i.abstract.split(/(?<=[.!?])\s+|\n/);
  return sentences.some(s => topic(s) && ingredients.some(t => mentions(s, t))) ||
    (topic(i.title) && ingredients.some(t => mentions(i.title, t)));
}

/**
 * A trial, systematic review or guideline about the complaint itself. It says nothing
 * about a product's ingredients and must always be labelled that way.
 */
export function qualifiesConditionEvidence(i: EvidenceCandidate, phrases: string[], core: string[], from: number, to: number): boolean {
  const year = Number(i.year);
  if (!/^\d{4}$/.test(i.year) || year < from || year > to || i.abstract.length <= 50) return false;
  if (!i.doi && !i.pmid && !i.pmcid) return false;
  if (evidenceTier(i) > 2) return false;
  const topic = (text: string) => phrases.some(p => mentions(text, p)) || (core.length > 0 && core.every(t => mentions(text, t)));
  return topic(i.title) && topic(i.abstract);
}

/** False when a complaint needs a setting (e.g. male fertility) that the paper never mentions. */
export function inContext(i: { title: string; abstract: string }, context: string[] | null): boolean {
  return !context || context.some(t => mentions(`${i.title} . ${i.abstract}`, t));
}

const NUTRITIONAL = /\b(supplement\w*|vitamins?|nutrition\w*|nutraceuticals?|antioxidants?|herbal|phytotherap\w*|probiotics?|diet\w*)\b/i;
const CLINICAL = /\b(treat\w*|therap\w*|manag\w*|guidelines?|efficacy|effective\w*|intervention\w*|prevent\w*|improv\w*|randomi[sz]ed)\b/i;

/** The condition papers most useful for choosing treatment; never surveys, imaging or methods. */
export function selectConditionEvidence<T extends EvidenceCandidate>(list: T[], phrases: string[], core: string[], from: number, to: number, limit = 5): T[] {
  const rank = (i: T) => NUTRITIONAL.test(i.title) ? 0 : CLINICAL.test(i.title) ? 1 : 2;
  // Loose words ("breast" + "density") are trusted only when no known wording exists.
  const words = phrases.length > 1 ? [] : core;
  return list
    .filter(i => rank(i) < 2 && qualifiesConditionEvidence(i, phrases, words, from, to))
    .sort((a, b) => rank(a) - rank(b) || evidenceTier(a) - evidenceTier(b) || Number(b.year) - Number(a.year))
    .slice(0, limit);
}

export function dedupeEvidenceRaw(list: Record<string, unknown>[]): Record<string, unknown>[] {
  const entries: Record<string, unknown>[] = [];
  const ids = (r: Record<string, unknown>) => [
    r.doi ? `doi:${String(r.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").toLowerCase().trim()}` : "",
    r.pmid ? `pmid:${r.pmid}` : "",
    r.pmcid ? `pmc:${r.pmcid}` : "",
    r.title ? `title:${normalize(String(r.title))}` : "",
  ].filter(Boolean);
  const quality = (r: Record<string, unknown>) =>
    (r.source === "Europe PMC" || r.source === "PubMed" ? 100000 : r.source === "Semantic Scholar" ? 10000 : r.source === "OpenAlex" ? 5000 : 0) + Math.min(String(r.abstractText ?? "").length, 4000);
  for (const r of list) {
    if (!r.title) continue;
    const keys = ids(r);
    const matches = entries.filter(e => ids(e).some(k => keys.includes(k)));
    const copies = [r, ...matches].sort((a,b) => quality(b) - quality(a));
    const best = copies[0];
    if (!best) continue;
    const merged = { ...best };
    for (const copy of copies) for (const key of ["doi", "pmid", "pmcid"]) if (!merged[key] && copy[key]) merged[key] = copy[key];
    for (const match of matches) entries.splice(entries.indexOf(match), 1);
    entries.push(merged);
  }
  return entries;
}

// ---- Linking a paper to the ingredients printed on a product label --------

export interface PaperText { title: string; abstract: string }

const norm = (s: string) =>
  s.toLowerCase().replace(/α/g, "alpha").replace(/β/g, "beta").replace(/ω/g, "omega")
    .replace(/['’]/g, "").replace(/[^a-z0-9.;:!?%]+/g, " ").replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const uniq = (a: string[]) => [...new Set(a)];

/** Longer names that contain a shorter one but are a different substance. */
const DIFFERENT: Record<string, string[]> = {
  "L-carnitine": ["acetyl l carnitine", "l acetyl carnitine", "acetyl carnitine", "propionyl l carnitine", "propionyl carnitine"],
  "Glutathione": ["glutathione peroxidase", "glutathione reductase", "glutathione s transferase"],
  "L-arginine": ["arginine vasopressin", "dimethyl arginine", "dimethylarginine"],
  "Calcium": ["calcium channel", "calcium dobesilate"],
  "Iron": ["iron overload"],
  "Copper": ["copper iud", "copper t", "copper intrauterine"],
  "Biotin": ["biotin streptavidin"],
};

/**
 * Names to send to the literature databases. Every ingredient's main name comes
 * first, then every second name, so a cut-off never drops an ingredient.
 */
export function searchTerms(names: string[], max = 48): string[] {
  const lists = names.map((n) => (INGREDIENT_DEFS[n]?.terms ?? [n]).map((t) => t.replace(/["()]/g, "")).filter((t) => t.length > 2));
  const out = new Set<string>();
  for (let k = 0; lists.some((l) => k < l.length); k++)
    for (const l of lists) {
      const t = l[k];
      if (t && out.size < max) out.add(t);
    }
  return [...out];
}

function pattern(name: string, paper: string): RegExp | null {
  const def = INGREDIENT_DEFS[name];
  if (!def) return null;
  const full = uniq(def.terms.map(norm));
  const re = (list: string[]) => new RegExp(`(?<![a-z0-9])(?:${[...list].sort((a, b) => b.length - a.length).map(esc).join("|")})(?![a-z0-9])`, "g");
  if (!re(full).test(paper)) return null;
  return re([...full, ...(def.abbr ?? []).map(norm)]);
}

const mask = (name: string, text: string) =>
  (DIFFERENT[name] ?? []).reduce((t, d) => t.replace(new RegExp(`(?<![a-z0-9])${esc(d)}(?![a-z0-9])`, "g"), " other "), text);

const GIVEN = /\b(supplement\w*|co ?treatment|treat(?:ed|ment|ing)?|therap\w+|administ\w+|receiv\w+|oral(?:ly)?|intervention|efficacy|effective\w*|effects? of|versus|vs|combin\w+|plus|extracts?|prophyla\w+|dose|doses|dosage|adjuvant|prevent\w*)\b/;
const LEVEL_AFTER = /^\s*(?:levels?|concentrations?|status|deficien\w+|insufficien\w+|content)\b/;
const LEVEL_BEFORE = /\b(?:serum|plasma|circulating|seminal|follicular fluid|dietary)\s+(?:levels? of |concentrations? of )?$/;

/** Where the paper gives the ingredient to people (not where it only measures it). */
function studied(paper: PaperText, name: string): { title: boolean; body: boolean } {
  const title = mask(name, norm(paper.title));
  const body = mask(name, norm(paper.abstract));
  const re = pattern(name, `${title} . ${body}`);
  if (!re) return { title: false, body: false };
  const given = (s: string, needsCue: boolean) => {
    for (const m of s.matchAll(re)) {
      const before = s.slice(Math.max(0, m.index - 70), m.index);
      const after = s.slice(m.index + m[0].length, m.index + m[0].length + 70);
      if (LEVEL_AFTER.test(after) || LEVEL_BEFORE.test(before)) continue;
      if (!needsCue || GIVEN.test(before) || GIVEN.test(after)) return true;
    }
    return false;
  };
  return { title: given(title, false), body: body.split(/(?<=[.;!?])\s+/).some((s) => given(s, true)) };
}

export function isStudied(paper: PaperText, name: string): boolean {
  const s = studied(paper, name);
  return s.title || s.body;
}

export interface ProductMatchResult {
  /**
   * direct     = the title names both a key label ingredient and the complaint.
   * partial    = a key label ingredient was given, but only the ingredient OR the complaint
   *              is in the title (it is one of several things studied).
   * supporting = only a minor label ingredient was studied: do not show as product evidence.
   * none       = no link to this product's label.
   */
  level: "direct" | "partial" | "supporting" | "none";
  ingredients: string[];
}

export interface ComplaintWording {
  /** The complaint and its known synonyms. */
  phrases: string[];
  /** The essential words of the complaint; all must be present. */
  core: string[];
}

export function matchPaperToProduct(paper: PaperText, product: string, complaint: ComplaintWording): ProductMatchResult {
  const hits = (PRODUCT_INGREDIENTS[product] ?? [])
    .map((i) => ({ ...i, ...studied(paper, i.name) }))
    .filter((i) => i.title || i.body);
  const names = (list: typeof hits) => list.map((i) => i.name);
  const key = hits.filter((i) => i.role === "key");
  const titled = key.filter((i) => i.title);
  const aboutComplaint = complaint.phrases.some((p) => mentions(paper.title, p))
    || (complaint.core.length > 0 && complaint.core.every((t) => mentions(paper.title, t)));
  if (titled.length) return { level: aboutComplaint ? "direct" : "partial", ingredients: names(titled) };
  if (key.length && aboutComplaint) return { level: "partial", ingredients: names(key) };
  if (hits.length && !key.length) return { level: "supporting", ingredients: names(hits) };
  return { level: "none", ingredients: [] };
}

const ORDER = { direct: 0, partial: 1, supporting: 2, none: 3 } as const;

/** Papers to show on one product card, best first. An empty list is a valid result. */
export function papersForProduct<T extends PaperText & { evidenceRank: number; year: string }>(
  papers: T[], product: string, complaint: ComplaintWording, limit = 2,
): Array<{ paper: T; match: ProductMatchResult }> {
  return papers
    .map((paper) => ({ paper, match: matchPaperToProduct(paper, product, complaint) }))
    .filter((x) => x.match.level === "direct" || x.match.level === "partial")
    .sort((a, b) => ORDER[a.match.level] - ORDER[b.match.level]
      || a.paper.evidenceRank - b.paper.evidenceRank || Number(b.paper.year) - Number(a.paper.year))
    .slice(0, limit);
}
