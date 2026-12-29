import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { getFriendlyErrorMessage, type TranslateFn } from "./errorUtils";

const fakeT: TranslateFn = (key, options) => {
  const value = typeof options?.defaultValue === "string" ? options.defaultValue : key;
  return value.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options?.[name] ?? ""));
};

describe("getFriendlyErrorMessage", () => {
  it("explains unknown screen permissions instead of the generic invalid-operation message", () => {
    const err = new ApiError(
      "Unknown screen permission '/app/revenue'",
      400,
      undefined,
      "ERR_INVALID_OPERATION",
    );

    const message = getFriendlyErrorMessage(err, fakeT);

    expect(message).toContain("/app/revenue");
    expect(message).not.toBe("الإجراء غير مسموح به في الحالة الحالية.");
  });

  it("keeps known invalid-operation mappings", () => {
    const err = new ApiError(
      "Password is required",
      400,
      undefined,
      "ERR_INVALID_OPERATION",
    );

    expect(getFriendlyErrorMessage(err, fakeT)).toBe("كلمة المرور مطلوبة.");
  });

  it("falls back to the generic message for other invalid operations", () => {
    const err = new ApiError(
      "Something unexpected",
      400,
      undefined,
      "ERR_INVALID_OPERATION",
    );

    expect(getFriendlyErrorMessage(err, fakeT)).toBe("الإجراء غير مسموح به في الحالة الحالية.");
  });
});
