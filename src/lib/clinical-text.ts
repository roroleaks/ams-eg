/**
 * Reduces what a doctor typed to recognised clinical words, so that names and other
 * patient details are neither stored nor sent to literature sites.
 *
 * This is an allowlist: a word is kept only when it appears in the AMS indication
 * database, in the indexed monographs, or in the clinical vocabulary below. Unlike a
 * pattern scrub, it also removes names written without a title.
 */
import chunksData from "@/data/chunks.json";
import { PRODUCT_DB } from "@/data/complaints";
import { scrubIdentifier } from "@/lib/activity-privacy";

const EXTRA = `
abdominal ablation abortion abscess acid acne acupuncture adenomyosis adherence adhesions adnexal
adolescent adolescents agonist allergy alopecia amenorrhea amenorrhoea anaemia andrology androgen
androgens anejaculation anovulation anovulatory antagonist antibiotic antibiotics anticoagulant
antiphospholipid anxiety appetite aspirin asthma atrophic atrophy autoimmune azoospermia azoospermic
backache biopsy bladder bloating blockage breastfeeding burning cabergoline candida candidiasis
catheter cervicitis cervix cesarean cessation chlamydia chocolate cholesterol clomid clomiphene
clots coitus conceive constipation contraception contraceptive contraceptives contractions cramps cream
curettage cyst cystitis cysts dehydration depression dermatitis diabetes diabetic diarrhea dizziness
dribbling dyslipidemia dyspareunia dysuria eclampsia ectopic eczema edema ejaculate ejaculation
ejaculatory embryo embryos endometrioma endometriomas endometrium epididymitis erection estradiol
estrogen excess failed failure fatigue fever fibroadenoma fibroids flashes flushes frequency galactorrhea
gestation gestational gonadotropin gynecology gynecomastia hair haemoglobin headache hemoglobin hepatitis
herpes hirsutism hormone hormones hot hyperandrogenism hyperemesis hyperplasia hyperprolactinemia
hypertension hyperthyroidism hypogonadism hypotension hypothalamic hypothyroidism hysterectomy
hysteroscopy icsi implantation impotence incontinence infertile infertility injection insemination
insomnia intercourse intrauterine irritability itching iud iui ivf jaundice joint kidney labour lactating
lactation laparoscopy letrozole leucorrhea leukorrhea levothyroxine libido lump lupus malabsorption
malnutrition mastitis mellitus menarche menopausal menopause menorrhagia menses menstruation metformin
metrorrhagia migraine miscarriages mood morning myoma myomectomy nausea neuropathy nipple nocturia obese
obesity obstructed obstruction oligomenorrhea oligospermia oocyte oocytes orchitis orgasm osteopenia
osteoporosis ovary ovaries ovulate overweight painful palpitations palpitation pap pelvic perimenopausal
perimenopause period periods placenta placental polyp polyps postcoital postmenopausal postnatal
postpartum preeclampsia pregnancies premenopausal premenstrual priapism progesterone prolactin
prolactinoma prolapse prostate prostatitis psoriasis puberty pyelonephritis rash recurrence reflux renal
retrieval rubella rupture scanty scrotal semen septate sexual sickness sickle sleep smoker smoking
spasm spotting sterility steroid stillbirth stress sugar surgery sweating sweats swelling syphilis
tamoxifen tenderness testicular testis testosterone thalassemia thin thrombophilia thrombosis thyroid
thyroiditis tired tiredness torsion toxoplasmosis trimester trying tubal tubes twins ulcer ultrasound
underweight unprotected urgency urinary urination urine urticaria uterus vaginal vaginismus vaginitis
vaginosis varicocele vasectomy vomiting vulvar vulvodynia weakness wound
amh fsh lh tsh hcg pcos pcod pmdd pms uti utis hpv hiv oat afc bmi bph ed dfi dna hrt hsg ohss pid pof
poi por rif rpl stis std stds tesa tese iugr gdm
i we no not non without need wants want treatment therapy management case patient female male woman man
girl boy wife husband couple baby child infant mother married single year years month months week weeks
day days old since after before during first second third left right both and or of with for in on to
the a an is has have had due from old new very more less
`;

