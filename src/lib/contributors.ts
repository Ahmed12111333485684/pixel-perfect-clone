export const CONTRIBUTOR_CATEGORIES = [
  "مقدم خدمة",
  "شريك",
  "مكتب عقاري",
  "وسيط عقاري متعاون",
  "متعاون عقاري",
  "مستثمر أجنبي",
] as const;

export type ContributorCategory = (typeof CONTRIBUTOR_CATEGORIES)[number];

export const CONTRIBUTOR_TYPE_INDIVIDUAL = "فرد";
export const CONTRIBUTOR_TYPE_FACILITY = "منشأة";

export const CONTRIBUTOR_TYPES = [CONTRIBUTOR_TYPE_INDIVIDUAL, CONTRIBUTOR_TYPE_FACILITY] as const;

export type ContributorType = (typeof CONTRIBUTOR_TYPES)[number];
