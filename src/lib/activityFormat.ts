import type { TFunction } from "i18next";
import type { ActivityLogDetail, ActivityLogItem } from "@/lib/api";
import { formatCurrency, formatDate, formatDateTime12h } from "@/lib/format";

const HIDDEN_FIELDS = new Set([
  "UpdatedAt",
  "CreatedAt",
  "Id",
  "RowFlag",
  "SortOrder",
  "ResolvedCoordinates",
  "Latitude",
  "Longitude",
  "SubmittedDetailsJson",
  "FieldsJson",
  "PhotoUrls",
  "InspectionNotifiedOn",
]);

const SPECIAL_FIELD_KEYS: Record<string, string> = {
  PasswordHash: "activityLog.passwordChanged",
  ShareToken: "activityLog.shareLinkChanged",
  ScreenPermissionsJson: "activityLog.screenPermissionsChanged",
};

const PROPERTY_TYPE_ALIASES: Record<string, string> = {
  apartment: "Apartment",
  "furnished apartment": "FurnishedApartment",
  furnishedapartment: "FurnishedApartment",
  villa: "Villa",
  office: "Office",
  land: "Land",
  shop: "Shop",
  warehouse: "Warehouse",
  showroom: "Showroom",
  gallery: "Showroom",
  building: "Building",
  "rest house": "RestHouse",
  resthouse: "RestHouse",
  other: "Other",
};

const COMMERCIAL_STATUS_ALIASES: Record<string, string> = {
  متاح: "Available",
  available: "Available",
  مشغول: "Occupied",
  occupied: "Occupied",
  "غير متاح": "Unavailable",
  unavailable: "Unavailable",
};

const LISTING_CATEGORY_ALIASES: Record<string, string> = {
  commercial: "Commercial",
  تجاري: "Commercial",
  residential: "Residential",
  سكني: "Residential",
};

const LISTING_TYPE_ALIASES: Record<string, string> = {
  rental: "Rental",
  ايجار: "Rental",
  إيجار: "Rental",
  sale: "Sale",
  بيع: "Sale",
};

const LEAD_STATUS_ALIASES: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  closedlost: "ClosedLost",
  closedwon: "ClosedWon",
};

const PROPERTY_STATUS_ALIASES: Record<string, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  sold: "Sold",
};

const CONTRACT_STATUS_ALIASES: Record<string, string> = {
  active: "Active",
  expired: "Expired",
  terminated: "Terminated",
  pending: "Pending",
};

const PAYMENT_STATUS_ALIASES: Record<string, string> = {
  pending: "Pending",
  paid: "Paid",
  overdue: "Overdue",
};

const REQUEST_STATUS_ALIASES: Record<string, string> = {
  new: "New",
  "in progress": "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const SEEKER_STATUS_ALIASES: Record<string, string> = {
  تم: "statusDone",
  done: "statusDone",
  "لم يتم": "statusNotDone",
  "not done": "statusNotDone",
  notdone: "statusNotDone",
};

const ADVERTISEMENT_STATUS_ALIASES: Record<string, string> = {
  "تمت الازالة": "statusRemoved",
  "تمت الإزالة": "statusRemoved",
  removed: "statusRemoved",
  "تم الطلب": "statusOrdered",
  ordered: "statusOrdered",
  "تم التركيب": "statusInstalled",
  installed: "statusInstalled",
  "في انتظار التركيب": "statusAwaitingInstallation",
  "awaiting installation": "statusAwaitingInstallation",
  awaitinginstallation: "statusAwaitingInstallation",
  "انتهي الاعلان": "statusExpired",
  "انتهى الاعلان": "statusExpired",
  expired: "statusExpired",
};

const ADVERTISEMENT_PROPERTY_TYPE_ALIASES: Record<string, string> = {
  ايجار: "propertyTypeRent",
  إيجار: "propertyTypeRent",
  rental: "propertyTypeRent",
  rent: "propertyTypeRent",
  بيع: "propertyTypeSale",
  sale: "propertyTypeSale",
};

