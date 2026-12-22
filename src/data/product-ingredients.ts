// Active ingredients per AMS product, transcribed from the SUPPLEMENT FACTS
// panels in public/pdfs/ams-catalog.pdf (pages 3-14), checked 2026-12-22.
// Do not add an ingredient that is not printed on the product's label.
//
// role "key"        = named under "Major (Key) Active Ingredients" in the catalogue, and
//                     specific enough for a paper on it to be evidence for the product.
// role "supporting" = on the label, but a paper on it alone is not product evidence.

export type IngredientRole = "key" | "supporting";

export interface Ingredient {
  /** Display name shown to clinicians. */
  name: string;
  /** Wikipedia article title used for the hyperlink. */
  wiki: string;
  role: IngredientRole;
}

interface Definition {
  wiki: string;
  /** Names used in papers. Never a broader group ("inositol", "vitamins"). */
  terms: string[];
  /** Ambiguous short forms: counted only if a full name is also in the paper. */
  abbr?: string[];
}

export const INGREDIENT_DEFS: Record<string, Definition> = {
  "Acetyl-L-carnitine": { wiki: "Acetylcarnitine", terms: ["acetyl-l-carnitine", "acetyl l carnitine", "acetylcarnitine", "acetyl carnitine", "l-acetylcarnitine", "l-acetyl-carnitine"], abbr: ["ALC", "LAC", "ALCAR"] },
  "Propionyl-L-carnitine": { wiki: "Propionyl-L-carnitine", terms: ["propionyl-l-carnitine", "propionylcarnitine", "propionyl carnitine"], abbr: ["PLC"] },
  "L-carnitine": { wiki: "Carnitine", terms: ["l-carnitine", "levocarnitine", "carnitine"], abbr: ["LC"] },
  "Myo-inositol": { wiki: "Inositol", terms: ["myo-inositol", "myoinositol"], abbr: ["MI", "MYO"] },
  "D-chiro-inositol": { wiki: "D-chiro-Inositol", terms: ["d-chiro-inositol", "d-chiroinositol", "chiro-inositol"], abbr: ["DCI"] },
  "N-acetylcysteine": { wiki: "Acetylcysteine", terms: ["n-acetylcysteine", "n-acetyl-cysteine", "n-acetyl-l-cysteine", "acetylcysteine"], abbr: ["NAC"] },
  "R-lipoic acid": { wiki: "Lipoic_acid", terms: ["alpha-lipoic acid", "α-lipoic acid", "r-lipoic acid", "lipoic acid", "thioctic acid"], abbr: ["ALA"] },
  "Alpha-lipoic acid": { wiki: "Lipoic_acid", terms: ["alpha-lipoic acid", "α-lipoic acid", "lipoic acid", "thioctic acid"], abbr: ["ALA"] },
  "DHA (omega-3)": { wiki: "Docosahexaenoic_acid", terms: ["docosahexaenoic acid", "omega-3", "ω-3", "n-3 polyunsaturated", "fish oil"], abbr: ["DHA"] },
  "EPA (omega-3)": { wiki: "Eicosapentaenoic_acid", terms: ["eicosapentaenoic acid", "omega-3", "ω-3", "n-3 polyunsaturated", "fish oil"], abbr: ["EPA"] },
  "Coenzyme Q10": { wiki: "Coenzyme_Q10", terms: ["coenzyme q10", "co-enzyme q10", "coq10", "co-q10", "coenzyme q 10", "ubiquinone", "ubidecarenone", "ubiquinol"] },
  "Melatonin": { wiki: "Melatonin", terms: ["melatonin"] },
  "L-arginine": { wiki: "Arginine", terms: ["l-arginine", "arginine"] },
  "Glutathione": { wiki: "Glutathione", terms: ["glutathione"], abbr: ["GSH"] },
  "L-methionine": { wiki: "Methionine", terms: ["l-methionine", "methionine"] },
  "Lycopene": { wiki: "Lycopene", terms: ["lycopene"] },
  "Quercetin": { wiki: "Quercetin", terms: ["quercetin"] },
  "Hesperidin": { wiki: "Hesperidin", terms: ["hesperidin"] },
  "Diindolylmethane (DIM)": { wiki: "3,3'-Diindolylmethane", terms: ["diindolylmethane", "3,3'-diindolylmethane"], abbr: ["DIM"] },
  "D-mannose": { wiki: "Mannose", terms: ["d-mannose", "mannose"] },
  "Cranberry": { wiki: "Cranberry", terms: ["cranberry", "cranberries", "vaccinium macrocarpon"] },
  "Probiotic blend (Lactobacillus, Bifidobacterium)": { wiki: "Probiotic", terms: ["probiotic", "probiotics", "lactobacillus", "lactobacilli", "bifidobacterium"] },
  "Inulin (FOS)": { wiki: "Inulin", terms: ["inulin", "fructooligosaccharides", "fructo-oligosaccharides"], abbr: ["FOS"] },
  "Relora (Magnolia officinalis + Phellodendron amurense)": { wiki: "Magnolia_officinalis", terms: ["relora", "magnolia officinalis", "phellodendron amurense"] },
  "Mucuna pruriens": { wiki: "Mucuna_pruriens", terms: ["mucuna pruriens", "m. pruriens"] },
  "Ginkgo biloba": { wiki: "Ginkgo_biloba", terms: ["ginkgo biloba", "ginkgo"] },
  "Butea superba": { wiki: "Butea_superba", terms: ["butea superba"] },
  "Soy isoflavones": { wiki: "Isoflavone", terms: ["soy isoflavones", "soy isoflavone", "soybean isoflavones", "soybean isoflavone"] },
  "Grape seed extract": { wiki: "Grape_seed_extract", terms: ["grape seed extract", "grape seed", "grapeseed"] },
  "Chasteberry (Vitex agnus-castus)": { wiki: "Vitex_agnus-castus", terms: ["vitex agnus-castus", "vitex agnus castus", "agnus-castus", "agnus castus", "chasteberry", "chaste tree", "chaste berry"], abbr: ["VAC"] },
  "Eleuthero root": { wiki: "Eleutherococcus_senticosus", terms: ["eleutherococcus senticosus", "eleuthero", "siberian ginseng"] },
  "Goldenseal root": { wiki: "Goldenseal", terms: ["goldenseal", "hydrastis canadensis", "rhizoma coptidis", "coptis chinensis"] },
  "Licorice root": { wiki: "Glycyrrhiza_glabra", terms: ["glycyrrhiza glabra", "licorice", "liquorice"] },
  "Motherwort": { wiki: "Motherwort", terms: ["motherwort", "leonurus"] },
  "Echinacea purpurea": { wiki: "Echinacea_purpurea", terms: ["echinacea"] },
  "Burdock root": { wiki: "Arctium_lappa", terms: ["burdock", "arctium lappa"] },
  "Red clover": { wiki: "Trifolium_pratense", terms: ["red clover", "trifolium pratense"] },
  "Black cohosh": { wiki: "Actaea_racemosa", terms: ["black cohosh", "cimicifuga racemosa", "actaea racemosa"] },
  "Dong quai": { wiki: "Angelica_sinensis", terms: ["dong quai", "angelica sinensis"] },
  "Wild yam": { wiki: "Dioscorea_oppositifolia", terms: ["wild yam", "dioscorea opposita", "mexican yam", "dioscorea villosa"] },
  "Oat straw": { wiki: "Avena_sativa", terms: ["oat straw", "avena sativa"] },
  "Fenugreek": { wiki: "Fenugreek", terms: ["fenugreek", "trigonella foenum"] },
  "Saw palmetto": { wiki: "Serenoa", terms: ["saw palmetto", "serenoa repens"] },
  "Cat's claw": { wiki: "Uncaria_tomentosa", terms: ["cat's claw", "uncaria tomentosa"] },
  "Dandelion": { wiki: "Taraxacum_officinale", terms: ["dandelion", "taraxacum"] },
  "Fennel": { wiki: "Fennel", terms: ["fennel", "foeniculum vulgare"] },
  "Blessed thistle": { wiki: "Cnicus", terms: ["blessed thistle", "cnicus benedictus"] },
  "Olive leaf extract": { wiki: "Olive_leaf", terms: ["olive leaf"] },
  "Red raspberry leaf": { wiki: "Rubus_idaeus", terms: ["raspberry leaf", "rubus idaeus"] },
  "Milk thistle": { wiki: "Silybum_marianum", terms: ["milk thistle", "silymarin", "silybum marianum"] },
  "Maitake mushroom": { wiki: "Grifola_frondosa", terms: ["maitake", "grifola frondosa"] },
  "Reishi mushroom": { wiki: "Ganoderma_lucidum", terms: ["reishi", "ganoderma lucidum"] },
  "Cordyceps mushroom": { wiki: "Cordyceps", terms: ["cordyceps"] },
  "Brownwort (Prunella vulgaris)": { wiki: "Prunella_vulgaris", terms: ["prunella vulgaris", "brownwort"] },
  "Watercress": { wiki: "Watercress", terms: ["watercress", "nasturtium officinale"] },
  "Pau d'arco": { wiki: "Handroanthus_impetiginosus", terms: ["pau d'arco", "tabebuia"] },
  "Folic acid": { wiki: "Folate", terms: ["folic acid", "folate", "methylfolate"] },
  "Vitamin A": { wiki: "Vitamin_A", terms: ["vitamin a", "beta-carotene", "β-carotene"] },
  "Vitamin B1": { wiki: "Thiamine", terms: ["vitamin b1", "thiamine"] },
  "Vitamin B2": { wiki: "Riboflavin", terms: ["vitamin b2", "riboflavin"] },
  "Vitamin B3": { wiki: "Nicotinamide", terms: ["vitamin b3", "niacinamide", "nicotinamide", "niacin"] },
  "Vitamin B5": { wiki: "Pantothenic_acid", terms: ["vitamin b5", "pantothenic acid"] },
  "Vitamin B6": { wiki: "Vitamin_B6", terms: ["vitamin b6", "pyridoxine"] },
  "Vitamin B12": { wiki: "Vitamin_B12", terms: ["vitamin b12", "cobalamin", "cyanocobalamin"] },
  "Biotin": { wiki: "Biotin", terms: ["biotin"] },
  "Vitamin C": { wiki: "Vitamin_C", terms: ["vitamin c", "ascorbic acid"] },
  "Vitamin D3": { wiki: "Cholecalciferol", terms: ["vitamin d", "vitamin d3", "cholecalciferol"] },
  "Vitamin E": { wiki: "Vitamin_E", terms: ["vitamin e", "tocopherol", "alpha-tocopherol"] },
  "Vitamin K1": { wiki: "Phytomenadione", terms: ["vitamin k", "vitamin k1", "phytomenadione", "phylloquinone"] },
  "Choline": { wiki: "Choline", terms: ["choline"] },
  "Calcium": { wiki: "Calcium_supplement", terms: ["calcium"] },
  "Magnesium": { wiki: "Magnesium_(medical_use)", terms: ["magnesium"] },
  "Manganese": { wiki: "Manganese", terms: ["manganese"] },
  "Copper": { wiki: "Copper", terms: ["copper"] },
  "Iron": { wiki: "Iron_supplement", terms: ["iron", "ferrous"] },
  "Iodine": { wiki: "Iodine", terms: ["iodine", "iodide"] },
  "Selenium": { wiki: "Selenium", terms: ["selenium", "selenomethionine"] },
  "Zinc": { wiki: "Zinc", terms: ["zinc"] },
  "Chromium": { wiki: "Chromium(III)_picolinate", terms: ["chromium", "chromium picolinate"] },
};

