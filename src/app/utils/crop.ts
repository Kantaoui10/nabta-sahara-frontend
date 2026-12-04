/**
 * Single source of truth for crop identification.
 * Accepts any spelling seen in the app or database (English, French, Arabic,
 * enum-style values) and maps it to a stable category.
 */

export type CropCategory = "WHEAT" | "DATE_PALM" | "TOMATO" | "UNKNOWN";

export type KnownCropCategory = Exclude<CropCategory, "UNKNOWN">;

/** Values stored in the database, used by the crop <select> elements and the backend estimator. */
export const CROP_STORAGE_VALUES: Record<KnownCropCategory, string> = {
  WHEAT: "Wheat",
  DATE_PALM: "Dates",
  TOMATO: "Tomato",
};

const CROP_TRANSLATION_KEYS: Record<CropCategory, string> = {
  WHEAT: "PLOTS_PAGE.CROPS.WHEAT",
  DATE_PALM: "PLOTS_PAGE.CROPS.DATES",
  TOMATO: "PLOTS_PAGE.CROPS.TOMATO",
  UNKNOWN: "PLOTS_PAGE.OPTIONS.UNKNOWN",
};

// Substrings matched against the normalized text (lowercase, no accents, no spaces/punctuation).
const CROP_ALIASES: Record<KnownCropCategory, string[]> = {
  WHEAT: ["wheat", "triticum", "قمح"],
  DATE_PALM: ["datepalm", "date", "palm", "dattier", "datte", "phoenixdactylifera", "نخيل", "تمر"],
  TOMATO: ["tomato", "tomate", "solanumlycopersicum", "طماطم", "طماطة"],
};

// Short words matched exactly, to avoid accidental substring matches.
const CROP_EXACT_ALIASES: Record<KnownCropCategory, string[]> = {
  WHEAT: ["ble"],
  DATE_PALM: [],
  TOMATO: [],
};

const CATEGORY_ORDER: KnownCropCategory[] = ["WHEAT", "DATE_PALM", "TOMATO"];

/**
 * Lowercase, strip accents and Arabic diacritics/tatweel, unify alef/yaa forms,
 * and drop spaces, underscores and punctuation.
 */
export function normalizeCropText(value?: string | null): string {
  return (value ?? "")
    .normalize("NFD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[یى]/g, "ي")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export function resolveCropCategory(crop?: string | null): CropCategory {
  const normalized = normalizeCropText(crop);

  if (!normalized) {
    return "UNKNOWN";
  }

  for (const category of CATEGORY_ORDER) {
    if (CROP_EXACT_ALIASES[category].includes(normalized)) {
      return category;
    }

    if (CROP_ALIASES[category].some((alias) => normalized.includes(alias))) {
      return category;
    }
  }

  return "UNKNOWN";
}

/** Translation key for displaying a crop name (PLOTS_PAGE.CROPS.*). */
export function getCropTranslationKey(crop?: string | null): string {
  return CROP_TRANSLATION_KEYS[resolveCropCategory(crop)];
}

/**
 * The canonical stored value ("Wheat" | "Dates" | "Tomato") for any spelling.
 * Unknown crops are returned trimmed and unchanged.
 */
export function toCanonicalCropValue(crop?: string | null): string {
  const category = resolveCropCategory(crop);

  return category === "UNKNOWN"
    ? (crop ?? "").trim()
    : CROP_STORAGE_VALUES[category];
}