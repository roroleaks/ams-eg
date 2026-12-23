/** Browser-safe complaint wording shared by the literature search and the product cards. */
import { PRODUCT_DB } from "@/data/complaints";

/**
 * Standard medical wording for complaints that papers name differently. Used to find
 * literature and passages only; never to match or rank products.
 */
const STANDARD_TERMS: [RegExp, string[]][] = [
  [/\bfibroids?\b(?!.*breast)/, ["uterine fibroids", "uterine leiomyoma", "uterine leiomyomas"]],
  [/\bpelvic pressure\b/, ["uterine fibroids", "uterine leiomyoma"]],
  [/\bpelvic pain\b/, ["chronic pelvic pain"]],
  [/\bheavy menstrual bleeding\b|\bmenorrhagia\b/, ["heavy menstrual bleeding", "menorrhagia", "abnormal uterine bleeding"]],
  [/\bpremenstrual\b|\bpms\b/, ["premenstrual syndrome", "premenstrual symptoms"]],
  [/\banovulation\b|\bovulatory dysfunction\b/, ["anovulation", "anovulatory infertility", "ovulatory dysfunction"]],
  [/\birregular (?:menstrual|cycle|period)/, ["menstrual irregularity", "menstrual irregularities", "oligomenorrhea", "irregular menstruation"]],
  [/\bluteal phase\b/, ["luteal phase deficiency", "luteal phase defect", "luteal phase support"]],
  [/\bprolactin/, ["hyperprolactinemia", "hyperprolactinaemia"]],
  [/\begg freezing\b/, ["oocyte cryopreservation", "fertility preservation"]],
  [/\bbad obstetric history\b/, ["recurrent pregnancy loss", "recurrent miscarriage"]],
  [/\bestrogen dominance\b/, ["hyperestrogenism", "estrogen metabolism"]],
  [/\b(?:impaired|poor|low|failed) fertili[sz]ation\b|\bfertili[sz]ation failure\b/, ["fertilization failure", "fertilization rate", "fertilisation rate"]],
  [/\bovarian cysts?\b/, ["ovarian cyst", "ovarian cysts", "hemorrhagic ovarian cyst"]],
  [/\bbreast density\b/, ["mammographic density", "breast density"]],
  [/\bvaricocel/, ["varicocele", "varicocelectomy", "varicocele repair"]],
  [/\bdna fragmentation\b|\bdfi\b/, ["sperm DNA fragmentation", "DNA fragmentation index"]],
  [/\breactive oxygen species\b|\bros\b/, ["seminal oxidative stress", "sperm oxidative stress", "male oxidative stress infertility"]],
  [/\bsperm vitality\b/, ["sperm vitality", "sperm viability", "sperm quality"]],
  [/\bsexual dysfunction\b/, ["sexual dysfunction"]],
  [/\bsecondary infertility\b/, ["secondary infertility", "female infertility"]],
];

/** Complaints whose wording is used far beyond AMS's field: a paper must name one of these. */
export function complaintContext(query: string): string[] | null {
  return /\breactive oxygen species\b|\bros\b|\boxidative stress\b/i.test(query)
    ? ["sperm", "semen", "seminal", "spermatozoa", "male infertility", "infertile men"]
    : null;
}

// Clinical synonyms for the searched complaint: if the query matches a known
// complaint label or alias, search PubMed with every known phrasing of that
// complaint (e.g. "isolated asthenospermia" also tries "asthenozoospermia").
export function complaintPhrases(query: string): string[] {
  const clean = query.replace(/["()]/g, "").trim();
  const n = clean.toLowerCase();
  const out = new Set<string>([clean]);
  for (const [test, terms] of STANDARD_TERMS) if (test.test(n)) for (const t of terms) out.add(t);
  for (const p of PRODUCT_DB)
    for (const c of p.complaints) {
      const texts = [c.label, ...(c.aliases ?? [])];
      if (texts.some((t) => t.toLowerCase() === n))
        for (const t of texts) out.add(t);
    }
  return [...out].filter((t) => t.length > 2).slice(0, 10);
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
