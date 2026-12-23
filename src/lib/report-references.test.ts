import { describe, expect, it } from "vitest";
import { complaintContext, complaintPhrases } from "./complaint-phrases";
import {
  evidenceTier,
  inContext,
  papersForProduct,
  qualifiesConditionEvidence,
  selectConditionEvidence,
} from "./literature-relevance";
import { literatureSections, withLiterature, type ReferencePaper } from "./report-references";

const paper = (over: Partial<ReferencePaper> = {}): ReferencePaper => ({
  title: "Inositol [and] PCOS.",
  authors: "A B, C D",
  journal: "J Test",
  year: "2024",
  doi: "10.1/x(1)",
  pmid: "123",
  pmcid: "PMC9",
  scope: "recent",
  ...over,
});

describe("report literature sections", () => {
  it("always ends with a literature list and useful links", () => {
    for (const status of ["ok", "off", "failed"] as const) {
      const md = literatureSections([], "uterine fibroids", status);
      expect(md).toMatch(/### Recent Literature\n\n\*.+\*/);
      expect(md).toContain("## Useful Links");
      expect(md).toContain("https://pubmed.ncbi.nlm.nih.gov/?term=uterine%20fibroids");
    }
    expect(literatureSections([], "x", "failed")).toContain("could not be reached");
  });

  it("numbers papers across labelled groups and links each one", () => {
    const md = literatureSections(
      [paper({ title: "About the disease", scope: "condition" }), paper()],
      "PCOS",
    );
    expect(md).toContain("1. A B, C D. Inositol \\[and\\] PCOS. J Test. 2024.");
    expect(md).toContain("2. A B, C D. About the disease. J Test. 2024.");
    expect(md.indexOf("About the condition (background only")).toBeLessThan(md.indexOf("About the disease"));
    expect(md).toContain("[Publisher](https://doi.org/10.1/x%281%29)");
    expect(md).toContain("[PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC9/)");
  });

  it("replaces anything the AI wrote there, and copes when it stopped early", () => {
    const sections = literatureSections([paper()], "PCOS");
    const full = withLiterature(
      "## Executive Summary\nText\n\n## References\n\n### Indexed Documents\nDoc.\n\n### Recent Literature\n*None.*\n\n## Useful Links\n[x](http://fake)",
      sections,
    );
    expect(full).toContain("Doc.");
    expect(full).not.toMatch(/None\.|fake/);
    expect(full.match(/## Useful Links/g)).toHaveLength(1);
    const short = withLiterature("## Executive Summary\nText", sections);
    expect(short).toMatch(/## References\n\n### Recent Literature/);
  });
});

describe("condition-only papers", () => {
  const trial = {
    title: "Ulipristal for uterine fibroids: a randomized controlled trial",
    abstract: "Methods: Women with uterine fibroids were randomized to ulipristal or placebo.",
    pubType: "Randomized Controlled Trial",
    year: "2024",
    pmid: "1",
  };
  const phrases = complaintPhrases("Medium uterine fibroid");

  it("finds papers by the standard wording of a complaint", () => {
    expect(phrases).toContain("uterine fibroids");
    expect(qualifiesConditionEvidence(trial, phrases, [], 2021, 2026)).toBe(true);
  });

  it("keeps the evidence rules: topic, study type, year and identifier", () => {
    const bad = [
      { ...trial, title: "Ulipristal for breast pain: a randomized controlled trial" },
      { ...trial, title: "Uterine fibroids in mice: a randomized trial" },
      { ...trial, year: "2015" },
      { ...trial, pmid: null },
    ];
    for (const b of bad) expect(qualifiesConditionEvidence(b, phrases, [], 2021, 2026)).toBe(false);
  });

  it("puts nutritional and treatment papers first and drops surveys and methods", () => {
    const titled = (title: string) => ({ ...trial, title });
    const picked = selectConditionEvidence(
      [
        titled("Machine learning in uterine fibroids: a systematic review"),
        titled("Management of uterine fibroids: a systematic review"),
        titled("Vitamin D supplementation for uterine fibroids: a meta-analysis"),
      ],
      phrases,
      [],
      2021,
      2026,
    );
    expect(picked.map((p) => p.title.split(" ")[0])).toEqual(["Vitamin", "Management"]);
  });

  it("rejects sheep studies and oxidative stress outside male fertility", () => {
    const sheep = {
      ...trial,
      abstract: "Methods: Hu sheep were randomized to arginine or control.",
    };
    expect(evidenceTier(sheep)).toBe(9);
    const context = complaintContext("High reactive oxygen species (ROS)");
    expect(inContext({ title: "Antioxidants in breast cancer", abstract: "" }, context)).toBe(
      false,
    );
    expect(inContext({ title: "Antioxidants and sperm", abstract: "" }, context)).toBe(true);
    expect(complaintContext("PCOS")).toBeNull();
  });

  it("never appears as evidence on a product card", () => {
    const rows = [{ ...trial, evidenceRank: evidenceTier(trial) }];
    expect(papersForProduct(rows, "FibroMed", { phrases, core: [] })).toEqual([]);
  });
});
