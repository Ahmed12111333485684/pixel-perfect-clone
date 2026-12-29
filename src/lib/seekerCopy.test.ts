import { describe, expect, it } from "vitest";
import { buildSeekerCopyText } from "./seekerCopy";

const FOOTER = ["✴️ مكتب نور الاستشارة ✴️", "📞 0580604454", "خدمة عملاء"];

describe("buildSeekerCopyText", () => {
  it("formats a sale request in the client template", () => {
    const text = buildSeekerCopyText({
      district: ["السيح", "المغيسلة", "الجرف"],
      preferredLocation: "بالقرب من الحرم الشريف",
      requestCategory: "سكني",
      propertyType: "شقة",
      listingType: "Sale",
      maxBudget: "250000",
      serialNumber: "R-5965",
    });

    expect(text).toBe(
      [
        "طلب شراء عقار رقم: R-5965",
        "☀️ نوع الطلب: شراء",
        "☀️ نوع العقار المطلوب: شقة (سكني)",
        "☀️ الأحياء المطلوبة: السيح / المغيسلة / الجرف (بالقرب من الحرم الشريف)",
        "☀️ الميزانية المرصودة: 250,000 ريال",
        ...FOOTER,
      ].join("\n"),
    );
  });

  it("uses preferred location when districts are empty for a rental request", () => {
    const text = buildSeekerCopyText({
      district: [],
      preferredLocation: "قريب من المسجد النبوي",
      requestCategory: "تجاري",
      propertyType: "Office",
      listingType: "Rental",
      maxBudget: "1,500.5",
      serialNumber: "R-2",
    });

    expect(text).toBe(
      [
        "طلب إيجار عقار رقم: R-2",
        "☀️ نوع الطلب: إيجار",
        "☀️ نوع العقار المطلوب: مكتب (تجاري)",
        "☀️ الأحياء المطلوبة: قريب من المسجد النبوي",
        "☀️ الميزانية المرصودة: 1,500.5 ريال",
        ...FOOTER,
      ].join("\n"),
    );
  });

  it("normalizes legacy Arabic listing values", () => {
    const base = {
      district: [],
      preferredLocation: null,
      requestCategory: null,
      propertyType: null,
      maxBudget: null,
      serialNumber: null,
    };

    expect(buildSeekerCopyText({ ...base, listingType: "بيع" })).toContain(
      "☀️ نوع الطلب: شراء",
    );
    expect(buildSeekerCopyText({ ...base, listingType: "ايجار" })).toContain(
      "☀️ نوع الطلب: إيجار",
    );
  });

  it("keeps empty labels and the fixed footer when values are missing", () => {
    const text = buildSeekerCopyText({
      district: [],
      preferredLocation: null,
      requestCategory: null,
      propertyType: null,
      listingType: null,
      maxBudget: null,
      serialNumber: null,
    });

    expect(text).toBe(
      [
        "طلب عقار رقم:",
        "☀️ نوع الطلب:",
        "☀️ نوع العقار المطلوب:",
        "☀️ الأحياء المطلوبة:",
        "☀️ الميزانية المرصودة:",
        ...FOOTER,
      ].join("\n"),
    );
  });
});