const AD_TYPE_ALIASES: Record<string, string> = {
  لوحة: "adTypeBoard",
  board: "adTypeBoard",
  استكر: "adTypeSticker",
  sticker: "adTypeSticker",
  "لوحة(بار)": "adTypeBoardBar",
  "لوحة (بار)": "adTypeBoardBar",
  "board (bar)": "adTypeBoardBar",
};

const INSTALLATION_TYPE_ALIASES: Record<string, string> = {
  جداري: "installationTypeWall",
  wall: "installationTypeWall",
  ارضي: "installationTypeGround",
  ground: "installationTypeGround",
  "تثبيت سور": "installationTypeFence",
  fence: "installationTypeFence",
  استكر: "installationTypeSticker",
  sticker: "installationTypeSticker",
};

const DEAL_THROUGH_ALIASES: Record<string, string> = {
  المالك: "dealThroughOwner",
  owner: "dealThroughOwner",
  المكتب: "dealThroughOffice",
  office: "dealThroughOffice",
};

const KEY_HOLDER_ALIASES: Record<string, string> = {
  "مع المكتب": "keyWithOffice",
  "with office": "keyWithOffice",
  "with the office": "keyWithOffice",
  "مع المالك": "keyWithOwner",
  "with owner": "keyWithOwner",
  "with the owner": "keyWithOwner",
  "مع الحارس": "keyWithGuard",
  "with guard": "keyWithGuard",
  "with the guard": "keyWithGuard",
};

const INTENT_ALIASES: Record<string, string> = {
  buy: "Buy",
  sell: "Sell",
  rent: "Rent",
  letout: "LetOut",
};

const ROLE_ALIASES: Record<string, string> = {
  admin: "Admin",
  employee: "Employee",
  partner: "Partner",
};

const REQUEST_TYPE_ALIASES: Record<string, string> = {
  rental: "Rental",
  purchase: "Purchase",
  sale: "Sale",
  sell: "Sell",
};

const PAYMENT_TYPE_ALIASES: Record<string, string> = {
  كاش: "paymentTypes.cash",
  cash: "paymentTypes.cash",
  تمويل: "paymentTypes.finance",
  finance: "paymentTypes.finance",
};

const PAYMENT_METHOD_ALIASES: Record<string, string> = {
  كاش: "common.cash",
  cash: "common.cash",
  حوالة: "common.transfer",
  transfer: "common.transfer",
  banktransfer: "common.transfer",
  سداد: "common.repayment",
  saddad: "common.repayment",
  مدي: "common.mada",
  مدى: "common.mada",
  mada: "common.mada",
};

const REVENUE_CATEGORY_ALIASES: Record<string, string> = {
  ايجار: "categoryRent",
  إيجار: "categoryRent",
  rent: "categoryRent",
  بيع: "categorySale",
  sale: "categorySale",
  عمولة: "categoryCommission",
  commission: "categoryCommission",
  اخرى: "categoryOther",
  أخرى: "categoryOther",
  other: "categoryOther",
};

const MONEY_FIELD_PATTERN = /(amount|price|rent|budget|salary|cost|fee|commission|officenet)/i;
const DATE_FIELD_PATTERN = /(date|at|on|expiry)$/i;
const ISO_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isHiddenField(field: string): boolean {
  if (!field) return false;
  return HIDDEN_FIELDS.has(field) || field === "Id" || field.endsWith("Id");
}

export function visibleDetails(item: ActivityLogItem): ActivityLogDetail[] {
  return (item.details ?? []).filter((detail) => !isHiddenField(detail.field));
}

export function humanizeField(field: string): string {
  return field
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d)/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

export function objectTypeLabel(objectType: string, t: TFunction): string {
  return t(`activityLog.objectNames.${objectType}`, {
    defaultValue: humanizeField(objectType).toLowerCase(),
  });
}

