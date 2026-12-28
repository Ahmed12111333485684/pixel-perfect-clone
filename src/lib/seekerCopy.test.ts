import { describe, expect, it } from "vitest";
import { buildSeekerCopyText } from "./seekerCopy";

describe("buildSeekerCopyText", () => {
  it("formats seeker fields in the required order", () => {
    const text = buildSeekerCopyText({
      district: ["حي شظاة", "حي الخالدية"],
      requestCategory: "سكني",
      requestDescription: "شقة قريبة من الحرم",
      fullName: "ميزر الرباعي",
      contributorName: "مكتب الأمانة",
      contributorCategory: "مكتب عقاري",
      mobile: "+966 532842495",
      mobile2: "+966 500000000",
      serialNumber: "R-5965",
    });

    expect(text).toBe(
      [
        "الأحياء: حي شظاة، حي الخالدية",
        "الغرض: سكني",
        "التفاصيل: شقة قريبة من الحرم",
        "الاسم: ميزر الرباعي",
        "المساهم: مكتب الأمانة - مكتب عقاري",
        "رقم الجوال: +966 532842495",
        "رقم الطلب: R-5965",
      ].join("\n"),
    );
  });

  it("falls back to mobile2 when mobile is empty", () => {
    const text = buildSeekerCopyText({
      district: [],
      requestCategory: "تجاري",
      requestDescription: null,
      fullName: "خالد",
      contributorName: null,
      contributorCategory: null,
      mobile: "  ",
      mobile2: "+966 500000000",
      serialNumber: "R-1",
    });

    expect(text).toContain("رقم الجوال: +966 500000000");
  });

  it("normalizes English request categories to Arabic", () => {
    const base = {
      district: null,
      requestDescription: null,
      fullName: null,
      contributorName: null,
      contributorCategory: null,
      mobile: null,
      mobile2: null,
      serialNumber: null,
    };

    expect(buildSeekerCopyText({ ...base, requestCategory: "Residential" })).toContain(
      "الغرض: سكني",
    );
    expect(buildSeekerCopyText({ ...base, requestCategory: "Commercial" })).toContain(
      "الغرض: تجاري",
    );
  });

  it("keeps empty labels when values are missing", () => {
    const text = buildSeekerCopyText({
      district: [],
      requestCategory: null,
      requestDescription: null,
      fullName: null,
      contributorName: null,
      contributorCategory: null,
      mobile: null,
      mobile2: null,
      serialNumber: null,
    });

    expect(text).toBe(
      [
        "الأحياء:",
        "الغرض:",
        "التفاصيل:",
        "الاسم:",
        "المساهم:",
        "رقم الجوال:",
        "رقم الطلب:",
      ].join("\n"),
    );
  });
});
