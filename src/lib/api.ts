// Lightweight fetch-based API client for the Property Management API.

import { notifyUnauthorized } from "./session";

const TOKEN_KEY = "nourconsultancy.token";

export function getApiBaseUrl(): string {
  // Configurable via VITE_API_BASE_URL. Falls back to localhost.
  const url = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
  return url.replace(/\/+$/, "");
}

export function resolveApiAssetUrl(urlOrPath: string | undefined | null): string {
  if (!urlOrPath) return "";
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  const base = getApiBaseUrl();
  const normalizedPath = urlOrPath.startsWith("/") ? urlOrPath : `/${urlOrPath}`;
  return `${base}${normalizedPath}`;
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  detail?: string;
  errorCode?: string;
  details?: string[] | Record<string, string[]>;

  constructor(message: string, status: number, detail?: string, errorCode?: string, details?: string[] | Record<string, string[]>) {
    super(message);
    this.status = status;
    this.detail = detail;
    this.errorCode = errorCode;
    this.details = details;
  }
}

export interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  body?: unknown;
  formData?: FormData;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** When true, response is returned as Blob */
  asBlob?: boolean;
  /** When true, no auth header is attached */
  anonymous?: boolean;
  signal?: AbortSignal;
}

function buildQuery(query?: ApiOptions["query"]) {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    params.append(k, String(v));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const base = getApiBaseUrl();
  let normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (!normalizedPath.startsWith("/api/") && !normalizedPath.startsWith("/uploads/")) {
    normalizedPath = `/api${normalizedPath}`;
  }
  const url = `${base}${normalizedPath}${buildQuery(opts.query)}`;
  const headers: Record<string, string> = {};
  if (!opts.anonymous) {
    const token = getStoredToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  let body: BodyInit | undefined;
  if (opts.formData) {
    body = opts.formData;
  } else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }

  const res = await fetch(url, {
    method: opts.method ?? "GET",
    headers,
    body,
    signal: opts.signal,
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    let detail: string | undefined;
    let errorCode: string | undefined;
    let details: string[] | Record<string, string[]> | undefined;
    try {
      const data = await res.json();
      if (data && typeof data === "object") {
        if (typeof data.error === "string") message = data.error;
        if (typeof data.detail === "string") detail = data.detail;
        if (typeof data.errorCode === "string") errorCode = data.errorCode;
        if (Array.isArray(data.details) || (data.details && typeof data.details === "object")) {
          details = data.details;
        }
      }
    } catch {
      // ignore
    }
    if (res.status === 401) {
      setStoredToken(null);
      notifyUnauthorized();
    }
    throw new ApiError(message, res.status, detail, errorCode, details);
  }

  if (opts.asBlob) {
    return (await res.blob()) as unknown as T;
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

// ============ Domain types ============
export type Role = "Admin" | "Employee" | "Partner";

export interface UserDto {
  id: number;
  username: string;
  role: Role;
  screenPermissions: string[];
  canDelete: boolean;
  ownerId?: number | null;
  ownerFullName?: string | null;
  createdAt: string;
  employeeId?: string | null;
  jobTitle?: string | null;
  fullName?: string | null;
  nationality?: string | null;
  nationalId?: string | null;
  dateOfBirth?: string | null;
  personalMobile?: string | null;
  workMobile?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  email?: string | null;
  bank?: string | null;
  iban?: string | null;
  notes?: string | null;
  photoUrls?: string[] | null;
}

export interface AuthResponse {
  token: string;
  username: string;
  role: Role;
  screenPermissions: string[];
  canDelete: boolean;
}

export interface Owner {
  id: number;
  fullName: string;
  phone: string;
  email: string;
  nationalId: string;
  notes?: string | null;
  createdAt: string;
}

export interface Partner {
  id: string;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  nationalId?: string | null;
  falLicenseNumber?: string | null;
  commercialRegistrationNumber?: string | null;
  location?: string | null;
  photoUrls?: string[] | null;
  notes?: string | null;
  partnerType?: string | null;
  companyName?: string | null;
  isContributor?: boolean;
  contributorCategory?: string | null;
  activity?: string | null;
  userId?: number | null;
  createdAt: string;
}

export interface PartnerLookup {
  id: string;
  fullName: string;
}

export interface CreatePartnerDto {
  fullName: string;
  phone: string;
  email?: string;
  nationalId?: string;
  notes?: string;
}

export interface UpdatePartnerDto {
  fullName: string;
  phone: string;
  email?: string;
  nationalId?: string;
  notes?: string;
}

export interface CreatePartnerAccountDto {
  username: string;
  password: string;
}

export interface Contributor {
  id: string;
  contributorType: string;
  name: string;
  phone: string;
  activity?: string | null;
  category: string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface ContributorLookup {
  id: string;
  name: string;
  category: string;
  contributorType: string;
}

export interface ContributorInput {
  contributorType: string;
  name: string;
  phone: string;
  activity?: string;
  category: string;
}

export interface OwnerStats {
  ownerId: number;
  propertiesPending?: number;
  propertiesApproved?: number;
  propertiesRejected?: number;
  propertiesSold?: number;
  contractsActive?: number;
  contractsExpired?: number;
  contractsTerminated?: number;
  contractsPending?: number;
  [k: string]: number | undefined;
}

export type PropertyStatus = "Pending" | "Approved" | "Rejected" | "Sold";
export interface Amenity {
  id: number;
  name: string;
  description?: string;
  photoUrls: string[];
  isSelectable: boolean;
  createdAt: string;
}
export interface PropertyDto {
  id: number;
  ownerId: number;
  name: string;
  address: string;
  type: string;
  region?: string | null;
  city?: string | null;
  district?: string[] | null;
  listingType: "Rental" | "Sale";
  salePrice?: number | null;
  rentPrice?: number | null;
  deedNumber?: string | null;
  details?: Record<string, unknown> | null;
  status: PropertyStatus;
  createdAt: string;
  amenities?: Amenity[];
}
export interface PropertyImage {
  id: number;
  propertyId: number;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  isPrimary: boolean;
  url: string;
  createdAt: string;
}

export interface Tenant {
  id: number;
  propertyId?: number | null;
  propertyName?: string | null;
  fullName: string;
  phone: string;
  email: string;
  nationalId: string;
  createdAt: string;
}
export type ContractStatus = "Active" | "Expired" | "Terminated" | "Pending";
export interface Contract {
  id: number;
  propertyId: number;
  tenantId: number;
  deedNumber: string;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  status: ContractStatus;
  createdAt: string;
}
export type PaymentStatusT = "Pending" | "Paid" | "Overdue";
export interface Payment {
  id: number;
  contractId: number;
  dueDate: string;
  paidDate?: string | null;
  amount: number;
  status: PaymentStatusT;
  createdAt: string;
}
export interface EmployeeProductivityRecord {
  id: number;
  userId: number;
  employeeUsername: string;
  workDate: string;
  callIntakeCount: number;
  servedClientsCount: number;
  officeVisitorsCount: number;
  whatsappClientsCount: number;
  googleMapsReviewsCount: number;
  brokerageContractsCount: number;
  leaseContractsCount: number;
  propertyPhotographyCount: number;
  hashemPropertyPhotographyCount: number;
  inspectionCount: number;
  contentWritingCount: number;
  createdAt: string;
  updatedAt?: string | null;
}
export interface EmployeeProductivityUpsertDto {
  callIntakeCount: number;
  servedClientsCount: number;
  officeVisitorsCount: number;
  whatsappClientsCount: number;
  googleMapsReviewsCount: number;
  brokerageContractsCount: number;
  leaseContractsCount: number;
  propertyPhotographyCount: number;
  hashemPropertyPhotographyCount: number;
  inspectionCount: number;
  contentWritingCount: number;
}
export interface EmployeeProductivityComplianceEmployee {
  userId: number;
  username: string;
  fullName?: string | null;
  jobTitle?: string | null;
  submitted: boolean;
  submittedAt?: string | null;
  totalActions: number;
}
export interface EmployeeProductivityCompliance {
  expectedCount: number;
  submittedCount: number;
  notSubmittedCount: number;
  workDate: string;
  employees: EmployeeProductivityComplianceEmployee[];
}
export interface Buyer {
  id: number;
  fullName: string;
  phone: string;
  email: string;
  nationalId: string;
  createdAt: string;
}
export interface Sale {
  id: number;
  propertyId: number;
  buyerClientId: number;
  salePrice: number;
  deedNumber: string;
  soldAt: string;
  createdAt: string;
}

export type LeadIntent = "Buy" | "Rent" | "Sell" | "LetOut";
export type LeadStatus = "New" | "Contacted" | "Qualified" | "ClosedLost" | "ClosedWon";
export interface LeadImage {
  id: number;
  leadId: number;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  isPrimary: boolean;
  fileUrl?: string;
  createdAt: string;
}
export interface SubmitPartnerLeadDto {
  propertyName: string;
  address: string;
  type: string;
  intent: LeadIntent;
  listedPrice: number;
  notes?: string;
}
export interface Lead {
  id: number;
  propertyId?: number | null;
  propertyName: string;
  propertyAddress: string;
  propertyType: string;
  propertyCategory?: string | null;
  ownerNationalId: string;
  deedNumber?: string | null;
  fullName: string;
  phone: string;
  email: string;
  notes?: string;
  intent: LeadIntent;
  listedPrice: number;
  status: LeadStatus;
  preferredContactAt?: string | null;
  lastContactedAt?: string | null;
  assignedToUserId?: number | null;
  assignedToUsername?: string | null;
  partnerId?: string | null;
  partnerName?: string | null;
  commissionAmount?: number | null;
  commissionStatus?: string | null;
  commissionNotes?: string | null;
  city?: string | null;
  district?: string | null;
  commercialListingId?: number | null;
  images?: LeadImage[];
  createdAt: string;
}

export interface PublicProperty {
  id: number;
  name: string;
  address: string;
  type: string;
  salePrice?: number | null;
  rentPrice?: number | null;
  status: PropertyStatus;
  createdAt: string;
  primaryImageUrl?: string | null;
  images?: PublicPropertyImage[];
  amenities?: Amenity[];
}

export interface PublicPropertyImage {
  id: number;
  originalFileName: string;
  url: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface RequestListItem {
  id: number;
  requestDate?: string | null;
  status?: string | null;
  employee?: string | null;
  fullName: string;
  mobileNumber: string;
  requestType: string;
  location?: string | null;
  createdAt: string;
}

export interface RequestDetails {
  id: number;
  requestDate?: string | null;
  status?: string | null;
  employee?: string | null;
  via?: string | null;
  fullName: string;
  nationality?: string | null;
  profession?: string | null;
  bedroomCount?: number | null;
  mobileNumber: string;
  requestType: string;
  maxBudget?: number | null;
  paymentType?: string | null;
  location?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface RequestPropertySuggestion extends PropertyDto {
  score: number;
  reasons: { key: string; args?: Record<string, string> }[];
  primaryImageUrl?: string | null;
}

export interface SeekerSuggestion {
  id: number;
  serialNumber?: string | null;
  fullName?: string | null;
  mobile?: string | null;
  listingType?: string | null;
  requestCategory?: string | null;
  propertyType?: string | null;
  maxBudget?: string | null;
  roomCount?: number | null;
  city?: string | null;
  district?: string[] | null;
  preferredLocation?: string | null;
  score: number;
  reasons: { key: string; args?: Record<string, string> }[];
}

export interface CommercialListing {
  id: number;
  rowFlag?: string | null;
  contactDate?: string | null;
  listingCategory?: string | null;
  propertyStatus?: string | null;
  listingType?: string | null;
  brokerageContract?: string | null;
  licenseNumber?: string | null;
  contractExpiry?: string | null;
  adNumber?: string | null;
  dealThrough?: string | null;
  employee?: string | null;
  broker?: string[] | null;
  ownerName?: string | null;
  mobile1?: string | null;
  mobile2?: string | null;
  nationality?: string | null;
  availableUnits?: string | null;
  deedNumber?: string | null;
  propertyType?: string | null;
  prefix?: string | null;
  offerCode?: string | null;
  isOfficeListing?: boolean | null;
  publicVisible?: boolean;
  roomsCount?: string | null;
  buildingAge?: string | null;
  hasElevator?: string | null;
  adText1?: string | null;
  adText2?: string | null;
  rentAmount?: string | null;
  paymentType?: string | null;
  city?: string | null;
  district?: string[] | null;
  location?: string | null;
  coordinates?: string | null;
  resolvedCoordinates?: string | null;
  hasKey?: boolean | null;
  keyHolder?: string | null;
  guardPhone?: string | null;
  publishedTahmid?: string | null;
  publishedBoard?: string | null;
  publishedDesigns?: string | null;
  publishedHaraj?: string | null;
  publishedDeal?: string | null;
  publishedAqar?: string | null;
  publishedBayut?: string | null;
  publishedDhaki?: string | null;
  publishedWhatsapp?: string | null;
  publishedTwitter?: string | null;
  publishedWhatsappGroup?: string | null;
  publishedWhatsappChannel?: string | null;
  publishedSnapchat?: string | null;
  publishedX?: string | null;
  publishedInstagram?: string | null;
  publishedTiktok?: string | null;
  notes?: string | null;
  amenities?: Amenity[];
  brokerageContracts?: CommercialListingBrokerageContract[] | null;
  parentId?: number | null;
  units?: CommercialListing[] | null;
  images?: CommercialListingImage[] | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface CommercialListingImage {
  id: number;
  commercialListingId: number;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  isPrimary: boolean;
  url: string;
  createdAt: string;
}

export type RecordDocumentType = "listing" | "residential-seeker";

export interface RecordDocument {
  id: number;
  recordType: RecordDocumentType;
  recordId: number;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  title?: string | null;
  category?: string | null;
  sortOrder: number;
  url: string;
  createdAt: string;
}

export interface CommercialListingBrokerageContract {
  brokerageContract?: string | null;
  licenseNumber?: string | null;
  contractExpiry?: string | null;
  sortOrder: number;
}

export interface PublicListing {
  id: number;
  offerCode?: string | null;
  contactDate?: string | null;
  listingCategory?: string | null;
  listingType?: string | null;
  propertyType?: string | null;
  propertyStatus?: string | null;
  adText1?: string | null;
  adText2?: string | null;
  rentAmount?: string | null;
  paymentType?: string | null;
  city?: string | null;
  district?: string[] | null;
  location?: string | null;
  coordinates?: string | null;
  resolvedCoordinates?: string | null;
  roomsCount?: string | null;
  buildingAge?: string | null;
  hasElevator?: string | null;
  hasKey?: boolean | null;
  availableUnits?: string | null;
  amenities?: Amenity[];
  images?: PublicListingImage[];
  createdAt: string;
  updatedAt?: string | null;
  viewCount?: number;
}

export interface PublicListingImage {
  id: number;
  originalFileName: string;
  url: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface ResidentialSeeker {
  id: number;
  serialNumber?: string | null;
  requestDate?: string | null;
  reviewDate?: string | null;
  inspectionDate?: string | null;
  status?: string | null;
  employee?: string | null;
  receiver?: string | null;
  sourceChannel?: string[] | null;
  listingType?: string | null;
  propertyType?: string | null;
  contributorId?: string | null;
  contributorName?: string | null;
  contributorCategory?: string | null;
  mobile?: string | null;
  mobile2?: string | null;
  fullName?: string | null;
  nationalId?: string | null;
  nationality?: string | null;
  profession?: string | null;
  familyCount?: string | null;
  roomCount?: number | null;
  activity?: string | null;
  requiredSpace?: string | null;
  requestDescription?: string | null;
  maxBudget?: string | null;
  paymentType?: string | null;
  preferredLocation?: string | null;
  city?: string | null;
  district?: string[] | null;
  notes?: string | null;
  requestCategory?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface Advertisement {
  id: number;
  code: string;
  status: string;
  visitDate?: string | null;
  expiryDate?: string | null;
  adNumber?: string | null;
  propertyType: string;
  location?: string | null;
  quantity: number;
  locationChangeCount: number;
  adType: string;
  installationType: string;
  officeName?: string | null;
  phoneNumber?: string | null;
  boardPrice?: number | null;
  remainingAmount?: number | null;
  notes?: string | null;
  propertyId?: number | null;
  propertyCodeOrFallback: string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface Expense {
  id: number;
  date: string;
  reference?: string;
  employeeId: number;
  employeeName?: string;
  category: string;
  amount: number;
  paymentMethod: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  photoUrls?: string[] | null;
}

export interface ExpenseCreate {
  date: string;
  reference?: string;
  employeeId: number;
  category: string;
  amount: number;
  paymentMethod: string;
  notes?: string;
}

export interface RevenueEntry {
  id: number;
  date: string;
  employeeId?: number;
  employeeName?: string;
  offerCode: string;
  category: string;
  owner: string;
  tenantBuyer: string;
  tenantPhone: string;
  ownerBroker: string;
  tenantBroker: string;
  amount: number;
  officeNet: number;
  paymentMethod: string;
  createdAt: string;
  updatedAt?: string;
  photoUrls?: string[] | null;
}

export interface RevenueEntryCreate {
  date: string;
  employeeId?: number;
  offerCode: string;
  category: string;
  owner: string;
  tenantBuyer: string;
  tenantPhone: string;
  ownerBroker: string;
  tenantBroker: string;
  amount: number;
  officeNet: number;
  paymentMethod: string;
}

// ============ Notification helpers ============
export interface NotificationItem {
  id: number;
  type: "seeker" | "lead" | "inspection";
  title: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  link: string;
  category?: string;
  createdAt: string;
  read: boolean;
}

/** i18n key for a notification's type badge, category-aware for seekers. */
export function notificationTypeLabelKey(item: NotificationItem): string {
  if (item.type === "inspection") return "notifications.inspectionDue";
  if (item.type !== "seeker") return "notifications.newLead";
  const category = (item.category ?? "").trim().toLocaleLowerCase();
  if (category === "تجاري" || category === "commercial") return "notifications.newSeekerCommercial";
  if (category === "سكني" || category === "residential") return "notifications.newSeekerResidential";
  return "notifications.newSeeker";
}

export interface NotificationsResponse {
  notifications: NotificationItem[];
  unreadCount: number;
}

export function fetchNotifications(since?: string) {
  return api<NotificationsResponse>("/notifications", {
    query: since ? { since } : undefined,
  });
}

export function markNotificationRead(id: number) {
  return api(`/notifications/${id}/read`, { method: "PUT" });
}

export function markAllNotificationsRead() {
  return api("/notifications/read-all", { method: "PUT" });
}

export function deleteNotification(id: number) {
  return api(`/notifications/${id}`, { method: "DELETE" });
}

export interface NotificationListAllResponse {
  notifications: NotificationItem[];
  totalCount: number;
}

export function fetchAllNotifications(page: number, pageSize: number, read?: boolean) {
  return api<NotificationListAllResponse>("/notifications/all", {
    query: { page, pageSize, ...(read !== undefined ? { read } : {}) },
  });
}

// ============ Activity log helpers ============
export type ActivityVerb = "Created" | "Updated" | "Deleted";

export interface ActivityLogDetail {
  field: string;
  oldValue: string | null;
  newValue: string | null;
}

export interface ActivityLogItem {
  id: number;
  userId: number | null;
  username: string;
  userRole: string;
  verb: ActivityVerb | string;
  objectType: string;
  objectId: number | null;
  objectLabel?: string | null;
  details: ActivityLogDetail[];
  occurredAt: string;
}

export interface ActivityLogsPage {
  items: ActivityLogItem[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface ActivityLogQueryParams {
  page?: number;
  pageSize?: number;
  userId?: number;
  objectType?: string;
  verb?: string;
  from?: string;
  to?: string;
  search?: string;
}

export function fetchActivityLogs(params: ActivityLogQueryParams = {}) {
  return api<ActivityLogsPage>("/activity-logs", {
    query: {
      page: params.page,
      pageSize: params.pageSize,
      userId: params.userId,
      objectType: params.objectType,
      verb: params.verb,
      from: params.from,
      to: params.to,
      search: params.search,
    },
  });
}

export interface ActivityLogEmployeeSummary {
  userId: number | null;
  username: string;
  userRole: string;
  createdCount: number;
  updatedCount: number;
  deletedCount: number;
  totalActions: number;
  lastActiveAt: string | null;
}

export interface ActivityLogSummary {
  totalActions: number;
  activeEmployees: number;
  averageActionsPerEmployee: number;
  employees: ActivityLogEmployeeSummary[];
}

export type ActivityLogSummaryQueryParams = Omit<ActivityLogQueryParams, "page" | "pageSize">;

export function fetchActivityLogSummary(params: ActivityLogSummaryQueryParams = {}) {
  return api<ActivityLogSummary>("/activity-logs/summary", {
    query: {
      userId: params.userId,
      objectType: params.objectType,
      verb: params.verb,
      from: params.from,
      to: params.to,
      search: params.search,
    },
  });
}

export function fetchActivityLogObjectTypes() {
  return api<string[]>("/activity-logs/object-types");
}

// ============ Listing series helpers ============
export interface ListingSeriesOption {
  prefix: string;
  listingType: string;
  isOfficeListing: boolean;
  labelKey: string;
  isDefault: boolean;
}

export interface ListingSeriesOptions {
  listingType: string;
  defaultPrefix: string | null;
  options: ListingSeriesOption[];
  currentPrefixKnown: boolean;
}

export function fetchListingSeriesOptions(params: {
  listingType: string;
  propertyType?: string;
  listingCategory?: string;
  isOfficeListing?: boolean;
  hasBroker?: boolean;
  currentPrefix?: string;
}) {
  return api<ListingSeriesOptions>("/api/listings/lookup", { query: params });
}

// ============ Partner helpers ============
export function fetchPartners() {
  return api<Partner[]>("/api/partners");
}
export function fetchPartnersLookup() {
  return api<PartnerLookup[]>("/api/partners/lookup");
}

export function fetchPartner(id: string) {
  return api<Partner>(`/api/partners/${id}`);
}

export function createPartner(input: FormData) {
  const formData = new FormData();
  input.forEach((value, key) => formData.append(key, value));
  return api<Partner>("/api/partners", { method: "POST", formData });
}

export function updatePartner(id: string, input: FormData) {
  const formData = new FormData();
  input.forEach((value, key) => formData.append(key, value));
  return api(`/api/partners/${id}`, { method: "PUT", formData });
}

export function deletePartner(id: string) {
  return api(`/api/partners/${id}`, { method: "DELETE" });
}

export function createPartnerAccount(id: string, input: CreatePartnerAccountDto) {
  return api(`/api/partners/${id}/account`, { method: "POST", body: input });
}

export function submitPartnerLead(formData: FormData) {
  return api<Lead>("/api/leads/submit-partner", { method: "POST", formData });
}

// ============ Contributor helpers ============
export function fetchContributors() {
  return api<Contributor[]>("/api/contributors");
}

export function fetchContributorsLookup(category?: string) {
  return api<ContributorLookup[]>("/api/contributors/lookup", {
    query: { category },
  });
}

export function fetchContributor(id: string) {
  return api<Contributor>(`/api/contributors/${id}`);
}

export function createContributor(input: ContributorInput) {
  return api<Contributor>("/api/contributors", { method: "POST", body: input });
}

export function updateContributor(id: string, input: ContributorInput) {
  return api(`/api/contributors/${id}`, { method: "PUT", body: input });
}

export function deleteContributor(id: string) {
  return api(`/api/contributors/${id}`, { method: "DELETE" });
}

export function fetchPartnerLeads() {
  return api<Lead[]>("/api/leads");
}

// ============ Commercial Listing Image helpers ============

export function uploadCommercialListingImage(listingId: number, file: File, isPrimary: boolean = false) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("isPrimary", String(isPrimary));
  return api<CommercialListingImage>(`/api/commercial-listings/${listingId}/images`, { method: "POST", formData });
}

export function deleteCommercialListingImage(listingId: number, imageId: number) {
  return api(`/api/commercial-listings/${listingId}/images/${imageId}`, { method: "DELETE" });
}

export function setPrimaryCommercialListingImage(listingId: number, imageId: number) {
  return api(`/api/commercial-listings/${listingId}/images/${imageId}/primary`, { method: "PUT" });
}

// ============ Record document helpers ============

function recordDocumentsBasePath(recordType: RecordDocumentType, recordId: number) {
  const segment = recordType === "listing" ? "listings" : "residential-seekers";
  return `/api/${segment}/${recordId}/documents`;
}

export function fetchRecordDocuments(recordType: RecordDocumentType, recordId: number) {
  return api<RecordDocument[]>(recordDocumentsBasePath(recordType, recordId));
}

export function uploadRecordDocument(recordType: RecordDocumentType, recordId: number, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return api<RecordDocument>(recordDocumentsBasePath(recordType, recordId), {
    method: "POST",
    formData,
  });
}

export function deleteRecordDocument(recordType: RecordDocumentType, recordId: number, documentId: number) {
  return api(`${recordDocumentsBasePath(recordType, recordId)}/${documentId}`, { method: "DELETE" });
}

function saveBlobAsFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  window.document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function downloadRecordDocument(
  recordType: RecordDocumentType,
  recordId: number,
  document: RecordDocument,
) {
  const blob = await api<Blob>(`${recordDocumentsBasePath(recordType, recordId)}/${document.id}/download`, {
    asBlob: true,
  });
  saveBlobAsFile(blob, document.originalFileName || `document-${document.id}`);
}

// [DOCUMENT PREVIEW] Remove this block together with the Preview button in RecordDocuments.
const PREVIEWABLE_DOCUMENT_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".txt"];

export function canPreviewRecordDocument(document: RecordDocument): boolean {
  const name = (document.originalFileName || "").toLowerCase();
  const extension = name.includes(".") ? name.slice(name.lastIndexOf(".")) : "";
  return PREVIEWABLE_DOCUMENT_EXTENSIONS.includes(extension);
}

export async function previewRecordDocument(
  recordType: RecordDocumentType,
  recordId: number,
  document: RecordDocument,
) {
  // Open the tab during the click so popup blockers don't reject it after the async fetch.
  const previewWindow = window.open("", "_blank");

  try {
    const blob = await api<Blob>(`${recordDocumentsBasePath(recordType, recordId)}/${document.id}/download`, {
      asBlob: true,
    });

    if (previewWindow) {
      const url = URL.createObjectURL(blob);
      previewWindow.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } else {
      saveBlobAsFile(blob, document.originalFileName || `document-${document.id}`);
    }
  } catch (error) {
    previewWindow?.close();
    throw error;
  }
}
// [/DOCUMENT PREVIEW]

// ============ Photo helpers (partners / users / revenue) ============

export function uploadPartnerPhoto(partnerId: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return api<{ url: string }>(`/api/partners/${partnerId}/photos`, { method: "POST", formData });
}

export function deletePartnerPhoto(partnerId: string, url: string) {
  return api(`/api/partners/${partnerId}/photos`, { method: "DELETE", query: { url } });
}

export function uploadUserPhoto(userId: number, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return api<{ url: string }>(`/api/users/${userId}/photos`, { method: "POST", formData });
}

export function deleteUserPhoto(userId: number, url: string) {
  return api(`/api/users/${userId}/photos`, { method: "DELETE", query: { url } });
}

export function uploadRevenuePhoto(entryId: number, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return api<{ url: string }>(`/api/RevenueEntries/${entryId}/photos`, { method: "POST", formData });
}

export function deleteRevenuePhoto(entryId: number, url: string) {
  return api(`/api/RevenueEntries/${entryId}/photos`, { method: "DELETE", query: { url } });
}

export function uploadExpensePhoto(expenseId: number, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return api<{ url: string }>(`/api/expenses/${expenseId}/photos`, { method: "POST", formData });
}

export function deleteExpensePhoto(expenseId: number, url: string) {
  return api(`/api/expenses/${expenseId}/photos`, { method: "DELETE", query: { url } });
}

export function uploadAmenityPhoto(amenityId: number, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return api<{ url: string }>(`/api/amenities/${amenityId}/photos`, { method: "POST", formData });
}

export function deleteAmenityPhoto(amenityId: number, url: string) {
  return api(`/api/amenities/${amenityId}/photos`, { method: "DELETE", query: { url } });
}

export async function fetchPublicListing(id: number, token?: string | null): Promise<PublicListing> {
  const query = token ? { token } : undefined;
  try {
    return await api<PublicListing>(`/public/listings/${id}`, { anonymous: true, query });
  } catch (err) {
    // A privately shared listing is not in the public index, so the
    // fetch-all fallback can never find it - and would pull the entire
    // public list for nothing. Only fall back when there is no token.
    if (token) throw err;
    // Fallback: fetch all public listings and locate by ID if direct route returns error
    const listings = await api<PublicListing[]>("/public/listings", { anonymous: true });
    const found = listings.find((l) => l.id === id);
    if (!found) throw err;
    return found;
  }
}

/**
 * View tracking for public listings.
 *
 * A listing view is counted once per listing per browser session with a
 * 10-minute dedup window stored in sessionStorage. Rapid reloads or clicking
 * back and forth between the list and detail page will not inflate the count.
 */
const VIEW_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * In-memory dedup set (additional layer beyond sessionStorage).
 * Prevents double-counting within the same page session even if
 * sessionStorage is somehow cleared or unavailable.
 */
const recentlyViewed = new Set<number>();

/**
 * In-flight promise dedup map. Prevents concurrent calls to
 * incrementListingView for the same listing ID from both passing
 * the dedup check before either one marks the listing as viewed.
 */
const inFlightViews = new Map<number, Promise<void>>();

function viewKey(listingId: number): string {
  return `viewed_listing_${listingId}`;
}

/**
 * Returns true if the listing was already viewed within the TTL window.
 */
export function hasViewedListingRecently(listingId: number): boolean {
  // In-memory check first (fastest, covers same-page remounts)
  if (recentlyViewed.has(listingId)) return true;

  // sessionStorage check (persists across page reloads within same tab)
  if (typeof sessionStorage === "undefined") return false;
  const raw = sessionStorage.getItem(viewKey(listingId));
  if (!raw) return false;
  try {
    const { ts } = JSON.parse(raw);
    return Date.now() - ts < VIEW_TTL_MS;
  } catch {
    return false;
  }
}

/**
 * Marks a listing as viewed in sessionStorage so subsequent views within the
 * TTL window are skipped.
 */
export function markListingViewed(listingId: number): void {
  recentlyViewed.add(listingId);
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(viewKey(listingId), JSON.stringify({ ts: Date.now() }));
  } catch {
    // sessionStorage may be unavailable in private mode; ignore.
  }
}

/**
 * Increments the view counter for a public listing. Safe to call multiple
 * times - sessionStorage dedup ensures a single view per listing per session
 * within the 10-minute window.
 */
export async function incrementListingView(listingId: number): Promise<void> {
  const existing = inFlightViews.get(listingId);
  if (existing) return existing;

  if (hasViewedListingRecently(listingId)) return;

  // Mark FIRST so concurrent calls can't both pass the check above.
  markListingViewed(listingId);

  const promise = (async () => {
    try {
      await api(`/public/listings/${listingId}/views`, { method: "POST", anonymous: true });
    } catch {
      // View tracking failures must never break the page - swallow silently.
    }
    inFlightViews.delete(listingId);
  })();
  inFlightViews.set(listingId, promise);
  return promise;
}

export interface ResolvedCoordinates {
  lat: number;
  lng: number;
}

export function resolveMapCoordinates(url: string) {
  return api<ResolvedCoordinates>("/coordinates/resolve", { query: { url } });
}

export interface ListingShare {
  enabled: boolean;
  token?: string | null;
}

export function fetchListingShare(listingId: number) {
  return api<ListingShare>(`/api/commercial-listings/${listingId}/share`);
}

export function enableListingShare(listingId: number) {
  return api<ListingShare>(`/api/commercial-listings/${listingId}/share`, { method: "POST" });
}

export function disableListingShare(listingId: number) {
  return api<void>(`/api/commercial-listings/${listingId}/share`, { method: "DELETE" });
}

export type DashboardCategoryKey = "residential" | "commercial" | "mixed" | "other";
export type DashboardDealTypeKey = "rental" | "sale" | "investment" | "other";
export type DashboardContractStatusKey =
  | "active"
  | "expiringSoon"
  | "expired"
  | "missingExpiry";

export interface DashboardCapabilities {
  listings: boolean;
  seekers: boolean;
  brokerageContracts: boolean;
  partners: boolean;
  notifications: boolean;
  expenses: boolean;
  productivity: boolean;
}

export interface DashboardChartItem {
  key: string;
  count: number;
}

export interface DashboardTrendPoint {
  key: string;
  start: string;
  listings: number;
  seekers: number;
  brokerageContracts: number;
}

export interface DashboardListingItem {
  id: number;
  offerCode?: string | null;
  ownerName?: string | null;
  propertyType?: string | null;
  category: DashboardCategoryKey;
  dealType: DashboardDealTypeKey;
  city?: string | null;
  createdAt: string;
}

export interface DashboardSeekerItem {
  id: number;
  serialNumber?: string | null;
  fullName?: string | null;
  propertyType?: string | null;
  category: DashboardCategoryKey;
  dealType: DashboardDealTypeKey;
  city?: string | null;
  createdAt: string;
}

export interface DashboardContractItem {
  id: number;
  listingId: number;
  listingOfferCode?: string | null;
  listingOwnerName?: string | null;
  brokerageContract?: string | null;
  licenseNumber?: string | null;
  contractExpiry?: string | null;
  expiryDate?: string | null;
  expiryStatus: DashboardContractStatusKey;
  createdAt: string;
}

export interface DashboardNotificationItem {
  id: number;
  type: string;
  title: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  link: string;
  category?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardExpenseCategory {
  category: string;
  amount: number;
  count: number;
}

export interface DashboardProductivityEmployee {
  username: string;
  reports: number;
  totalActions: number;
}

export interface DashboardProductivityRecent {
  id: number;
  username: string;
  workDate: string;
  totalActions: number;
}

export interface DashboardSummary {
  generatedAt: string;
  days: number;
  role: Role;
  scope: "organization" | "partner";
  partnerName?: string | null;
  canView: DashboardCapabilities;
  kpis: {
    listings: {
      total: number;
      newInPeriod: number;
      publicVisible: number;
      officeListings: number;
    };
    seekers: {
      total: number;
      newInPeriod: number;
    };
    brokerageContracts: {
      total: number;
      active: number;
      expiringSoon: number;
      expired: number;
      missingExpiry: number;
      newInPeriod: number;
    };
    partners?: {
      total: number;
      newInPeriod: number;
    } | null;
  };
  charts: {
    trendGranularity: "day" | "week" | "month";
    activityTrend: DashboardTrendPoint[];
    listingsByCategory: DashboardChartItem[];
    listingsByType: DashboardChartItem[];
    seekersByCategory: DashboardChartItem[];
    seekersByType: DashboardChartItem[];
    brokerageStatus: DashboardChartItem[];
  };
  recent: {
    listings: DashboardListingItem[];
    seekers: DashboardSeekerItem[];
    brokerageContracts: DashboardContractItem[];
  };
  notifications?: {
    total: number;
    unread: number;
    recent: DashboardNotificationItem[];
  } | null;
  expenses?: {
    periodTotal: number;
    periodCount: number;
    thisMonthTotal: number;
    thisMonthCount: number;
    byCategory: DashboardExpenseCategory[];
  } | null;
  productivity?: {
    reports: number;
    employees: number;
    todayReports: number;
    totalActions: number;
    byEmployee: DashboardProductivityEmployee[];
    recent: DashboardProductivityRecent[];
  } | null;
}