export function objectLabel(item: ActivityLogItem): string {
  const label = item.objectLabel?.trim();
  if (label) return label;
  if (item.objectId != null) return `#${item.objectId}`;
  return "";
}

export function verbLabel(verb: string, t: TFunction): string {
  switch (verb) {
    case "Created":
      return t("activityLog.created");
    case "Updated":
      return t("activityLog.updated");
    case "Deleted":
      return t("activityLog.deleted");
    default:
      return verb;
  }
}

export function fieldLabel(field: string, t: TFunction): string {
  return t(`activityLog.fields.${field}`, { defaultValue: humanizeField(field) });
}

export function specialFieldText(field: string, value: string | null, t: TFunction): string | null {
  if (field === "UnitsUnlinked") {
    return t("activityLog.unitsUnlinked", { count: Number(value) || 0 });
  }
  const key = SPECIAL_FIELD_KEYS[field];
  return key ? t(key) : null;
}

function translateKey(t: TFunction, key: string): string | null {
  const translated = t(key, { defaultValue: "" });
  return translated && translated !== key ? translated : null;
}

function aliasLookup(map: Record<string, string>, value: string): string | null {
  const normalized = value.trim().toLowerCase();
  return map[normalized] ?? null;
}

function translateAliasMap(
  map: Record<string, string>,
  value: string,
  t: TFunction,
  prefix: string,
): string | null {
  const target = aliasLookup(map, value);
  return target ? translateKey(t, `${prefix}${target}`) : null;
}

function translatePropertyType(value: string, t: TFunction): string | null {
  const canonical = aliasLookup(PROPERTY_TYPE_ALIASES, value) ?? value.trim();
  return translateKey(t, `propertyType.${canonical}`);
}

function translateListingType(
  objectType: string | undefined,
  value: string,
  t: TFunction,
): string | null {
  const target = aliasLookup(LISTING_TYPE_ALIASES, value);
  if (!target) return null;
  if (objectType === "Property")
    return translateKey(t, target === "Sale" ? "common.forSale" : "common.forRent");
  return translateKey(t, `listingType.${target}`);
}

function translateStatus(
  objectType: string | undefined,
  value: string,
  t: TFunction,
): string | null {
  switch (objectType) {
    case "Lead":
      return translateAliasMap(LEAD_STATUS_ALIASES, value, t, "leadStatus.");
    case "Property":
      return translateAliasMap(PROPERTY_STATUS_ALIASES, value, t, "propertyStatus.");
    case "Contract":
      return translateAliasMap(CONTRACT_STATUS_ALIASES, value, t, "contractStatus.");
    case "Payment":
      return translateAliasMap(PAYMENT_STATUS_ALIASES, value, t, "paymentStatus.");
    case "RequestRecord":
      return translateAliasMap(REQUEST_STATUS_ALIASES, value, t, "requestStatus.");
    case "ResidentialSeeker":
      return translateAliasMap(SEEKER_STATUS_ALIASES, value, t, "residentialSeekers.");
    case "Advertisement":
      return translateAliasMap(ADVERTISEMENT_STATUS_ALIASES, value, t, "advertisements.");
    default:
      return null;
  }
}

