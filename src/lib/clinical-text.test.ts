import { describe, expect, it } from "vitest";
import { PRODUCT_DB } from "@/data/complaints";
import { clinicalText, stripIdentifiers } from "./clinical-text";

describe("clinicalText", () => {
  it("returns every official complaint and alias unchanged", () => {
    const changed = PRODUCT_DB.flatMap((p) => p.complaints)
      .flatMap((c) => [c.label, ...(c.aliases ?? [])])
      .filter((t) => clinicalText(t) !== t.trim());
    expect(changed).toEqual([]);
  });

  it.each([
    ["Fatma Hassan low AMH", "low AMH"],
    ["fatma hassan low amh", "low amh"],
    ["Mrs. Mona Adel, 34 years old, PCOS", "PCOS"],
    ["Patient Low AMH", "Low AMH"],
    ["PCOS 01012345678 mona@mail.com MRN 556677", "PCOS"],
    ["John Smith's erectile dysfunction", "erectile dysfunction"],
    ["infertilty in Ahmed", "infertility in"],
    ["hirsutism and acne", "hirsutism and acne"],
    ["ahmed mahmoud", ""],
    ["فاطمة تكيس المبايض", ""],
    ["35 year old woman", ""],
  ])("%s -> %s", (typed, kept) => {
    expect(clinicalText(typed)).toBe(kept);
  });

  it("keeps none of the common first and family names", () => {
    const names =
      "ahmed mohamed mahmoud ali omar hassan hussein ibrahim khaled youssef mostafa amr tarek karim sherif adel samir fatma mona sara aya nour heba dina salma amira yasmin rania hoda nadia layla mariam aisha zeinab raouf roshdy john james mary smith johnson brown david michael sarah emma anna peter paul george maria";
    expect(names.split(" ").filter((n) => clinicalText(`${n} pcos`) !== "pcos")).toEqual([]);
  });

  it("is stable when applied twice", () => {
    const once = clinicalText("Mona Adel recurrent UTI (3 episodes)");
    expect(clinicalText(once)).toBe(once);
  });
});

describe("stripIdentifiers", () => {
  it("removes contact details and titled names but keeps the wording", () => {
    expect(stripIdentifiers("Mrs Hassan letrozole resistant PCOS 0100 123 4567")).toBe(
      "letrozole resistant PCOS",
    );
  });
});