const build = (key: string[], supporting: string[] = []): Ingredient[] => [
  ...key.map((name) => ({ name, wiki: INGREDIENT_DEFS[name].wiki, role: "key" as const })),
  ...supporting.map((name) => ({ name, wiki: INGREDIENT_DEFS[name].wiki, role: "supporting" as const })),
];

export const PRODUCT_INGREDIENTS: Record<string, Ingredient[]> = {
  "Ova-Max": build(
    ["Myo-inositol", "Melatonin", "Coenzyme Q10", "Alpha-lipoic acid", "L-arginine", "Chasteberry (Vitex agnus-castus)", "Grape seed extract"],
    ["Folic acid", "Vitamin E"]),
  "WFS Plus": build(
    ["D-chiro-inositol", "N-acetylcysteine", "R-lipoic acid", "DHA (omega-3)", "Vitamin D3"],
    ["Vitamin C", "Biotin", "Choline", "Calcium", "Magnesium", "Manganese"]),
  "Preconception Plus": build(
    ["Coenzyme Q10", "DHA (omega-3)", "EPA (omega-3)", "Grape seed extract", "Folic acid", "Iron", "Iodine", "Vitamin D3", "Choline"],
    ["D-chiro-inositol", "Quercetin", "Hesperidin", "Zinc", "Selenium", "Manganese", "Vitamin A", "Vitamin B1", "Vitamin B2", "Vitamin B3", "Vitamin B5", "Vitamin B6", "Vitamin B12", "Biotin", "Vitamin C", "Vitamin E", "Vitamin K1", "Magnesium", "Calcium", "Chromium", "Copper"]),
  "FibroMed": build(
    ["Chasteberry (Vitex agnus-castus)", "Red clover", "Motherwort", "Burdock root", "Licorice root", "Goldenseal root", "Echinacea purpurea"],
    ["Eleuthero root"]),
  "MetrioMed": build(
    ["Black cohosh", "Red clover", "Chasteberry (Vitex agnus-castus)", "Cat's claw", "Fenugreek", "Dong quai", "Wild yam", "Dandelion"],
    ["Saw palmetto", "Fennel", "Blessed thistle", "Olive leaf extract", "Red raspberry leaf", "Oat straw"]),
  "Polysitol": build(
    ["Myo-inositol", "D-chiro-inositol", "Chromium", "Zinc", "Selenium", "Soy isoflavones"],
    ["Folic acid", "Vitamin B1", "Vitamin B2", "Vitamin B3", "Vitamin B5", "Vitamin B6", "Vitamin B12", "Biotin"]),
  "Breast-Well": build(
    ["Diindolylmethane (DIM)", "Vitamin E", "Vitamin B6", "Watercress", "Milk thistle", "Dandelion", "Burdock root", "Brownwort (Prunella vulgaris)", "Reishi mushroom", "Maitake mushroom", "Cordyceps mushroom"],
    ["Licorice root", "Wild yam", "Pau d'arco"]),
  "Uticyst": build(
    ["D-mannose", "Cranberry", "Probiotic blend (Lactobacillus, Bifidobacterium)", "Inulin (FOS)"]),
  "MFS Plus": build(
    ["Relora (Magnolia officinalis + Phellodendron amurense)", "Coenzyme Q10", "Glutathione", "Acetyl-L-carnitine", "Lycopene", "Vitamin C", "Vitamin E", "Zinc", "Selenium", "Folic acid", "Vitamin B12"],
    ["L-methionine", "Vitamin A", "Vitamin B2", "Vitamin B3"]),
  "Motility Max": build(
    ["Mucuna pruriens", "L-carnitine", "N-acetylcysteine", "L-arginine", "Coenzyme Q10", "Quercetin"],
    ["Vitamin A", "Vitamin C", "Vitamin B6", "Vitamin B12", "Zinc", "Selenium"]),
  "PenaMax": build(
    ["L-arginine", "Acetyl-L-carnitine", "Propionyl-L-carnitine", "Butea superba", "Ginkgo biloba"]),
  "Q-Well 200mg": build(["Coenzyme Q10"], ["Vitamin E"]),
};

/** Key ingredients of the matched products, for the literature query. */
export function searchIngredients(products: string[], max = 30): string[] {
  const lists = products.map((p) => (PRODUCT_INGREDIENTS[p] ?? []).filter((i) => i.role === "key").map((i) => i.name));
  const out = new Set<string>();
  // Take turns, so a product with a long label cannot crowd out the others.
  for (let k = 0; lists.some((l) => k < l.length); k++)
    for (const l of lists) if (l[k] && out.size < max) out.add(l[k]);
  return [...out];
}

export function wikiUrl(ingredient: Ingredient): string {
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(ingredient.wiki)}`;
}
