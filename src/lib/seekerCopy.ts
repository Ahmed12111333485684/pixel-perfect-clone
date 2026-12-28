import type { ResidentialSeeker } from "./api";

export type SeekerCopySource = Pick<
  ResidentialSeeker,
  | "district"
  | "requestCategory"
  | "requestDescription"
  | "fullName"
  | "contributorName"
  | "contributorCategory"
  | "mobile"
  | "mobile2"
  | "serialNumber"
>;

const CATEGORY_LABELS: Record<string, string> = {
  residential: "سكني",
  commercial: "تجاري",
};

function cleanText(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

function line(label: string, value: string): string {
  return value ? `${label}: ${value}` : `${label}:`;
}

export function buildSeekerCopyText(seeker: SeekerCopySource): string {
  const districts = (Array.isArray(seeker.district) ? seeker.district : [])
    .map(cleanText)
    .filter(Boolean)
    .join("، ");
  const rawCategory = cleanText(seeker.requestCategory);
  const category = CATEGORY_LABELS[rawCategory.toLowerCase()] ?? rawCategory;
  const phone = cleanText(seeker.mobile) || cleanText(seeker.mobile2);
  const contributor = [cleanText(seeker.contributorName), cleanText(seeker.contributorCategory)]
    .filter(Boolean)
    .join(" - ");

  return [
    line("الأحياء", districts),
    line("الغرض", category),
    line("التفاصيل", cleanText(seeker.requestDescription)),
    line("الاسم", cleanText(seeker.fullName)),
    line("المساهم", contributor),
    line("رقم الجوال", phone),
    line("رقم الطلب", cleanText(seeker.serialNumber)),
  ].join("\n");
}
