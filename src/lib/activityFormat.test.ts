import { beforeAll, describe, expect, it } from "vitest";
import { dayKey, dayLabel } from "@/lib/activityFormat";
import { formatDate, formatDateTime12h, toWorkDateKey } from "@/lib/format";
import i18n from "@/lib/i18n";

describe("Saudi local time handling", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("maps late UTC evening to the next Riyadh calendar day", () => {
    expect(dayKey("2026-12-28T22:30:00.000Z")).toBe("2026-12-29");
    expect(toWorkDateKey("2026-12-28T20:59:59.000Z")).toBe("2026-12-28");
    expect(toWorkDateKey("2026-12-28T21:00:00.000Z")).toBe("2026-12-29");
  });

  it("formats timestamps in Riyadh time (UTC+3)", () => {
    expect(formatDateTime12h("2026-12-28T22:30:00.000Z")).toContain("1:30");
    expect(formatDate("2026-12-28T22:30:00.000Z")).toBe("12/29/2026");
    expect(formatDate("2026-12-29")).toBe("12/29/2026");
  });

  it("uses Riyadh day keys for today/yesterday labels", () => {
    const todayKey = toWorkDateKey(new Date());
    const t = ((key: string) => key) as never;
    expect(dayLabel(`${todayKey}T00:00:00.000Z`, t)).toBe("activityLog.today");
    const arbitrary = formatDate("2020-01-01T00:00:00.000Z");
    expect(dayLabel("2020-01-01T00:00:00.000Z", t)).toBe(arbitrary);
  });
});
