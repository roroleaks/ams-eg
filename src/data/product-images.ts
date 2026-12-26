// AMS product photos from americamedic.com, cropped to the bottle (about 1040px tall, transparent background).
import wfsPlus from "@/assets/products/wfs-plus.webp";
import ovaMax from "@/assets/products/ova-max.webp";
import polysitol from "@/assets/products/polysitol.webp";
import preconceptionPlus from "@/assets/products/preconception-plus.webp";
import metrioMed from "@/assets/products/metriomed.webp";
import fibroMed from "@/assets/products/fibromed.webp";
import breastWell from "@/assets/products/breast-well.webp";
import uticyst from "@/assets/products/uticyst.webp";
import mfsPlus from "@/assets/products/mfs-plus.webp";
import motilityMax from "@/assets/products/motility-max.webp";
import penaMax from "@/assets/products/penamax.webp";
import qWell from "@/assets/products/q-well.webp";

export const PRODUCT_IMAGES: Record<string, string> = {
  "WFS Plus": wfsPlus,
  "Ova-Max": ovaMax,
  "Polysitol": polysitol,
  "Preconception Plus": preconceptionPlus,
  "MetrioMed": metrioMed,
  "FibroMed": fibroMed,
  "Breast-Well": breastWell,
  "Uticyst": uticyst,
  "MFS Plus": mfsPlus,
  "Motility Max": motilityMax,
  "PenaMax": penaMax,
  "Q-Well 200mg": qWell,
};

export function getProductImage(product: string | null | undefined): string | null {
  if (!product) return null;
  return PRODUCT_IMAGES[product] ?? null;
}
