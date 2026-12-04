import { describe, expect, it } from "vitest";

import {
  getCropTranslationKey,
  resolveCropCategory,
  toCanonicalCropValue,
} from "./crop";

describe("crop utils", () => {
  describe("resolveCropCategory", () => {
    it.each(["Wheat", "wheat", "WHEAT", "قمح", "Blé"])(
      "should classify %s as WHEAT",
      (value) => {
        expect(resolveCropCategory(value)).toBe("WHEAT");
      }
    );

    it.each(["Dates", "dates", "Date Palm", "DATE_PALM", "date_palm", "نخيل التمر", "Palmier dattier"])(
      "should classify %s as DATE_PALM",
      (value) => {
        expect(resolveCropCategory(value)).toBe("DATE_PALM");
      }
    );

    it.each(["Tomato", "tomatoes", "Tomate", "طماطم"])(
      "should classify %s as TOMATO",
      (value) => {
        expect(resolveCropCategory(value)).toBe("TOMATO");
      }
    );

    it.each(["", "   ", "Olive", "محصول غير معروف"])(
      "should classify '%s' as UNKNOWN",
      (value) => {
        expect(resolveCropCategory(value)).toBe("UNKNOWN");
      }
    );

    it("should handle null and undefined", () => {
      expect(resolveCropCategory(null)).toBe("UNKNOWN");
      expect(resolveCropCategory(undefined)).toBe("UNKNOWN");
    });
  });

  describe("getCropTranslationKey", () => {
    it("should map stored values to PLOTS_PAGE.CROPS keys", () => {
      expect(getCropTranslationKey("Wheat")).toBe("PLOTS_PAGE.CROPS.WHEAT");
      expect(getCropTranslationKey("Dates")).toBe("PLOTS_PAGE.CROPS.DATES");
      expect(getCropTranslationKey("Tomato")).toBe("PLOTS_PAGE.CROPS.TOMATO");
    });

    it("should map other spellings to the same keys", () => {
      expect(getCropTranslationKey("DATE_PALM")).toBe("PLOTS_PAGE.CROPS.DATES");
      expect(getCropTranslationKey("قمح")).toBe("PLOTS_PAGE.CROPS.WHEAT");
    });

    it("should fall back to the unknown key", () => {
      expect(getCropTranslationKey("Olive")).toBe("PLOTS_PAGE.OPTIONS.UNKNOWN");
    });
  });

  describe("toCanonicalCropValue", () => {
    it("should return the stored value for known crops", () => {
      expect(toCanonicalCropValue("dates")).toBe("Dates");
      expect(toCanonicalCropValue("نخيل التمر")).toBe("Dates");
      expect(toCanonicalCropValue("WHEAT")).toBe("Wheat");
      expect(toCanonicalCropValue("tomate")).toBe("Tomato");
    });

    it("should keep unknown crops unchanged (trimmed)", () => {
      expect(toCanonicalCropValue("  Olive ")).toBe("Olive");
    });
  });
});