function translateFieldValue(
  objectType: string | undefined,
  field: string,
  value: string,
  t: TFunction,
): string | null {
  switch (field) {
    case "Status":
      return translateStatus(objectType, value, t);
    case "PropertyStatus":
      return translateAliasMap(COMMERCIAL_STATUS_ALIASES, value, t, "commercialListingStatus.");
    case "ListingCategory":
    case "RequestCategory":
      return translateAliasMap(LISTING_CATEGORY_ALIASES, value, t, "listingCategory.");
    case "ListingType":
      return translateListingType(objectType, value, t);
    case "PropertyType":
      if (objectType === "Advertisement") {
        return translateAliasMap(ADVERTISEMENT_PROPERTY_TYPE_ALIASES, value, t, "advertisements.");
      }
      return translatePropertyType(value, t);
    case "Type":
      return translatePropertyType(value, t);
    case "DealThrough":
      return translateAliasMap(DEAL_THROUGH_ALIASES, value, t, "commercialListings.");
    case "KeyHolder":
      return translateAliasMap(KEY_HOLDER_ALIASES, value, t, "commercialListings.");
    case "AdType":
      return translateAliasMap(AD_TYPE_ALIASES, value, t, "advertisements.");
    case "InstallationType":
      return translateAliasMap(INSTALLATION_TYPE_ALIASES, value, t, "advertisements.");
    case "Intent":
      return translateAliasMap(INTENT_ALIASES, value, t, "intent.");
    case "Role":
      return translateAliasMap(ROLE_ALIASES, value, t, "role.");
    case "RequestType":
      return translateAliasMap(REQUEST_TYPE_ALIASES, value, t, "requestType.");
    case "PaymentType": {
      const key = aliasLookup(PAYMENT_TYPE_ALIASES, value);
      return key ? translateKey(t, key) : null;
    }
    case "PaymentMethod": {
      const key = aliasLookup(PAYMENT_METHOD_ALIASES, value);
      return key ? translateKey(t, key) : null;
    }
    case "Category":
      if (objectType !== "RevenueEntry") return null;
      return translateAliasMap(REVENUE_CATEGORY_ALIASES, value, t, "revenue.");
    default:
      return null;
  }
}

export function userRoleLabel(role: string, t: TFunction): string {
  return translateAliasMap(ROLE_ALIASES, role, t, "role.") ?? role;
}

function formatArrayItem(item: unknown): string {
  if (item == null) return "";
  if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
    return String(item).trim();
  }
  if (typeof item === "object") {
    const record = item as Record<string, unknown>;
    for (const key of ["name", "label", "title", "fullName", "value"]) {
      const candidate = record[key];
      if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    }
    return Object.values(record)
      .map((entry) => formatArrayItem(entry))
      .filter(Boolean)
      .join(" ");
  }
  return String(item);
}

function formatArrayValue(value: string, t: TFunction): string | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;

  const items = parsed.map((item) => formatArrayItem(item)).filter(Boolean);
  if (items.length === 0) return t("activityLog.emptyValue");
  const separator = t("activityLog.listSeparator", { defaultValue: ", " });
  return items.join(separator);
}

export function formatDetailValue(
  field: string,
  value: string | null,
  t: TFunction,
  objectType?: string,
): string {
  if (value == null || value === "") return t("activityLog.emptyValue");

  if (value === "true" || value === "false") {
    return t(`activityLog.values.${value}`, { defaultValue: value });
  }

  const arrayValue = formatArrayValue(value, t);
  if (arrayValue != null) return arrayValue;

  const fieldTranslated = translateFieldValue(objectType, field, value, t);
  if (fieldTranslated) return fieldTranslated;

  const translated = t(`activityLog.values.${value}`, { defaultValue: "" });
  if (translated) return translated;

  if (ISO_DATE_TIME_PATTERN.test(value)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return formatDateTime12h(value);
  }

  if (
    ISO_DATE_PATTERN.test(value) ||
    (DATE_FIELD_PATTERN.test(field) && !Number.isNaN(Date.parse(value)))
  ) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return formatDate(value);
  }

  if (MONEY_FIELD_PATTERN.test(field) && /^-?\d+(\.\d+)?$/.test(value)) {
    return formatCurrency(Number(value), "SAR");
  }

  return value;
}

export function dayKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function dayLabel(iso: string, t: TFunction): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86_400_000);

  if (diffDays === 0) return t("activityLog.today");
  if (diffDays === 1) return t("activityLog.yesterday");
  return formatDate(iso);
}

export function userInitials(username: string): string {
  const cleaned = username.trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/[._\s-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}
