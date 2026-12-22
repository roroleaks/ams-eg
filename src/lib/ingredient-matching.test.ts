import { describe, expect, it } from "vitest";
import { isStudied, matchPaperToProduct as match, searchTerms } from "@/lib/literature-relevance";
import { PRODUCT_DB } from "@/data/complaints";
import { INGREDIENT_DEFS, PRODUCT_INGREDIENTS, searchIngredients } from "@/data/product-ingredients";

const paper = (title: string, abstract = "") => ({ title, abstract });
const about = (...phrases: string[]) => ({ phrases, core: [] as string[] });
const PCOS = about("polycystic ovary syndrome", "PCOS");
const FIBROID = about("uterine fibroid", "uterine fibroids");

describe("label data", () => {
  it("covers every product in the app and defines every ingredient", () => {
    expect(Object.keys(PRODUCT_INGREDIENTS).sort()).toEqual(PRODUCT_DB.map((p) => p.name).sort());
    expect(Object.keys(PRODUCT_INGREDIENTS)).toHaveLength(12);
    for (const list of Object.values(PRODUCT_INGREDIENTS)) for (const i of list) expect(INGREDIENT_DEFS[i.name]).toBeDefined();
  });
  it("no longer lists ingredients that are not on the label", () => {
    const has = (p: string, n: string) => (PRODUCT_INGREDIENTS[p] ?? []).some((i) => i.name.startsWith(n));
    expect(has("FibroMed", "Vitamin D")).toBe(false);
    expect(has("MetrioMed", "N-acetylcysteine")).toBe(false);
    expect(has("PenaMax", "Zinc")).toBe(false);
    expect(has("WFS Plus", "Myo-inositol")).toBe(false);
    expect(has("MetrioMed", "Fenugreek")).toBe(true);
  });
  it("shares the search terms fairly between products", () => {
    const names = searchIngredients(["Preconception Plus", "Breast-Well", "PenaMax", "Uticyst"], 12);
    expect(names).toContain("D-mannose");
    expect(names).toContain("L-arginine");
    expect(searchTerms(["Coenzyme Q10"])).toContain("ubiquinol");
  });
});

describe("literature query", () => {
  it("keeps every ingredient when the query is shortened", () => {
    const names = searchIngredients(["WFS Plus", "Polysitol", "Ova-Max", "Preconception Plus"]);
    const terms = searchTerms(names);
    expect(terms.length).toBeLessThanOrEqual(48);
    for (const n of names) expect(terms.some((x) => INGREDIENT_DEFS[n]!.terms.includes(x))).toBe(true);
  });
});

describe("paper to product matching", () => {
  it("rejects vitamin D for FibroMed", () =>
    expect(match(paper("The effect of vitamin D on recurrence of uterine fibroids"), "FibroMed", FIBROID).level).toBe("none"));
  it("links myo-inositol to Polysitol but not to WFS Plus", () => {
    const p = paper("Myo-inositol supplementation in polycystic ovary syndrome");
    expect(match(p, "Polysitol", PCOS).level).toBe("direct");
    expect(match(p, "WFS Plus", PCOS).level).toBe("none");
  });
  it("links fenugreek to MetrioMed", () =>
    expect(match(paper("The effect of fenugreek on the severity of dysmenorrhea"), "MetrioMed", about("dysmenorrhea")).level).toBe("direct"));
  it("keeps carnitine forms apart", () => {
    expect(isStudied(paper("Acetyl-L-carnitine for male infertility"), "L-carnitine")).toBe(false);
    expect(isStudied(paper("Acetyl-L-carnitine for male infertility"), "Acetyl-L-carnitine")).toBe(true);
  });
  it("accepts other spellings", () =>
    expect(isStudied(paper("Ubiquinol in men", ""), "Coenzyme Q10")).toBe(true));
  it("ignores papers that only measure a level", () =>
    expect(isStudied(paper("Serum selenium levels in PCOS", "Serum selenium concentrations were lower in women with PCOS."), "Selenium")).toBe(false));
  it("needs the full name before trusting a short form", () => {
    expect(isStudied(paper("NAC in PCOS", "NAC was administered."), "N-acetylcysteine")).toBe(false);
    expect(isStudied(paper("NAC in PCOS", "N-acetylcysteine (NAC) was administered."), "N-acetylcysteine")).toBe(true);
  });
  it("treats a minor vitamin alone as supporting only", () =>
    expect(match(paper("Folic acid in polycystic ovary syndrome"), "Polysitol", PCOS).level).toBe("supporting"));
  it("marks a paper partial when the complaint is not in the title", () =>
    expect(match(paper("Efficacy and safety of probiotics in liver transplantation"), "Uticyst", about("urinary tract infection")).level).toBe("partial"));
});
