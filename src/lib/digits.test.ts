import { describe, expect, it } from "vitest";
import { toAsciiDigits } from "./digits";

describe("toAsciiDigits", () => {
  it("converts Arabic-Indic digits to ASCII", () => {
    expect(toAsciiDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
  });

  it("converts Extended Arabic-Indic / Persian digits to ASCII", () => {
    expect(toAsciiDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
  });

  it("converts Arabic separators to their ASCII equivalents", () => {
    expect(toAsciiDigits("١٬٥٠٠٫٥")).toBe("1,500.5");
  });

  it("leaves ASCII digits, letters and other characters untouched", () => {
    expect(toAsciiDigits("0551620530")).toBe("0551620530");
    expect(toAsciiDigits("راكان ١٢٣ ABC")).toBe("راكان 123 ABC");
    expect(toAsciiDigits("")).toBe("");
  });
});
