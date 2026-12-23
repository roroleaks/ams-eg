/**
 * The "Recent Literature" and "Useful Links" parts of a report. Built from the papers
 * themselves, not by the AI, so they are never forgotten and never contain invented links.
 */

/** recent/older = studies the product's ingredients; condition = only the complaint. */
export type LiteratureScope = "recent" | "older" | "condition";
export type LiteratureStatus = "ok" | "off" | "failed";

export interface ReferencePaper {
  title: string;
  authors: string;
  journal: string;
  year: string;
  doi: string | null;
  pmid: string | null;
  pmcid?: string | null;
  scope?: LiteratureScope;
}

const plain = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .replace(/([\\`*_[\]<>|])/g, "\\$1")
    .trim();
const sentence = (s: string) => (s ? `${plain(s).replace(/\.+$/, "")}.` : "");
const url = (s: string) => encodeURI(s).replace(/\(/g, "%28").replace(/\)/g, "%29");

function shortAuthors(authors: string): string {
  const list = authors.split(/,\s*/).filter(Boolean);
  return list.length > 6 ? `${list.slice(0, 6).join(", ")}, et al` : list.join(", ");
}

function links(p: ReferencePaper): string {
  return [
    p.pmid && `[PubMed](https://pubmed.ncbi.nlm.nih.gov/${url(p.pmid)}/)`,
    p.pmcid && `[PMC](https://pmc.ncbi.nlm.nih.gov/articles/${url(p.pmcid)}/)`,
    p.doi && `[Publisher](${url(`https://doi.org/${p.doi}`)})`,
  ]
    .filter(Boolean)
    .join(" · ");
}

const GROUPS: { scope: LiteratureScope; heading: string }[] = [
  { scope: "recent", heading: "Studies of the products' ingredients, last 5 years" },
  { scope: "older", heading: "Older studies of the products' ingredients" },
  {
    scope: "condition",
    heading: "About the condition (background only, not evidence for the recommended products)",
  },
];

/** `searchTerm` is the complaint in standard wording, used for the database links. */
export function literatureSections(
  papers: ReferencePaper[],
  searchTerm: string,
  status: LiteratureStatus = "ok",
): string {
  const groups = GROUPS.map((g) => ({
    ...g,
    papers: papers.filter((p) => (p.scope ?? "recent") === g.scope),
  })).filter((g) => g.papers.length);

  let n = 0;
  const references = groups
    .map(
      (g) =>
        `**${g.heading}**\n\n` +
        g.papers
          .map((p) =>
            [
              `${++n}.`,
              sentence(shortAuthors(p.authors)),
              sentence(p.title),
              sentence(p.journal),
              sentence(p.year),
            ]
              .filter(Boolean)
              .join(" "),
          )
          .join("\n"),
    )
    .join("\n\n");
  const nothing = {
    ok: "*No trial, systematic review or guideline on this complaint was found.*",
    off: "*Recent literature was switched off for this search.*",
    failed:
      "*The literature databases could not be reached. Generate the report again in a few minutes.*",
  }[status];

  const term = encodeURIComponent(searchTerm).replace(/[()']/g, escape);
  const items = groups
    .flatMap((g) => g.papers)
    .filter((p) => links(p))
    .map((p) => `- ${plain(p.title).replace(/\.+$/, "")}: ${links(p)}`);
  items.push(
    `- Search this complaint yourself: [PubMed](https://pubmed.ncbi.nlm.nih.gov/?term=${term}) · [Europe PMC](https://europepmc.org/search?query=${term})`,
  );
  return `### Recent Literature\n\n${references || nothing}\n\n## Useful Links\n\n${items.join("\n")}`;
}

/** Replaces whatever the AI wrote after the indexed documents with the real sections. */
export function withLiterature(markdown: string, sections: string): string {
  const cut = markdown.search(/^#{2,4}\s*\**\s*(?:Recent Literature|Useful Links)\b/im);
  let body = (cut < 0 ? markdown : markdown.slice(0, cut))
    .trim()
    .replace(/\n-{3,}$/, "")
    .trim();
  if (!/^##\s*\**\s*References\b/im.test(body)) body += "\n\n## References";
  return `${body}\n\n${sections}\n`;
}
