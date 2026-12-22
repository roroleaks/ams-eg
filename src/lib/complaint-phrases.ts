/** Browser-safe complaint wording shared by the literature search and the product cards. */
import { PRODUCT_DB } from "@/data/complaints";

// Clinical synonyms for the searched complaint: if the query matches a known
// complaint label or alias, search PubMed with every known phrasing of that
// complaint (e.g. "isolated asthenospermia" also tries "asthenozoospermia").
export function complaintPhrases(query: string): string[] {
  const clean = query.replace(/["()]/g, "").trim();
  const n = clean.toLowerCase();
  const out = new Set<string>([clean]);
  for (const p of PRODUCT_DB)
    for (const c of p.complaints) {
      const texts = [c.label, ...(c.aliases ?? [])];
      if (texts.some((t) => t.toLowerCase() === n))
        for (const t of texts) out.add(t);
    }
  return [...out].filter((t) => t.length > 2).slice(0, 8);
}

const STOP = new Set(["the","and","or","of","in","for","with","to","a","an","on","due","patient","women","men"]);
// Qualifier words that must not be required in the keyword fallback: a paper
// about "uterine fibroid" is relevant to "small uterine fibroid" even if it
// never says "small".
const QUALIFIER = new Set(["small","medium","severe","low","high","first","second","isolated","suspected","diagnosed","confirmed","possible","poor","progressive","recurrent","young","advanced","stage","grade","below","related","pre","post","operative","support","index","rate","level","concentration","changes","cyclic","cyclical","benign","triple","defect","idiopathic","unexplained"]);
export function coreTokens(toks: string[]): string[] {
  const core = toks.filter((t) => !QUALIFIER.has(t) && !/^\d+$/.test(t));
  return core.length ? core : toks;
}
export function complaintTokens(q: string): string[] {
  return q.toLowerCase().replace(/[^a-z0-9\- ]+/g, " ").split(/\s+/).filter((t) => t.length > 2 && !STOP.has(t));
}