/** Word endings used only by clinical terms, so uncommon diagnoses are kept too. */
const CLINICAL_ENDING =
  /(?:itis|osis|emia|aemia|uria|algia|rrh(?:o?ea|agia)|pathy|ectomy|oscopy|spermia|plasia|megaly|trophy|ectasia|genic|statin|mycin|cillin|azole)$/;

const FILLER = new Set(
  `i we no not non a an and or of with for in on to the is has have had due from old new very more less
  need wants want case patient female male woman man girl boy wife husband couple baby child mother married
  single year years month months week weeks day days since after before during first second third left
  right both`.split(/\s+/),
);

let vocabulary: Set<string> | null = null;

function getVocabulary(): Set<string> {
  if (vocabulary) return vocabulary;
  const v = new Set(EXTRA.split(/\s+/).filter(Boolean));
  const add = (text: string) => {
    for (const w of text.toLowerCase().match(/\p{L}+/gu) ?? []) v.add(w);
  };
  for (const p of PRODUCT_DB) {
    add(p.name);
    for (const c of p.complaints) add([c.label, ...(c.aliases ?? [])].join(" "));
  }
  for (const c of chunksData as { text: string }[]) {
    // Names are always capitalised in the monographs, so only words that also occur
    // in lower case are taken from them.
    for (const w of c.text.match(/\p{L}+/gu) ?? [])
      if (w === w.toLowerCase() && w.length > 1) v.add(w);
  }
  vocabulary = v;
  return v;
}

/** True when `a` becomes `b` by one insertion, deletion, substitution or swap. */
function oneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.slice(i + 1) === b.slice(i + 1)) return true;
  if (a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

/** The word itself when clinical, its correction when misspelt, otherwise nothing. */
function clinicalWord(word: string): string {
  const w = word.toLowerCase();
  const v = getVocabulary();
  if (v.has(w)) return word;
  if (w.length === 1) return "bcdek".includes(w) ? word : ""; // vitamins
  if (w.length >= 7 && CLINICAL_ENDING.test(w)) return word;
  if (w.length >= 8)
    for (const known of v) if (known.length >= 8 && oneEdit(w, known)) return known;
  return "";
}

/** "patient Low AMH" is not a named person: detach the label from a clinical word. */
function detachLabels(text: string): string {
  return text.replace(/\b(patient|pt|ms|miss|mrs?|dr)\.?\s+(\p{L}+)/giu, (all, _label, next) =>
    getVocabulary().has(next.toLowerCase()) ? ` ${next}` : all,
  );
}

/** Removes e-mails, phone and file numbers, ages, dates and titled names only. */
export function stripIdentifiers(text: string, max = 500): string {
  return scrubIdentifier(detachLabels(text), max) ?? "";
}

/**
 * The clinical part of a search, or "" when nothing in it is recognised.
 * Known complaint labels come back unchanged.
 */
export function clinicalText(text: string, max = 200): string {
  const kept = stripIdentifiers(text)
    .replace(/\p{L}[\p{L}\p{M}]*/gu, clinicalWord)
    .replace(/(^|\s)['’&/,.;:()\-–]+(?=\s|$)/g, " ") // punctuation left behind by a removed word
    .replace(/\(\s*\)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.;:/&-]+|[\s,.;:/&-]+$/g, "")
    .slice(0, max)
    .trim();
  const words = kept.toLowerCase().match(/\p{L}+/gu) ?? [];
  return words.some((w) => !FILLER.has(w)) ? kept : "";
}

/** Stored instead of a search in which nothing clinical was recognised. */
export const UNRECOGNISED_SEARCH = "(no recognised clinical terms)";
