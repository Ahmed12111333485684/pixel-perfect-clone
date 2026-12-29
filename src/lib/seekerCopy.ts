import type { ResidentialSeeker } from "./api";

export type SeekerCopySource = Pick<
  ResidentialSeeker,
  | "district"
  | "preferredLocation"
  | "requestCategory"
  | "propertyType"
  | "listingType"
  | "maxBudget"
  | "serialNumber"
>;

const OFFICE_FOOTER = ["✴️ مكتب نور الاستشارة ✴️", "📞 0580604454", "خدمة عملاء"];

const LISTING_TYPE_LABELS: Record<string, string> = {
  sale: "شراء",
  buy: "شراء",
  purchase: "شراء",
  شراء: "شراء",
  بيع: "شراء",
  rental: "إيجار",
  rent: "إيجار",
  lease: "إيجار",
  إيجار: "إيجار",
  ايجار: "إيجار",
  استئجار: "إيجار",
};

const CATEGORY_LABELS: Record<string, string> = {
  Residential: "سكني",
  Commercial: "تجاري",
  سكني: "سكني",
  تجاري: "تجاري",
};

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  Apartment: "شقة",
  FurnishedApartment: "شقة مفروشة",
  Villa: "فيلا",
  Office: "مكتب",
  Land: "أرض",
  Shop: "معرض",
  Warehouse: "مستودع",
  Showroom: "معرض",
  Building: "عمارة",
  RestHouse: "استراحة",
  Other: "أخرى",
};

function cleanText(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

function line(label: string, value: string): string {
  return value ? `${label}: ${value}` : `${label}:`;
}

function formatBudget(value: string | null | undefined): string {
  const raw = cleanText(value);
  if (!raw) return "";
  const digits = raw.replace(/[٠-٩]/g, (digit) =>
    String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)),
  ).replace(/[^\d.]/g, "");
  if (!digits || Number.isNaN(Number(digits))) return raw;
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(digits))} ريال`;
}

function buildLocation(seeker: SeekerCopySource): string {
  const districts = (Array.isArray(seeker.district) ? seeker.district : [])
    .map(cleanText)
    .filter(Boolean);
  const preferred = cleanText(seeker.preferredLocation);

  if (districts.length === 0) return preferred;
  const joined = districts.join(" / ");
  return preferred ? `${joined} (${preferred})` : joined;
}

function buildPropertyType(seeker: SeekerCopySource): string {
  const rawPropertyType = cleanText(seeker.propertyType);
  const propertyType = PROPERTY_TYPE_LABELS[rawPropertyType] ?? rawPropertyType;
  const rawCategory = cleanText(seeker.requestCategory);
  const category = CATEGORY_LABELS[rawCategory] ?? rawCategory;

  if (propertyType && category) return `${propertyType} (${category})`;
  return propertyType || category;
}

export function buildSeekerCopyText(seeker: SeekerCopySource): string {
  const rawListingType = cleanText(seeker.listingType);
  const listingType =
    LISTING_TYPE_LABELS[rawListingType] ?? LISTING_TYPE_LABELS[rawListingType.toLowerCase()] ?? "";
  const serial = cleanText(seeker.serialNumber);
  const header = listingType
    ? line(`طلب ${listingType} عقار رقم`, serial)
    : line("طلب عقار رقم", serial);

  return [
    header,
    line("☀️ نوع الطلب", listingType),
    line("☀️ نوع العقار المطلوب", buildPropertyType(seeker)),
    line("☀️ الأحياء المطلوبة", buildLocation(seeker)),
    line("☀️ الميزانية المرصودة", formatBudget(seeker.maxBudget)),
    ...OFFICE_FOOTER,
  ].join("\n");
}
