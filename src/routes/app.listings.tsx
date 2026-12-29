import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, fetchPartnersLookup, createPartner, fetchListingSeriesOptions, fetchListingShare, enableListingShare, disableListingShare, resolveMapCoordinates, uploadCommercialListingImage, uploadRecordDocument, type ListingShare, type CommercialListing, type ListingSeriesOption, type Partner, type PartnerLookup, type CommercialListingImage, type UserDto, type Amenity, type SeekerSuggestion, ApiError } from "@/lib/api";
import { syncCreated, syncUpdated, syncRemoved } from "@/lib/queryCache";
import { PartnerDialog } from "@/components/partners/PartnerDialog";
import { useAuth } from "@/lib/auth";
import { todayLocal, todayLocalDdMmYyyy, formatDateTime12h, formatDate } from "@/lib/format";
import { exportToExcel, type ExcelColumn } from "@/lib/excelExport";
import { usePageSize } from "@/hooks/use-page-size";
import { useViewMode } from "@/hooks/use-view-mode";
import { useFilterLock } from "@/hooks/use-filter-lock";
import { useSuggestionShuffle } from "@/hooks/use-suggestion-shuffle";
import { getFriendlyErrorMessage } from "@/lib/errorUtils";
import { PageSizeSelect } from "@/components/PageSizeSelect";
import { PageHeader, StatusBadge } from "@/components/PageHeader";
import { DataTable, type Column } from "@/components/DataTable";
import { FormDialog, ConfirmDialog } from "@/components/FormDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { ListingLocationMap } from "@/components/ListingLocationMap";
import { Plus, X, LayoutGrid, List, FileImage, MapPin, Sparkles, User, Shuffle, Copy, Check, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PhoneField } from "@/components/form/PhoneField";
import { ComboboxField } from "@/components/form/ComboboxField";
import { MultiComboboxField } from "@/components/form/MultiComboboxField";
import { CITIES, getDistricts } from "@/lib/locations";
import { NATIONALITIES } from "@/lib/nationalities";
import { getPropertyTypesByCategory, getPropertyTypeFilterOptions, matchesPropertyType } from "@/lib/property-types";
import { SALE_PAYMENT_TYPES, RENTAL_PAYMENT_TYPES } from "@/lib/payment-types";
import { CommercialListingImageManager } from "@/components/CommercialListingImageManager";
import { FileManager } from "@/components/FileManager";
import { RecordDocuments } from "@/components/RecordDocuments";
import { cn } from "@/lib/utils";
import { resolveApiAssetUrl } from "@/lib/api";
import { MediaLightbox } from "@/components/MediaLightbox";
import { FilterBar } from "@/components/search/FilterBar";
import { QuickFilterBar } from "@/components/search/QuickFilterBar";
import { useUrlSearchState, matchesQuery, matchesTextOrPhoneQuery, normalizeForSearch, parseAmount } from "@/lib/search";
export const Route = createFileRoute("/app/listings")({
  validateSearch: (search: Record<string, unknown>) => ({
    selected: search.selected ? Number(search.selected) : undefined,
    q: typeof search.q === "string" ? search.q : "",
    deedQ: typeof search.deedQ === "string" ? search.deedQ : "",
    status: typeof search.status === "string" && search.status ? search.status : "all",
    dealType: typeof search.dealType === "string" && search.dealType ? search.dealType : "all",
    listingCategory: typeof search.listingCategory === "string" && search.listingCategory ? search.listingCategory : "all",
    propertyType: typeof search.propertyType === "string" && search.propertyType ? search.propertyType : "all",
    roomCount: typeof search.roomCount === "string" && search.roomCount ? search.roomCount : "all",
    prefix: typeof search.prefix === "string" ? search.prefix : "",
    employee: typeof search.employee === "string" ? search.employee : "",
    broker: typeof search.broker === "string" ? search.broker : "",
    city: typeof search.city === "string" ? search.city : "",
    district: typeof search.district === "string" ? search.district : "",
    page: typeof search.page === "number" && search.page > 0 ? search.page : 1,
    sortBy: typeof search.sortBy === "string" ? search.sortBy : "createdAt",
    sortDir: search.sortDir === "asc" ? "asc" : "desc",
    create: typeof search.create === "string" ? search.create : "",
    prefillOwnerName: typeof search.prefillOwnerName === "string" ? search.prefillOwnerName : "",
    prefillMobile1: typeof search.prefillMobile1 === "string" ? search.prefillMobile1 : "",
    prefillMobile2: typeof search.prefillMobile2 === "string" ? search.prefillMobile2 : "",
    source: typeof search.source === "string" ? search.source : "",
  }),
  component: CommercialListingsPage,
});

interface CommercialListingSearchResult {
  total: number;
  page: number;
  pageSize: number;
  items: CommercialListing[];
}

const PUBLISHED_VALUE = "تم";
const STATUS_AVAILABLE = "متاح";
const STATUS_OCCUPIED = "مشغول";
const STATUS_UNAVAILABLE = "غير متاح";
const DEAL_THROUGH_OWNER = "المالك";
const DEAL_THROUGH_OFFICE = "المكتب";

const COMMERCIAL_FIELDS = [
  "contactDate",
  "listingCategory",
  "propertyStatus",
  "listingType",
  "dealThrough",
  "employee",
  "ownerName",
  "mobile1",
  "mobile2",
  "nationality",
  "availableUnits",
  "deedNumber",
  "propertyType",
  "prefix",
  "roomsCount",
  "buildingAge",
  "hasElevator",
  "keyHolder",
  "guardPhone",
  "adText1",
  "adText2",
  "rentAmount",
  "paymentType",
  "location",
  "coordinates",
  "notes",
] as const;

type CommercialFieldKey = (typeof COMMERCIAL_FIELDS)[number];


type BrokerageContractFormValue = {
  id: string;
  brokerageContract: string;
  licenseNumber: string;
  contractExpiry: string;
};

type PublishingChannel = {
  key: keyof CommercialListing;
  labelKey: string;
};

const PUBLISHING_CHANNELS: PublishingChannel[] = [
  { key: "publishedTahmid", labelKey: "commercialListings.channels.tahmid" },
  { key: "publishedBoard", labelKey: "commercialListings.channels.board" },
  { key: "publishedDesigns", labelKey: "commercialListings.channels.designs" },
  { key: "publishedHaraj", labelKey: "commercialListings.channels.haraj" },
  { key: "publishedDeal", labelKey: "commercialListings.channels.deal" },
  { key: "publishedAqar", labelKey: "commercialListings.channels.aqar" },
  { key: "publishedBayut", labelKey: "commercialListings.channels.bayut" },
  { key: "publishedDhaki", labelKey: "commercialListings.channels.dhaki" },
  { key: "publishedWhatsapp", labelKey: "commercialListings.channels.whatsapp" },
  { key: "publishedTwitter", labelKey: "commercialListings.channels.twitter" },
  { key: "publishedWhatsappGroup", labelKey: "commercialListings.channels.whatsappGroup" },
  { key: "publishedWhatsappChannel", labelKey: "commercialListings.channels.whatsappChannel" },
  { key: "publishedSnapchat", labelKey: "commercialListings.channels.snapchat" },
  { key: "publishedX", labelKey: "commercialListings.channels.x" },
  { key: "publishedInstagram", labelKey: "commercialListings.channels.instagram" },
  { key: "publishedTiktok", labelKey: "commercialListings.channels.tiktok" },
];

type PublishingState = Record<string, boolean>;

const PROPERTY_STATUS_OPTIONS = [
  { value: STATUS_AVAILABLE, labelKey: "commercialListingStatus.Available" },
  { value: STATUS_OCCUPIED, labelKey: "commercialListingStatus.Occupied" },
  { value: STATUS_UNAVAILABLE, labelKey: "commercialListingStatus.Unavailable" },
] as const;

const DEAL_THROUGH_OPTIONS = [
  { value: DEAL_THROUGH_OWNER, labelKey: "commercialListings.dealThroughOwner" },
  { value: DEAL_THROUGH_OFFICE, labelKey: "commercialListings.dealThroughOffice" },
] as const;

const LISTING_CATEGORY_COMMERCIAL = "Commercial";
const LISTING_CATEGORY_RESIDENTIAL = "Residential";
// Canonical reference-code series (mirrors ListingSeries.All on the backend).
// Anything outside this set is one-off/junk legacy data and is hidden from the
// quick filter dropdown.
const KNOWN_OFFER_CODE_PREFIXES = new Set(["SO", "SW", "SA", "SN", "RO", "RW", "RB", "RN"]);
type ListingCategoryValue = typeof LISTING_CATEGORY_COMMERCIAL | typeof LISTING_CATEGORY_RESIDENTIAL;
type ListingTypeValue = "Rental" | "Sale";
type CommercialListingStatusKey = "Available" | "Occupied" | "Unavailable";

// Values of the "listing type" facet. The quick shortcut buttons and the
// facet share them, so a shortcut can never drift from what it filters.
const DEAL_TYPE_SALE = "sale";
const DEAL_TYPE_RENTAL = "rental";
const DEAL_TYPE_RENTAL_COMMERCIAL = "rental_commercial";
const FILTER_ALL = "all";

const LISTING_CATEGORY_OPTIONS = [
  { value: LISTING_CATEGORY_COMMERCIAL },
  { value: LISTING_CATEGORY_RESIDENTIAL },
] as const;

function normalizeListingCategory(value: string | null | undefined): ListingCategoryValue {
  const normalized = normalizeValue(value).toLowerCase();
  if (normalized === "residential" || normalized === "سكني") return LISTING_CATEGORY_RESIDENTIAL;
  return LISTING_CATEGORY_COMMERCIAL;
}

function normalizeListingType(value: string | null | undefined): ListingTypeValue {
  const normalized = normalizeValue(value).toLowerCase();
  if (normalized === "sale" || normalized === "بيع") return "Sale";
  return "Rental";
}

/**
 * Leading letters of an offer code (e.g. "RN451" -> "RN"). The stored `prefix`
 * column can drift, so filtering derives the series from the code itself.
 */
function offerCodePrefix(code: string | null | undefined): string {
  const match = /^[A-Za-z]+/.exec((code ?? "").trim());
  return match ? match[0].toUpperCase() : "";
}

type PropertyTypeKey =
  | "Apartment"
  | "FurnishedApartment"
  | "Shop"
  | "Office"
  | "Showroom"
  | "Building"
  | "Land"
  | "RestHouse"
  | "Villa"
  | "Warehouse"
  | "Other";

function listingCategoryToArabic(cat: string): string {
  return cat === LISTING_CATEGORY_RESIDENTIAL ? "سكني" : "تجاري";
}

function normalizePropertyType(value: string | null | undefined): PropertyTypeKey | "" {
  const v = normalizeValue(value).toLowerCase();
  if (v === "شقة" || v === "apartment") return "Apartment";
  if (v === "شقة مفروشة" || v === "furnished apartment" || v === "furnishedapartment") return "FurnishedApartment";
  if (v === "محل" || v === "shop") return "Shop";
  if (v === "مكتب" || v === "office") return "Office";
  if (v === "معرض" || v === "showroom" || v === "gallery") return "Showroom";
  if (v === "عمارة" || v === "عمارة سكنية" || v === "عمارة تجارية" || v === "building") return "Building";
  if (v === "ارض" || v === "land") return "Land";
  if (v === "استراحة" || v === "resthouse" || v === "rest house") return "RestHouse";
  if (v === "فيلا" || v === "villa") return "Villa";
  if (v === "مستودع" || v === "warehouse") return "Warehouse";
  if (v === "اخري" || v === "أخرى" || v === "اخري" || v === "other") return "Other";
  // If value already matches a key (case-insensitive), return it normalized
  const mapping: Record<string, PropertyTypeKey> = {
    apartment: "Apartment",
    furnishedapartment: "FurnishedApartment",
    shop: "Shop",
    office: "Office",
    showroom: "Showroom",
    building: "Building",
    land: "Land",
    resthouse: "RestHouse",
    villa: "Villa",
    warehouse: "Warehouse",
    other: "Other",
  };
  if (v in mapping) return mapping[v as keyof typeof mapping];
  return "";
}

function statusKeyFromValue(value: string | null | undefined): CommercialListingStatusKey {
  const normalized = normalizeValue(value).toLowerCase();
  if (normalized === STATUS_OCCUPIED || normalized === "occupied") return "Occupied";
  if (normalized === STATUS_UNAVAILABLE || normalized === "unavailable") return "Unavailable";
  return "Available";
}

function normalizeValue(value: string | null | undefined) {
  return (value ?? "").trim();
}

function isPublished(value: string | null | undefined) {
  return normalizeValue(value) === PUBLISHED_VALUE;
}

function buildPublishingState(listing?: CommercialListing | null): PublishingState {
  return PUBLISHING_CHANNELS.reduce<PublishingState>((acc, channel) => {
    acc[channel.key] = isPublished(listing?.[channel.key] as string | null | undefined);
    return acc;
  }, {});
}

function readFieldValue(fd: FormData, key: string) {
  return String(fd.get(key) ?? "").trim();
}

function readBooleanField(fd: FormData, key: string) {
  return String(fd.get(key) ?? "").trim().toLowerCase() === "true";
}

function makeContractId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `contract-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function emptyBrokerageContract(): BrokerageContractFormValue {
  return {
    id: makeContractId(),
    brokerageContract: "",
    licenseNumber: "",
    contractExpiry: "",
  };
}

function normalizeBrokerageContracts(contracts: BrokerageContractFormValue[]) {
  return contracts
    .map((contract, index) => ({
      brokerageContract: contract.brokerageContract.trim(),
      licenseNumber: contract.licenseNumber.trim(),
      contractExpiry: contract.contractExpiry.trim(),
      sortOrder: index,
    }))
    .filter((contract) => contract.brokerageContract || contract.licenseNumber || contract.contractExpiry);
}

function buildCommercialPayload(
  fd: FormData,
  publishing: PublishingState,
  contracts: BrokerageContractFormValue[],
  _original?: CommercialListing | null,
) {
  const payload: Record<string, unknown> = {};

  COMMERCIAL_FIELDS.forEach((key) => {
    payload[key] = readFieldValue(fd, key);
  });

  PUBLISHING_CHANNELS.forEach((channel) => {
    payload[channel.key] = publishing[channel.key] ? PUBLISHED_VALUE : "";
  });

  payload.isOfficeListing = readBooleanField(fd, "isOfficeListing");
  payload.publicVisible = readBooleanField(fd, "publicVisible");
  payload.hasKey = readBooleanField(fd, "hasKey");

  const parentIdStr = fd.get("parentId");
  if (parentIdStr) {
    payload.parentId = parseInt(parentIdStr as string, 10);
  }

  payload.city = readFieldValue(fd, "city");
  const districtRaw = fd.get("district");
  if (districtRaw) {
    try { payload.district = JSON.parse(String(districtRaw)); }
    catch { payload.district = [String(districtRaw)]; }
  }

  const brokerRaw = fd.get("broker");
  if (brokerRaw) {
    try { payload.broker = JSON.parse(String(brokerRaw)); }
    catch { payload.broker = [String(brokerRaw)]; }
  }

  payload.brokerageContracts = normalizeBrokerageContracts(contracts);

  const amenityIdsStr = fd.get("amenityIds");
  if (amenityIdsStr) {
    payload.amenityIds = String(amenityIdsStr).split(",").map(Number).filter(n => n > 0);
  } else {
    payload.amenityIds = [];
  }

  return payload;
}

const LISTINGS_FILTER_DEFAULTS = {
  selected: undefined as number | undefined,
  q: "",
  deedQ: "",
  status: "all",
  dealType: "all",
  listingCategory: "all",
  propertyType: "all",
  roomCount: "all",
  prefix: "",
  employee: "",
  broker: "",
  city: "",
  district: "",
  page: 1,
  sortBy: "createdAt",
  sortDir: "desc" as "asc" | "desc",
};

function CommercialListingsPage() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const qc = useQueryClient();

  const [urlState, setUrlState] = useUrlSearchState(Route, LISTINGS_FILTER_DEFAULTS);
  const { locked: filtersLocked, toggle: toggleFiltersLock } = useFilterLock(
    Route,
    LISTINGS_FILTER_DEFAULTS,
    "listings",
  );
  const { q, deedQ, status, dealType: dealTypeFilter, listingCategory: listingCategoryFilter, propertyType, roomCount, prefix, employee, broker, city, district, page, sortBy, sortDir } = urlState;
  const [pageSize, setPageSize] = usePageSize();
  const [exporting, setExporting] = useState(false);
  const isAdmin = auth.hasRole("Admin");
  // --- debounced search inputs ---
  const [inputQ, setInputQ] = useState(q);
  const [inputDeedQ, setInputDeedQ] = useState(deedQ);
  const debounceQRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debounceDeedQRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setInputQ(q); }, [q]);
  useEffect(() => { setInputDeedQ(deedQ); }, [deedQ]);
  const setInputQDebounced = (value: string) => {
    setInputQ(value);
    if (debounceQRef.current) clearTimeout(debounceQRef.current);
    debounceQRef.current = setTimeout(() => setUrlState({ q: value, page: 1 }), 250);
  };
  const setInputDeedQDebounced = (value: string) => {
    setInputDeedQ(value);
    if (debounceDeedQRef.current) clearTimeout(debounceDeedQRef.current);
    debounceDeedQRef.current = setTimeout(() => setUrlState({ deedQ: value, page: 1 }), 250);
  };
  // --------------------------------
  const deferredInputQ = useDeferredValue(inputQ);
  const deferredDeedQ = useDeferredValue(inputDeedQ);
  const setStatus = (value: string) => setUrlState({ status: value, page: 1 });
  const setDealTypeFilter = (value: string) => setUrlState({ dealType: value, page: 1 });
  const setPropertyTypeFilter = (value: string) => setUrlState({ propertyType: value, page: 1 });
  // The property type options follow the category, so a type that no longer
  // belongs to the chosen category is cleared instead of matching nothing.
  const setListingCategoryFilter = (value: string) => {
    const options = getPropertyTypeFilterOptions(
      value === "all" ? null : listingCategoryToArabic(value),
    );
    setUrlState({
      listingCategory: value,
      propertyType:
        propertyType !== "all" && !options.includes(propertyType) ? "all" : propertyType,
      page: 1,
    });
  };
  const setRoomCount = (value: string) => setUrlState({ roomCount: value, page: 1 });
  const setPrefix = (value: string) => setUrlState({ prefix: value, page: 1 });
  const setEmployee = (value: string) => setUrlState({ employee: value, page: 1 });
  const setBroker = (value: string) => setUrlState({ broker: value, page: 1 });
  const setCity = (value: string) => setUrlState({ city: value, district: "", page: 1 });
  const setDistrict = (value: string) => setUrlState({ district: value, page: 1 });
  const setSortBy = (value: string) => setUrlState({ sortBy: value, page: 1 });
  const setSortDir = (value: "asc" | "desc") => setUrlState({ sortDir: value, page: 1 });
  const setPage = (value: number | ((current: number) => number)) =>
    setUrlState((prev) => ({
      page: typeof value === "function" ? value(prev.page) : Math.max(1, value),
    }));

  const handleSort = (key: string) => {
    if (sortBy === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(key);
      setSortDir("asc");
    }
    setPage(1);
  };
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<CommercialListing | null>(null);
  const [deleting, setDeleting] = useState<CommercialListing | null>(null);
  const [creatingUnitFor, setCreatingUnitFor] = useState<CommercialListing | null>(null);
  const [createImageDraft, setCreateImageDraft] = useState<File[]>([]);
  const [createDocumentDraft, setCreateDocumentDraft] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState(false);
  const autoOpenRef = useRef(false);
  const [viewMode, setViewMode] = useViewMode("listings", auth.user?.username);
  const [lightboxImages, setLightboxImages] = useState<{ src: string; alt: string; mimeType?: string }[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [partnerDialogOpen, setPartnerDialogOpen] = useState(false);

  const createPartnerMut = useMutation({
    mutationFn: async (vals: {
      fullName: string;
      phone?: string;
      email?: string;
      nationalId?: string;
      falLicenseNumber?: string;
      commercialRegistrationNumber?: string;
      location?: string;
      notes?: string;
      partnerType?: string;
      companyName?: string;
      photo?: File | null;
    }) => {
      const formData = new FormData();
      formData.append("fullName", vals.fullName);
      if (vals.phone) formData.append("phone", vals.phone);
      if (vals.email) formData.append("email", vals.email);
      if (vals.nationalId) formData.append("nationalId", vals.nationalId);
      if (vals.falLicenseNumber) formData.append("falLicenseNumber", vals.falLicenseNumber);
      if (vals.commercialRegistrationNumber)
        formData.append("commercialRegistrationNumber", vals.commercialRegistrationNumber);
      if (vals.location) formData.append("location", vals.location);
      if (vals.notes) formData.append("notes", vals.notes);
      if (vals.partnerType) formData.append("partnerType", vals.partnerType);
      if (vals.companyName) formData.append("companyName", vals.companyName);
      if (vals.photo) formData.append("photo", vals.photo);
      await createPartner(formData);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["partners", "lookup"] });
      toast.success(t("common.success"));
      setPartnerDialogOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openLightbox = (listing: CommercialListing, startIndex: number) => {
    setLightboxImages(
      (listing.images ?? []).map((i) => ({
        src: resolveApiAssetUrl(i.url),
        alt: i.originalFileName,
        mimeType: i.mimeType,
      })),
    );
    setLightboxIndex(startIndex);
  };

  const hasAccess = auth.hasRole("Admin") || auth.isPartner || auth.user?.screenPermissions.includes("/app/listings");
  const canManage = auth.isStaff || auth.isPartner;

  // Aggregate all listing pages so we can search/filter locally (including deed number)
  const listings = useQuery<CommercialListing[]>({
    queryKey: ["commercial-listings"],
    queryFn: async () => {
      const fetchPage = (pageNumber: number) =>
        api<CommercialListingSearchResult>("/listings", {
          query: {
            page: pageNumber,
            pageSize: 100,
          },
        });

      const firstPage = await fetchPage(1);
      const totalPages = Math.max(1, Math.ceil((firstPage.total ?? 0) / 100));
      if (totalPages === 1) return firstPage.items ?? [];

      const extraPages = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, index) => fetchPage(index + 2)),
      );

      return [...(firstPage.items ?? []), ...extraPages.flatMap((r) => r.items ?? [])];
    },
    enabled: hasAccess,
    placeholderData: (prev) => prev,
  });

  const partners = useQuery({ queryKey: ["partners", "lookup"], queryFn: fetchPartnersLookup, enabled: hasAccess });
  const users = useQuery({ queryKey: ["users", "lookup"], queryFn: () => api<UserDto[]>("/users/lookup"), enabled: hasAccess });
  const amenities = useQuery({ queryKey: ["amenities"], queryFn: () => api<Amenity[]>("/amenities"), enabled: hasAccess });

  const { selected: selectedId, create: createFromClient, prefillOwnerName, prefillMobile1, prefillMobile2, source: returnTo } = Route.useSearch();
  const returnToRef = useRef(returnTo);
  if (createFromClient === "true" && returnTo) {
    returnToRef.current = returnTo;
  }
  const navigate = useNavigate();
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (!selectedId || autoOpenedRef.current || !listings.data) return;
    const match = listings.data.find((l) => l.id === selectedId);
    if (match) {
      autoOpenedRef.current = true;
      setSelected(match);
      navigate({
        search: (prev) => ({ ...prev, selected: undefined }) as any,
        replace: true,
      });
    }
  }, [selectedId, listings.data, navigate]);

  // Auto-open create dialog when navigated from clients page with ?create=true
  useEffect(() => {
    if (createFromClient !== "true" || autoOpenRef.current) return;
    autoOpenRef.current = true;
    setCreating(true);
    navigate({
      search: (prev) => {
        const { create: _, prefillOwnerName: _2, prefillMobile1: _3, prefillMobile2: _4, source: _5, ...rest } = prev;
        return rest;
      },
      replace: true,
    });
  }, [createFromClient, navigate]);

  const handleReset = () => {
    setInputQ("");
    setInputDeedQ("");
    setUrlState({ q: "", deedQ: "", status: "all", dealType: "all", listingCategory: "all", propertyType: "all", roomCount: "all", prefix: "", employee: "", broker: "", city: "", district: "", page: 1 });
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>, publishing: PublishingState, contracts: BrokerageContractFormValue[]) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData(e.currentTarget);
      if (!String(fd.get("propertyType") ?? "").trim()) {
        toast.error(t("commercialListings.propertyTypeRequired"));
        return;
      }
      const isUnitCreate = Boolean(fd.get("parentId"));
      const payload = buildCommercialPayload(fd, publishing, contracts);
      const saved = await api<CommercialListing>("/listings", { method: "POST", body: payload });

      const failed: string[] = [];
      if (!isUnitCreate) {
        for (let index = 0; index < createImageDraft.length; index++) {
          try {
            await uploadCommercialListingImage(saved.id, createImageDraft[index], index === 0);
          } catch {
            failed.push(createImageDraft[index].name);
          }
        }
        for (const file of createDocumentDraft) {
          try {
            await uploadRecordDocument("listing", saved.id, file);
          } catch {
            failed.push(file.name);
          }
        }
      }

      setCreateImageDraft([]);
      setCreateDocumentDraft([]);
      setCreating(false);
      syncCreated(qc, "commercial-listings", saved);

      if (failed.length > 0) {
        toast.error(`${t("common.attachmentsUploadFailed")}: ${failed.join(", ")}`);
      } else {
        toast.success(t("common.created"));
      }
      if (returnToRef.current) {
        window.location.href = returnToRef.current;
      }
    } catch (error) {
      if (error instanceof ApiError) {
        toast.error(error.message);
      } else {
        toast.error(t("common.error"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>, publishing: PublishingState, contracts: BrokerageContractFormValue[]) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    try {
      const fd = new FormData(e.currentTarget);
      const payload = buildCommercialPayload(fd, publishing, contracts, selected);
      if (Object.keys(payload).length === 0) {
        setSelected(null);
        return;
      }
      const saved = await api<CommercialListing>(`/api/listings/${selected.id}`, { method: "PUT", body: payload });
      toast.success(t("common.updated"));
      setSelected(null);
      syncUpdated(qc, "commercial-listings", saved);
    } catch (error) {
      if (error instanceof ApiError) {
        toast.error(error.message);
      } else {
        toast.error(t("common.error"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeletingRecord(true);
    try {
      await api(`/api/listings/${deleting.id}`, { method: "DELETE" });
      toast.success(t("common.deleted"));
      setDeleting(null);
      syncRemoved(qc, "commercial-listings", deleting.id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setDeletingRecord(false);
    }
  };

  const statusTone = (value?: string | null) => {
    const normalized = normalizeValue(value);
    if (normalized === STATUS_AVAILABLE) return "info" as const;
    if (normalized === STATUS_OCCUPIED) return "warning" as const;
    if (normalized === STATUS_UNAVAILABLE) return "destructive" as const;
    return "neutral" as const;
  };

  const statusLabel = (value?: string | null) => {
    const normalized = normalizeValue(value);
    if (!normalized) return t("common.notProvided");
    if ([STATUS_AVAILABLE, STATUS_OCCUPIED, STATUS_UNAVAILABLE, "available", "occupied", "unavailable"].includes(normalized.toLowerCase())) {
      return t(`commercialListingStatus.${statusKeyFromValue(normalized)}`);
    }
    return value ?? t("common.notProvided");
  };

  const listingCategoryLabel = (value?: string | null) => t(`listingCategory.${normalizeListingCategory(value)}`);

  const compactText = (value: string | null | undefined, limit = 80) => {
    if (!value) return "";
    return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
  };

  const compactJoin = (values: Array<string | null | undefined>, separator = " - ") =>
    values.map((value) => value?.trim()).filter(Boolean).join(separator);

  const compactDetailsLabel = (listing: CommercialListing) =>
    compactJoin([listing.adText1, listing.adText2], " — ");

  const compactLocationLabel = (listing: CommercialListing) =>
    compactJoin([
      Array.isArray(listing.district) ? listing.district.join(" - ") : listing.district,
      listing.city,
    ]);

  const employeeNameByUsername = new Map(
    (users.data ?? []).map((user) => [user.username, user.fullName || user.username]),
  );

  const employeeLabel = (value?: string | null) =>
    value ? employeeNameByUsername.get(value) ?? value : t("common.notProvided");

  const columns: Column<CommercialListing>[] = [
    {
      key: "offerCode",
      header: t("common.code"),
      cell: (r) => (r.offerCode ? <span className="font-mono font-medium">{r.offerCode}</span> : t("common.notProvided")),
    },
    {
      key: "contactDate",
      header: t("common.date"),
      cell: (r) => r.contactDate || t("common.notProvided"),
      sortable: true,
    },
    {
      key: "listingCategory",
      header: t("common.category"),
      cell: (r) => listingCategoryLabel(r.listingCategory),
      sortable: true,
    },
    {
      key: "propertyStatus",
      header: t("commercialListings.propertyStatus"),
      cell: (r) => <StatusBadge tone={statusTone(r.propertyStatus)}>{statusLabel(r.propertyStatus)}</StatusBadge>,
      sortable: true,
    },
    {
      key: "dealThrough",
      header: t("commercialListings.dealThrough"),
      cell: (r) => {
        const normalized = normalizeValue(r.dealThrough);
        if (!normalized) return t("common.notProvided");
        if (normalized === DEAL_THROUGH_OWNER) return t("commercialListings.dealThroughOwner");
        if (normalized === DEAL_THROUGH_OFFICE) return t("commercialListings.dealThroughOffice");
        return r.dealThrough || t("common.notProvided");
      },
      sortable: true,
    },
    {
      key: "ownerName",
      header: t("common.ownerName"),
      cell: (r) => <span className="font-medium">{r.ownerName || t("common.notProvided")}</span>,
      sortable: true,
    },
    {
      key: "details",
      header: t("common.details"),
      cell: (r) => {
        const details = compactDetailsLabel(r);
        return details ? (
          <span className="block max-w-[260px] truncate" title={details}>
            {compactText(details)}
          </span>
        ) : (
          t("common.notProvided")
        );
      },
    },
    {
      key: "mobile1",
      header: t("common.phoneNumber"),
      cell: (r) => r.mobile1 || r.mobile2 || t("common.notProvided"),
    },
    {
      key: "propertyType",
      header: t("common.propertyType"),
      cell: (r) => (r.propertyType ? t(`propertyType.${r.propertyType}`, { defaultValue: r.propertyType }) : t("common.notProvided")),
      sortable: true,
    },
    {
      key: "rentAmount",
      header: t("commercialListings.rentAmount"),
      cell: (r) => r.rentAmount || t("common.notProvided"),
      sortable: true,
    },
    {
      key: "districtAndCity",
      header: t("common.districtAndCity"),
      cell: (r) => {
        const location = compactLocationLabel(r);
        return location ? (
          <span className="block max-w-[200px] truncate" title={location}>
            {location}
          </span>
        ) : (
          t("common.notProvided")
        );
      },
    },
    {
      key: "amenities",
      header: t("nav.amenities", { defaultValue: "Amenities" }),
      cell: (r) =>
        r.amenities && r.amenities.length > 0 ? (
          <div className="flex max-w-[260px] flex-wrap gap-1">
            {r.amenities.map((amenity) => (
              <span key={amenity.id} className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                {amenity.name}
              </span>
            ))}
          </div>
        ) : (
          t("common.notProvided")
        ),
    },
    {
      key: "employee",
      header: t("common.employee"),
      cell: (r) => employeeLabel(r.employee),
      sortable: true,
    },
  ];

  const exportColumns: ExcelColumn<CommercialListing>[] = [
    { header: t("commercialListings.contactDate"), value: (r) => r.contactDate, width: 14 },
    { header: t("commercialListings.offerCode"), value: (r) => r.offerCode, width: 16, text: true },

    { header: t("commercialListings.listingCategory"), value: (r) => (r.listingCategory ? listingCategoryLabel(r.listingCategory) : ""), width: 16 },
    { header: t("commercialListings.propertyStatus"), value: (r) => (r.propertyStatus ? statusLabel(r.propertyStatus) : ""), width: 14 },
    {
      header: t("commercialListings.dealThrough"),
      value: (r) => {
        const normalized = normalizeValue(r.dealThrough);
        if (normalized === DEAL_THROUGH_OWNER) return t("commercialListings.dealThroughOwner");
        if (normalized === DEAL_THROUGH_OFFICE) return t("commercialListings.dealThroughOffice");
        return r.dealThrough ?? "";
      },
      width: 16,
    },
    { header: t("commercialListings.listingType"), value: (r) => r.listingType, width: 14 },
    { header: t("common.employee"), value: (r) => (r.employee ? employeeNameByUsername.get(r.employee) ?? r.employee : ""), width: 20 },
    { header: t("commercialListings.ownerName"), value: (r) => r.ownerName, width: 24 },
    { header: t("commercialListings.mobile1"), value: (r) => r.mobile1, width: 18, text: true },
    { header: t("commercialListings.mobile2"), value: (r) => r.mobile2, width: 18, text: true },
    { header: t("common.nationality"), value: (r) => r.nationality, width: 14 },
    { header: t("commercialListings.deedNumber"), value: (r) => r.deedNumber, width: 18, text: true },
    { header: t("commercialListings.propertyType"), value: (r) => (r.propertyType ? t(`propertyType.${r.propertyType}`, { defaultValue: r.propertyType }) : ""), width: 16 },
    { header: t("commercialListings.roomsCount"), value: (r) => parseAmount(r.roomsCount), width: 10, numberFormat: "0" },
    { header: t("commercialListings.buildingAge"), value: (r) => parseAmount(r.buildingAge), width: 12, numberFormat: "0" },
    { header: t("commercialListings.hasElevator"), value: (r) => r.hasElevator, width: 12 },
    { header: t("commercialListings.availableUnits"), value: (r) => parseAmount(r.availableUnits), width: 12, numberFormat: "0" },
    { header: t("commercialListings.rentAmount"), value: (r) => parseAmount(r.rentAmount), width: 14, numberFormat: "#,##0.00" },
    { header: t("commercialListings.paymentType"), value: (r) => r.paymentType, width: 14 },
    { header: t("commercialListings.brokerageContracts"), value: (r) => r.brokerageContracts?.length ?? 0, width: 12, numberFormat: "0" },
    {
      header: t("commercialListings.brokerageContractReferences"),
      value: (r) => (r.brokerageContracts ?? [])
        .map((contract) => [contract.brokerageContract, contract.licenseNumber, contract.contractExpiry].filter(Boolean).join(" / "))
        .filter(Boolean)
        .join(" ; "),
      width: 30,
    },
    { header: t("commercialListings.broker"), value: (r) => (Array.isArray(r.broker) ? r.broker.join(" - ") : r.broker), width: 20 },
    { header: t("commercialListings.isOfficeListing"), value: (r) => (r.isOfficeListing ? t("common.yes") : t("common.no")), width: 12 },
    { header: t("commercialListings.publicVisible"), value: (r) => (r.publicVisible ? t("common.yes") : t("common.no")), width: 12 },
    { header: t("commercialListings.hasKey"), value: (r) => (r.hasKey ? t("common.yes") : t("common.no")), width: 12 },
    { header: t("commercialListings.keyHolder"), value: (r) => r.keyHolder, width: 16 },
    { header: t("commercialListings.guardPhone"), value: (r) => r.guardPhone, width: 18, text: true },
    { header: t("commercialListings.adNumber"), value: (r) => r.adNumber, width: 14, text: true },
    { header: t("commercialListings.licenseNumber"), value: (r) => r.licenseNumber, width: 18, text: true },
    { header: t("commercialListings.contractExpiry"), value: (r) => r.contractExpiry, width: 14 },
    { header: t("commercialListings.adText1"), value: (r) => r.adText1, width: 40 },
    { header: t("commercialListings.adText2"), value: (r) => r.adText2, width: 40 },
    {
      header: t("commercialListings.publishingChannels"),
      value: (r) => PUBLISHING_CHANNELS
        .filter((channel) => isPublished(r[channel.key] as string | null | undefined))
        .map((channel) => t(channel.labelKey))
        .join(" - "),
      width: 30,
    },
    { header: t("common.city"), value: (r) => r.city, width: 14 },
    { header: t("common.district"), value: (r) => (Array.isArray(r.district) ? r.district.join(" - ") : r.district), width: 18 },
    { header: t("commercialListings.location"), value: (r) => r.location, width: 24 },
    { header: t("nav.amenities", { defaultValue: "Amenities" }), value: (r) => (r.amenities ?? []).map((amenity) => amenity.name).join(" - "), width: 24 },
    { header: t("commercialListings.coordinates"), value: (r) => r.coordinates, width: 20, text: true },
    { header: t("common.notes"), value: (r) => r.notes, width: 30 },
    { header: t("common.createdAt"), value: (r) => (r.createdAt ? formatDateTime12h(r.createdAt) : ""), width: 20 },
    { header: t("common.updatedAt"), value: (r) => (r.updatedAt ? formatDateTime12h(r.updatedAt) : ""), width: 20 },
  ];

  // The property type options follow the selected category.
  const propertyTypeOptions = useMemo(
    () =>
      getPropertyTypeFilterOptions(
        listingCategoryFilter === "all" ? null : listingCategoryToArabic(listingCategoryFilter),
      ),
    [listingCategoryFilter],
  );

  // Offer code prefixes present in the data, used by the quick filter dropdown.
  const prefixOptions = useMemo(() => {
    const prefixes = new Set<string>();
    for (const record of listings.data ?? []) {
      const value = offerCodePrefix(record.offerCode);
      if (value && KNOWN_OFFER_CODE_PREFIXES.has(value)) prefixes.add(value);
    }
    return Array.from(prefixes)
      .sort((a, b) => a.localeCompare(b))
      .map((value) => {
        const name = t(`commercialListings.series${value}`, { defaultValue: "" });
        return { value, label: name ? `${value} — ${name}` : value };
      });
  }, [listings.data, t]);

  // Employee options from the user lookup, plus any legacy values in the data.
  const employeeFilterOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const user of users.data ?? []) {
      names.set(user.username, user.fullName || user.username);
    }
    for (const record of listings.data ?? []) {
      if (record.employee && !names.has(record.employee)) names.set(record.employee, record.employee);
    }
    return Array.from(names, ([value, label]) => ({ value, label })).sort((a, b) =>
      a.label.localeCompare(b.label),
    );
  }, [users.data, listings.data]);

  // Broker options from the partner lookup, plus any legacy names in the data.
  const brokerFilterOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const partner of partners.data ?? []) {
      if (partner.fullName.trim()) names.set(partner.fullName, partner.fullName);
    }
    for (const record of listings.data ?? []) {
      for (const name of record.broker ?? []) {
        if (name && !names.has(name)) names.set(name, name);
      }
    }
    return Array.from(names, ([value, label]) => ({ value, label })).sort((a, b) =>
      a.label.localeCompare(b.label),
    );
  }, [partners.data, listings.data]);

  // Client-side filtering so `رقم الصك` (deedNumber) and every facet is searchable
  const filteredListings = useMemo(() => {
    const items = listings.data ?? [];
    const cityMatch = (record: CommercialListing) =>
      !city || normalizeForSearch(record.city) === normalizeForSearch(city);
    const districtMatch = (record: CommercialListing) => {
      if (!district) return true;
      const normalizedDistrict = normalizeForSearch(district);
      return Array.isArray(record.district)
        && record.district.some((d) => normalizeForSearch(d) === normalizedDistrict);
    };

    return items.filter((record) => {
      const qMatch = matchesTextOrPhoneQuery(
        [
          record.ownerName, record.deedNumber, record.city, record.district, record.location, record.propertyType, record.propertyStatus, record.offerCode, record.mobile1, record.mobile2, record.nationality, record.listingType, record.listingCategory,
          ...(record.brokerageContracts ?? []).flatMap((c) => [c.brokerageContract, c.licenseNumber]),
        ],
        [record.mobile1, record.mobile2],
        deferredInputQ,
      );
      const deedMatch = matchesQuery([record.deedNumber], deferredDeedQ);

      const statusMatch = status === "all" || record.propertyStatus === status;

      const listingCategoryMatch = listingCategoryFilter === FILTER_ALL
        || normalizeListingCategory(record.listingCategory) === normalizeListingCategory(listingCategoryFilter);

      let dealTypeMatch = true;
      if (dealTypeFilter !== FILTER_ALL) {
        const lt = (record.listingType ?? "").toLowerCase();
        if (dealTypeFilter === DEAL_TYPE_SALE) {
          dealTypeMatch = lt === "sale" || lt === "بيع";
        } else if (dealTypeFilter === DEAL_TYPE_RENTAL) {
          dealTypeMatch = lt === "rental" || lt === "ايجار" || lt === "إيجار";
        } else if (dealTypeFilter === DEAL_TYPE_RENTAL_COMMERCIAL) {
          const rc = (record.listingCategory ?? "").toLowerCase();
          dealTypeMatch = (lt === "rental" || lt === "ايجار" || lt === "إيجار") && (rc === "تجاري" || rc === "commercial");
        }
      }

      const roomCountMatch =
        roomCount === "all" ||
        (roomCount === "6"
          ? Number(record.roomsCount ?? "0") >= 6
          : record.roomsCount === roomCount);

      const propertyTypeMatch = matchesPropertyType(record.propertyType, propertyType);

      const prefixMatch = !prefix || offerCodePrefix(record.offerCode) === prefix.toUpperCase();
      const employeeMatch = !employee || record.employee === employee;
      const brokerMatch = !broker || (record.broker ?? []).includes(broker);

      return qMatch && deedMatch && statusMatch && listingCategoryMatch && dealTypeMatch && roomCountMatch && propertyTypeMatch && prefixMatch && employeeMatch && brokerMatch && cityMatch(record) && districtMatch(record);
    });
  }, [listings.data, deferredInputQ, deferredDeedQ, status, listingCategoryFilter, dealTypeFilter, roomCount, propertyType, prefix, employee, broker, city, district]);

  const handleExport = async () => {
    if (!isAdmin || exporting) return;
    if (filteredListings.length === 0) {
      toast.error(t("common.exportEmpty"));
      return;
    }
    setExporting(true);
    try {
      await exportToExcel({
        fileName: `العروض_${todayLocalDdMmYyyy().replace(/(\d{2})(\d{2})(\d{4})/, "$1_$2_$3")}.xlsx`,
        sheet: t("commercialListings.exportSheet"),
        columns: exportColumns,
        rows: filteredListings,
        rightToLeft: i18n.dir() === "rtl",
      });
      toast.success(t("common.exportSuccess"));
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, t));
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(filteredListings.length / pageSize));

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  const visibleListings = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    const sorted = [...filteredListings].sort((a, b) => {
      let av: number | string;
      let bv: number | string;
      switch (sortBy) {
        case "contactDate":
          av = a.contactDate ?? ""; bv = b.contactDate ?? ""; break;
        case "ownerName":
          av = a.ownerName ?? ""; bv = b.ownerName ?? ""; break;
        case "propertyStatus":
          av = a.propertyStatus ?? ""; bv = b.propertyStatus ?? ""; break;
        case "propertyType":
          av = a.propertyType ?? ""; bv = b.propertyType ?? ""; break;
        case "rentAmount":
          av = parseAmount(a.rentAmount) ?? Number.MIN_SAFE_INTEGER;
          bv = parseAmount(b.rentAmount) ?? Number.MIN_SAFE_INTEGER;
          break;
        case "listingCategory":
          av = a.listingCategory ?? ""; bv = b.listingCategory ?? ""; break;
        case "dealThrough":
          av = a.dealThrough ?? ""; bv = b.dealThrough ?? ""; break;
        case "paymentType":
          av = a.paymentType ?? ""; bv = b.paymentType ?? ""; break;
        case "city":
          av = a.city ?? ""; bv = b.city ?? ""; break;
        case "district":
          av = Array.isArray(a.district) ? a.district.join(" - ") : (a.district ?? "");
          bv = Array.isArray(b.district) ? b.district.join(" - ") : (b.district ?? "");
          break;
        case "location":
          av = a.location ?? ""; bv = b.location ?? ""; break;
        case "employee":
          av = a.employee ?? ""; bv = b.employee ?? ""; break;
        default:
          av = a.createdAt ?? ""; bv = b.createdAt ?? ""; break;
      }
      if (av === bv) return 0;
      const cmp = typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv), "ar");
      return cmp * dir;
    });
    const start = (page - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [filteredListings, page, pageSize, sortBy, sortDir]);

  const unitInitialState = useMemo(() => {
    if (!creatingUnitFor) return null;
    const src = creatingUnitFor;
    return {
      parentId: src.id,
      contactDate: src.contactDate,
      ownerName: src.ownerName,
      city: src.city,
      district: src.district,
      location: src.location,
      employee: src.employee,
      broker: src.broker,
      dealThrough: src.dealThrough,
      listingCategory: src.listingCategory,
      mobile1: src.mobile1,
      mobile2: src.mobile2,
      nationality: src.nationality,
      isOfficeListing: src.isOfficeListing,
      propertyType: "Apartment", // Default
      createdAt: new Date().toISOString(),
    } as unknown as CommercialListing;
  }, [creatingUnitFor]);

  if (!hasAccess) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">
        {t("common.noScreenAccess")}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t("commercialListings.pageTitle")}
        subtitle={t("commercialListings.pageSubtitle")}
        actions={
          isAdmin || canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <Button variant="outline" onClick={handleExport} disabled={exporting}>
                  {exporting ? <Loader2 className="me-1 h-4 w-4 animate-spin" /> : <Download className="me-1 h-4 w-4" />}
                  {exporting ? t("common.exporting") : t("common.exportExcel")}
                </Button>
              )}
              {canManage && (
                <Button onClick={() => setCreating(true)}>
                  <Plus className="me-1 h-4 w-4" />
                  {t("common.add")}
                </Button>
              )}
            </div>
          ) : undefined
        }
      />

      <FilterBar
        city={city}
        district={district}
        onCityChange={setCity}
        onDistrictChange={setDistrict}
        onReset={handleReset}
        filtersLocked={filtersLocked}
        onToggleFiltersLock={toggleFiltersLock}
        activeCount={[
          q,
          deedQ,
          status !== "all" ? status : "",
          dealTypeFilter !== "all" ? dealTypeFilter : "",
          listingCategoryFilter !== "all" ? listingCategoryFilter : "",
          propertyType !== "all" ? propertyType : "",
          roomCount !== "all" ? roomCount : "",
          prefix,
          employee,
          broker,
          city,
          district,
        ].filter(Boolean).length}
        search={
          <>
            <div className="min-w-[220px] flex-1">
              <Label htmlFor="q" className="text-xs font-medium">
                {t("common.search")}
              </Label>
              <Input
                id="q"
                placeholder={t("common.search")}
                value={inputQ}
                onChange={(e) => setInputQDebounced(e.target.value)}
                className="mt-1 w-full"
              />
            </div>
            <div className="min-w-[200px]">
              <Label htmlFor="deedQ" className="text-xs font-medium">{t("commercialListings.deedNumber")}</Label>
              <Input
                id="deedQ"
                name="deedQ"
                placeholder={t("commercialListings.deedNumber")}
                value={inputDeedQ}
                onChange={(e) => setInputDeedQDebounced(e.target.value)}
                className="mt-1 w-full"
              />
            </div>
          </>
        }
        facets={[
          {
            label: t("commercialListings.propertyStatus"),
            value: status,
            onValueChange: setStatus,
            options: PROPERTY_STATUS_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.labelKey),
            })),
          },
          {
            label: t("commercialListings.listingType"),
            value: dealTypeFilter,
            onValueChange: setDealTypeFilter,
            options: [
              { value: DEAL_TYPE_SALE, label: t("listingType.Sale") },
              { value: DEAL_TYPE_RENTAL, label: t("listingType.Rental") },
              { value: DEAL_TYPE_RENTAL_COMMERCIAL, label: t("residentialSeekers.investment") },
            ],
          },
          {
            label: t("commercialListings.listingCategory"),
            value: listingCategoryFilter,
            onValueChange: setListingCategoryFilter,
            options: [
              { value: LISTING_CATEGORY_COMMERCIAL, label: t("listingCategory.Commercial") },
              { value: LISTING_CATEGORY_RESIDENTIAL, label: t("listingCategory.Residential") },
            ],
          },
          {
            label: t("commercialListings.propertyType"),
            value: propertyType,
            onValueChange: setPropertyTypeFilter,
            options: propertyTypeOptions.map((type) => ({ value: type, label: type })),
          },
          {
            label: t("commercialListings.roomsCount"),
            value: roomCount,
            onValueChange: setRoomCount,
            options: [
              { value: "1", label: "1" },
              { value: "2", label: "2" },
              { value: "3", label: "3" },
              { value: "4", label: "4" },
              { value: "5", label: "5" },
              { value: "6", label: "6+" },
            ],
          },
          {
            label: t("common.employee"),
            value: employee,
            onValueChange: setEmployee,
            options: employeeFilterOptions,
          },
          {
            label: t("commercialListings.broker"),
            value: broker,
            onValueChange: setBroker,
            options: brokerFilterOptions,
          },
          {
            label: t("common.sortBy"),
            value: `${sortBy}-${sortDir}`,
            allowAll: false,
            onValueChange: (val) => {
              const [k, d] = val.split("-");
              setSortBy(k);
              setSortDir(d as "asc" | "desc");
            },
            options: [
              { value: "createdAt-desc", label: t("common.sortNewest") },
              { value: "createdAt-asc", label: t("common.sortOldest") },
              { value: "contactDate-desc", label: t("common.sortContactDateNewest") },
              { value: "contactDate-asc", label: t("common.sortContactDateOldest") },
              { value: "rentAmount-desc", label: t("common.sortPriceHighest") },
              { value: "rentAmount-asc", label: t("common.sortPriceLowest") },
            ],
          },
        ]}
      />

      <QuickFilterBar
        groups={[
          {
            key: "listingType",
            value: dealTypeFilter,
            options: [
              { value: DEAL_TYPE_RENTAL, label: t("listingType.Rental") },
              { value: DEAL_TYPE_SALE, label: t("listingType.Sale") },
            ],
            onSelect: (value) => setUrlState({ dealType: value, page: 1 }),
          },
          {
            key: "listingCategory",
            value: listingCategoryFilter,
            options: [
              { value: LISTING_CATEGORY_RESIDENTIAL, label: t("listingCategory.Residential") },
              { value: LISTING_CATEGORY_COMMERCIAL, label: t("listingCategory.Commercial") },
            ],
            onSelect: (value) => {
              // The property type options follow the category, so a type that
              // no longer belongs to the chosen category is cleared.
              const options = getPropertyTypeFilterOptions(
                value === "all" ? null : listingCategoryToArabic(value),
              );
              setUrlState({
                listingCategory: value,
                propertyType:
                  propertyType !== "all" && !options.includes(propertyType) ? "all" : propertyType,
                page: 1,
              });
            },
          },
        ]}
        selectGroups={[
          {
            key: "prefix",
            label: t("commercialListings.prefixFilter"),
            value: prefix,
            options: prefixOptions,
            onSelect: (value) => setPrefix(value === "all" ? "" : value),
          },
        ]}
      />

      <div className="mb-4 flex items-center justify-end">
        <div className="flex items-center rounded-md border border-border p-1 bg-muted/50">
          <Button
            size="sm"
            variant={viewMode === "card" ? "secondary" : "ghost"}
            className="h-7 px-2"
            onClick={() => setViewMode("card")}
          >
            <LayoutGrid className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant={viewMode === "table" ? "secondary" : "ghost"}
            className="h-7 px-2"
            onClick={() => setViewMode("table")}
          >
            <List className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {listings.isLoading ? (
        <div className="flex justify-center p-8 text-muted-foreground">
          {t("common.loading", { defaultValue: "Loading..." })}
        </div>
      ) : listings.error ? (
        <div className="rounded-xl border border-dashed border-destructive/40 p-8 text-center text-destructive">
          {t("common.error", { defaultValue: "An error occurred." })}
        </div>
      ) : visibleListings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
          {t("common.noData", { defaultValue: "No data found." })}
        </div>
      ) : viewMode === "table" ? (
        <DataTable
          columns={columns}
          rows={visibleListings}
          loading={listings.isLoading}
          error={listings.error}
          rowKey={(r) => r.id}
          onEdit={canManage ? (row) => setSelected(row) : undefined}
          onDelete={canManage ? (row) => setDeleting(row) : undefined}
          onRowClick={(row) => setSelected(row)}
          sortKey={sortBy}
          sortDir={sortDir}
          onSort={handleSort}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {visibleListings.map((r) => (
            <div
              key={r.id}
              className="group cursor-pointer flex flex-col justify-between rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/50 hover:shadow-md"
              onClick={() => setSelected(r)}
            >
              <div className="flex flex-col sm:flex-row gap-4">
                {r.images && r.images.length > 0 ? (
                  <div
                    className="w-full sm:w-1/3 aspect-video sm:aspect-square overflow-hidden rounded-lg bg-muted relative group/img cursor-zoom-in flex-shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                      openLightbox(r, 0);
                    }}
                  >
                    <img
                      src={resolveApiAssetUrl(r.images.find(img => img.isPrimary)?.url || r.images[0].url)}
                      alt={r.images[0].originalFileName}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover/img:scale-105"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black/60 p-1 opacity-0 transition-opacity group-hover/img:opacity-100">
                      <span className="text-xs text-white">{t("common.viewImages", { count: r.images.length })}</span>
                    </div>
                  </div>
                ) : (
                  <div className="w-full sm:w-1/3 aspect-video sm:aspect-square flex flex-col items-center justify-center rounded-lg border border-dashed bg-muted/50 text-muted-foreground flex-shrink-0">
                    <FileImage className="mb-1 h-6 w-6 opacity-20" />
                    <span className="text-[10px] uppercase tracking-wider">{t("common.noImage")}</span>
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-2 text-sm">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="font-medium truncate" title={r.ownerName || t("common.notProvided")}>
                      {r.ownerName || t("common.notProvided")}
                    </div>
                    <StatusBadge tone={statusTone(r.propertyStatus)}>
                      {statusLabel(r.propertyStatus)}
                    </StatusBadge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("commercialListings.propertyType")}</span>
                    <span>{r.propertyType ? t(`propertyType.${r.propertyType}`, { defaultValue: r.propertyType }) : t("common.notProvided")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("commercialListings.listingCategory")}</span>
                    <span>{listingCategoryLabel(r.listingCategory)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("common.city")}</span>
                    <span className="truncate max-w-[120px]">{r.city || t("common.notProvided")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("common.district")}</span>
                    <span className="truncate max-w-[120px]">{Array.isArray(r.district) ? r.district.join(" - ") : (r.district || t("common.notProvided"))}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("commercialListings.location")}</span>
                    <span className="truncate max-w-[120px]" title={r.location ?? undefined}>{r.location || t("common.notProvided")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("commercialListings.rentAmount")}</span>
                    <span>{r.rentAmount || t("common.notProvided")}</span>
                  </div>
                  {r.amenities && r.amenities.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {r.amenities.slice(0, 4).map((a) => (
                        <span key={a.id} className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                          {a.name}
                        </span>
                      ))}
                      {r.amenities.length > 4 && (
                        <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                          +{r.amenities.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                <div>
                  {t("commercialListings.contactDate")}: {r.contactDate || t("common.notProvided")}
                </div>
                {canManage && (
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(r);
                      }}
                    >
                      {t("common.edit")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-destructive hover:text-destructive/90 hover:bg-destructive/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleting(r);
                      }}
                    >
                      {t("common.delete")}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {filteredListings.length > 0 && (
        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <PageSizeSelect
              value={pageSize}
              onChange={(v) => {
                setPageSize(v);
                setPage(1);
              }}
            />
            <div className="text-sm text-muted-foreground">
              {t("common.skip", { defaultValue: "Showing" })} {(page - 1) * pageSize + 1}
              {" - "}
              {Math.min(page * pageSize, filteredListings.length)} {t("common.of", { defaultValue: "of" })} {filteredListings.length}
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
              {t("common.previous")}
            </Button>
            <div className="flex items-center gap-2">
              <span className="text-sm">{page}</span>
            </div>
            <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
              {t("common.next")}
            </Button>
          </div>
        </div>
      )}

      <CommercialListingDialog
        open={creating}
        onOpenChange={setCreating}
        listing={null}
        partners={partners.data ?? []}
        partnersLoading={partners.isLoading}
        users={users.data ?? []}
        usersLoading={users.isLoading}
        amenities={amenities.data ?? []}
        readOnly={!canManage}
        submitting={submitting}
        title={t("commercialListings.add")}
        submitLabel={t("common.create")}
        onSubmit={handleCreate}
        onImagesChange={() => qc.invalidateQueries({ queryKey: ["commercial-listings"] })}
        onCreateImagesDraftChange={setCreateImageDraft}
        onCreateDocumentsDraftChange={setCreateDocumentDraft}
        onAddPartner={() => setPartnerDialogOpen(true)}
        prefillOwnerName={prefillOwnerName}
        prefillMobile1={prefillMobile1}
        prefillMobile2={prefillMobile2}
      />

      <CommercialListingDialog
        open={!!selected}
        onOpenChange={(value) => {
          if (!value) setSelected(null);
        }}
        listing={listings.data?.find(l => l.id === selected?.id) || selected}
        partners={partners.data ?? []}
        partnersLoading={partners.isLoading}
        users={users.data ?? []}
        usersLoading={users.isLoading}
        amenities={amenities.data ?? []}
        readOnly={!canManage}
        submitting={submitting}
        title={canManage ? t("common.edit") : t("common.details")}
        submitLabel={canManage ? t("common.save") : t("common.close")}
        onSubmit={canManage ? handleUpdate : (e) => {
          e.preventDefault();
          setSelected(null);
        }}
        onImagesChange={() => qc.invalidateQueries({ queryKey: ["commercial-listings"] })}
        onAddUnit={() => setCreatingUnitFor(selected)}
        onImageZoom={(index) => {
          const listing = listings.data?.find(l => l.id === selected?.id) || selected;
          if (listing) openLightbox(listing, index);
        }}
        onAddPartner={() => setPartnerDialogOpen(true)}
      />

      <CommercialListingDialog
        open={!!creatingUnitFor}
        onOpenChange={(value) => {
          if (!value) setCreatingUnitFor(null);
        }}
        listing={unitInitialState}
        partners={partners.data ?? []}
        partnersLoading={partners.isLoading}
        users={users.data ?? []}
        usersLoading={users.isLoading}
        amenities={amenities.data ?? []}
        readOnly={!canManage}
        submitting={submitting}
        title={`${t("common.add")} ${t("common.unit")}`}
        submitLabel={t("common.create")}
        onSubmit={(e, publishing, contracts) => {
          handleCreate(e, publishing, contracts).then(() => setCreatingUnitFor(null));
        }}
        isUnit={true}
        onAddPartner={() => setPartnerDialogOpen(true)}
      />

      <PartnerDialog
        open={partnerDialogOpen}
        onOpenChange={setPartnerDialogOpen}
        partner={null}
        submitting={createPartnerMut.isPending}
        onSubmit={(vals) => createPartnerMut.mutate(vals)}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(value) => {
          if (!value) setDeleting(null);
        }}
        title={t("common.delete")}
        description={deleting?.ownerName || t("commercialListings.listing")}
        confirmLabel={t("common.delete")}
        destructive
        loading={deletingRecord}
        onConfirm={handleDelete}
      />

      {/* Lightbox */}
      {lightboxIndex !== null && lightboxImages.length > 0 && (
        <MediaLightbox
          images={lightboxImages}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onChange={setLightboxIndex}
        />
      )}
    </div>
  );
}

function CommercialListingDialog({
  open,
  onOpenChange,
  listing,
  partners,
  partnersLoading,
  users,
  usersLoading,
  amenities,
  readOnly,
  submitting,
  title,
  submitLabel,
  onSubmit,
  onAddUnit,
  onImagesChange,
  onCreateImagesDraftChange,
  onCreateDocumentsDraftChange,
  isUnit,
  onImageZoom,
  onAddPartner,
  prefillOwnerName = "",
  prefillMobile1 = "",
  prefillMobile2 = "",
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  listing: CommercialListing | null;
  partners: PartnerLookup[];
  partnersLoading: boolean;
  users: UserDto[];
  usersLoading: boolean;
  amenities: Amenity[];
  readOnly: boolean;
  submitting?: boolean;
  title: string;
  submitLabel: string;
  onSubmit: (e: React.FormEvent<HTMLFormElement>, publishing: PublishingState, contracts: BrokerageContractFormValue[]) => void | Promise<void>;
  onAddUnit?: () => void;
  onImagesChange?: () => void;
  onCreateImagesDraftChange?: (files: File[]) => void;
  onCreateDocumentsDraftChange?: (files: File[]) => void;
  isUnit?: boolean;
  onImageZoom?: (index: number) => void;
  onAddPartner?: () => void;
  prefillOwnerName?: string;
  prefillMobile1?: string;
  prefillMobile2?: string;
}) {
  const { t } = useTranslation();
  const dialogAuth = useAuth();
  const isAdmin = dialogAuth.hasRole("Admin");
  const [publishing, setPublishing] = useState<PublishingState>(() => buildPublishingState(listing));
  const [employee, setEmployee] = useState<string>(listing?.employee ?? "");
  const [listingCategory, setListingCategory] = useState<ListingCategoryValue>(normalizeListingCategory(listing?.listingCategory));
  const [propertyStatus, setPropertyStatus] = useState<string>(listing?.propertyStatus ?? STATUS_AVAILABLE);
  const [listingType, setListingType] = useState<ListingTypeValue>(normalizeListingType(listing?.listingType));
  const [paymentType, setPaymentType] = useState<string>(() => {
    const saved = listing?.paymentType ?? "";
    const options = normalizeListingType(listing?.listingType) === "Sale" ? SALE_PAYMENT_TYPES : RENTAL_PAYMENT_TYPES;
    return saved && saved !== "__other__" && !options.includes(saved) ? "__other__" : saved;
  });
  const [paymentTypeOther, setPaymentTypeOther] = useState<string>(() => {
    const saved = listing?.paymentType ?? "";
    const options = normalizeListingType(listing?.listingType) === "Sale" ? SALE_PAYMENT_TYPES : RENTAL_PAYMENT_TYPES;
    return saved && saved !== "__other__" && !options.includes(saved) ? saved : "";
  });
  const [propertyType, setPropertyType] = useState<string>(listing?.propertyType ?? "");
  const [dealThrough, setDealThrough] = useState<string>(listing?.dealThrough ?? DEAL_THROUGH_OWNER);
  const [hasKey, setHasKey] = useState<boolean>(Boolean(listing?.hasKey));
  const [keyHolder, setKeyHolder] = useState<string>(listing?.keyHolder ?? "");
  const [isOfficeListing, setIsOfficeListing] = useState<boolean>(Boolean(listing?.isOfficeListing));
  const [prefix, setPrefix] = useState<string>(listing?.prefix ?? "");
  const [prefixIsManual, setPrefixIsManual] = useState(false);
  const [brokerValues, setBrokerValues] = useState<string[]>(() => listing?.broker ?? []);
  const [publicVisible, setPublicVisible] = useState<boolean>(Boolean(listing?.publicVisible));
  const [selectedCity, setSelectedCity] = useState(listing?.city ?? "");
  const [parentId, setParentId] = useState<number | null>(listing?.parentId ?? null);
  const [coordinates, setCoordinates] = useState<string>(listing?.coordinates ?? "");
  const [resolvedCoordinates, setResolvedCoordinates] = useState<string | null>(listing?.resolvedCoordinates ?? null);
  const [resolvingCoordinates, setResolvingCoordinates] = useState(false);
  const [selectedAmenityIds, setSelectedAmenityIds] = useState<number[]>(() => listing?.amenities?.map(a => a.id) ?? []);
  const [contracts, setContracts] = useState<BrokerageContractFormValue[]>(() => {
    const initialContracts = listing?.brokerageContracts?.length ? listing?.brokerageContracts : [null];
    return initialContracts.map((contract) => (contract ? {
      id: makeContractId(),
      brokerageContract: contract.brokerageContract ?? "",
      licenseNumber: contract.licenseNumber ?? "",
      contractExpiry: contract.contractExpiry ?? "",
    } : emptyBrokerageContract()));
  });

  const partnerOptions = useMemo(() => partners
    .filter((partner) => partner.fullName.trim().length > 0)
    .sort((a, b) => a.fullName.localeCompare(b.fullName)), [partners]);

  const hasCurrentEmployeeInUsers = employee ? users.some((user) => user.username === employee) : true;

  const updateContract = useCallback((id: string, field: keyof Omit<BrokerageContractFormValue, "id">, value: string) => {
    setContracts((current) => current.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  }, []);

  const addContract = useCallback(() => {
    setContracts((current) => [...current, emptyBrokerageContract()]);
  }, []);

  const removeContract = useCallback((id: string) => {
    setContracts((current) => {
      if (current.length <= 1) return current;
      return current.filter((item) => item.id !== id);
    });
  }, []);

  useEffect(() => {
    if (open) {
      setPublishing(buildPublishingState(listing));
      setEmployee(listing?.employee ?? "");
      setListingCategory(normalizeListingCategory(listing?.listingCategory));
      setPropertyStatus(listing?.propertyStatus ?? STATUS_AVAILABLE);
      setListingType(normalizeListingType(listing?.listingType));
      const savedPayment = listing?.paymentType ?? "";
      const optionsForType = normalizeListingType(listing?.listingType) === "Sale" ? SALE_PAYMENT_TYPES : RENTAL_PAYMENT_TYPES;
      const paymentIsCustom = savedPayment && savedPayment !== "__other__" && !optionsForType.includes(savedPayment);
      setPaymentType(paymentIsCustom ? "__other__" : savedPayment);
      setPaymentTypeOther(paymentIsCustom ? savedPayment : "");
      setPropertyType(listing?.propertyType ?? "");
      setDealThrough(listing?.dealThrough ?? DEAL_THROUGH_OWNER);
      setHasKey(Boolean(listing?.hasKey));
      setKeyHolder(listing?.keyHolder ?? "");
      setIsOfficeListing(Boolean(listing?.isOfficeListing));
      setPrefix(listing?.prefix ?? "");
      setPrefixIsManual(false);
      setBrokerValues(listing?.broker ?? []);
      setPublicVisible(Boolean(listing?.publicVisible));
      setSelectedCity(listing?.city ?? "");
      setParentId(listing?.parentId ?? null);
      setCoordinates(listing?.coordinates ?? "");
      setResolvedCoordinates(listing?.resolvedCoordinates ?? null);
      setSelectedAmenityIds(listing?.amenities?.map(a => a.id) ?? []);
      setContracts(listing?.brokerageContracts?.length
        ? listing.brokerageContracts.map((contract) => ({
          id: makeContractId(),
          brokerageContract: contract.brokerageContract ?? "",
          licenseNumber: contract.licenseNumber ?? "",
          contractExpiry: contract.contractExpiry ?? "",
        }))
        : [emptyBrokerageContract()]);
    }
  }, [listing, open]);

  const handleResolveCoordinates = useCallback(async () => {
    const value = coordinates.trim();
    if (!value) return;
    setResolvingCoordinates(true);
    try {
      const result = await resolveMapCoordinates(value);
      setResolvedCoordinates(`${result.lat}, ${result.lng}`);
    } catch {
      toast.error(
        t("map.resolveFailed", {
          defaultValue: "Could not resolve this link. Paste coordinates instead.",
        }),
      );
    } finally {
      setResolvingCoordinates(false);
    }
  }, [coordinates, t]);

  return (
    <FormDialog
      key={`${listing?.id ?? "new"}-${open}`}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      submitLabel={submitLabel}
      submitting={submitting}
      size="lg"
      onSubmit={(e) => onSubmit(e, publishing, contracts)}
    >
      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {parentId && <input type="hidden" name="parentId" value={parentId} />}

          {!parentId && (
            <ListingSeriesField
              listingType={listingType}
              propertyType={propertyType}
              listingCategory={listingCategory}
              hasBroker={brokerValues.length > 0}
              currentPrefix={prefix}
              readOnly={readOnly}
              isNew={!listing}
              manualSelection={prefixIsManual}
              onSelect={(nextPrefix, nextIsOffice, nextIsManual) => {
                setPrefix(nextPrefix);
                setIsOfficeListing(nextIsOffice);
                setPrefixIsManual(nextIsManual);
              }}
            />
          )}
          <input type="hidden" name="prefix" value={!listing && !prefixIsManual ? "" : prefix} />
          <input type="hidden" name="isOfficeListing" value={String(isOfficeListing)} />

          <div className="space-y-2">
            <Label className="text-xs font-medium">{t("commercialListings.offerCode")}</Label>
            <div className="mt-1 flex items-center justify-between gap-2 rounded-md border-2 border-gold/30 bg-gold/5 px-3 py-2">
              <span className="text-sm font-bold tracking-wide text-foreground">
                {listing?.offerCode || "—"}
              </span>
              <span className="text-xs text-muted-foreground">{t("commercialListings.seriesGeneratedCode")}</span>
            </div>
          </div>

          <DateField id="contactDate" label={t("commercialListings.contactDate")} defaultValue={listing?.contactDate || todayLocal()} readOnly={readOnly} />
          <div className="space-y-2">
            <Label className="text-xs font-medium">{t("common.createdAt")}</Label>
            <div className="mt-1 rounded-md border border-border bg-muted/50 px-3 py-2 text-sm">
              {listing?.createdAt ? (
                <>
                  {new Date(listing.createdAt).toLocaleDateString("en-CA", {
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                  })}{" "}
                  {new Date(listing.createdAt).toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                    numberingSystem: "latn",
                  })}
                </>
              ) : "—"}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="propertyStatus" className="text-xs font-medium">{t("commercialListings.propertyStatus")}</Label>
            <Select value={propertyStatus} onValueChange={setPropertyStatus} disabled={readOnly}>
              <SelectTrigger id="propertyStatus" className="mt-1">
                <SelectValue placeholder={t("commercialListings.propertyStatus")} />
              </SelectTrigger>
              <SelectContent>
                {PROPERTY_STATUS_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{t(`commercialListingStatus.${statusKeyFromValue(option.value)}`)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input type="hidden" name="propertyStatus" value={propertyStatus} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="listingCategory" className="text-xs font-medium">{t("commercialListings.listingCategory")}</Label>
            <Select value={listingCategory} onValueChange={(v) => { setListingCategory(v as ListingCategoryValue); setPropertyType(""); }} disabled={readOnly}>
              <SelectTrigger id="listingCategory" className="mt-1">
                <SelectValue placeholder={t("commercialListings.listingCategory")} />
              </SelectTrigger>
              <SelectContent>
                {LISTING_CATEGORY_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{t(`listingCategory.${option.value}`)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input type="hidden" name="listingCategory" value={listingCategory} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="listingType" className="text-xs font-medium">{t("commercialListings.listingType")}</Label>
            <Select value={listingType} onValueChange={(v) => {
              const next = v as ListingTypeValue;
              setListingType(next);
              const validForType = next === "Sale" ? SALE_PAYMENT_TYPES : RENTAL_PAYMENT_TYPES;
              setPaymentType((current) => (current && (current === "__other__" || validForType.includes(current)) ? current : ""));
            }} disabled={readOnly}>
              <SelectTrigger id="listingType" className="mt-1">
                <SelectValue placeholder={t("commercialListings.listingType")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Rental">{t("listingType.Rental")}</SelectItem>
                <SelectItem value="Sale">{t("listingType.Sale")}</SelectItem>
              </SelectContent>
            </Select>
            <input type="hidden" name="listingType" value={listingType} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="employee" className="text-xs font-medium">{t("common.employee")}</Label>
            <Select
              value={employee || "none"}
              onValueChange={(value) => setEmployee(value === "none" ? "" : value)}
              disabled={readOnly || usersLoading}
            >
              <SelectTrigger id="employee" className="mt-1">
                <SelectValue placeholder={t("common.employee")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("common.notProvided")}</SelectItem>
                {users.map((user) => (
                  <SelectItem key={user.id} value={user.username}>
                    {user.fullName || user.username}
                  </SelectItem>
                ))}
                {employee && !hasCurrentEmployeeInUsers && <SelectItem value={employee}>{employee}</SelectItem>}
              </SelectContent>
            </Select>
            <input type="hidden" name="employee" value={employee} />
          </div>
          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <MultiComboboxField
                  id="broker"
                  label={t("commercialListings.broker")}
                  defaultValue={listing?.broker ?? null}
                  readOnly={readOnly}
                  options={partnerOptions.map((partner) => ({ value: partner.fullName, label: partner.fullName }))}
                  onValueChange={setBrokerValues}
                />
              </div>
              {isAdmin && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  onClick={onAddPartner}
                  title={t("common.add")}
                  disabled={readOnly}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <PublicVisibleCheckbox publicVisible={publicVisible} setPublicVisible={setPublicVisible} readOnly={readOnly} />
            <input type="hidden" name="publicVisible" value={String(publicVisible)} />
            <ListingShareControl listingId={listing?.id} readOnly={readOnly} />
          </div>
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="dealThrough" className="text-xs font-medium">{t("commercialListings.dealThrough")}</Label>
            <Select value={dealThrough} onValueChange={setDealThrough} disabled={readOnly}>
              <SelectTrigger id="dealThrough" className="mt-1">
                <SelectValue placeholder={t("commercialListings.dealThrough")} />
              </SelectTrigger>
              <SelectContent>
                {DEAL_THROUGH_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{t(option.labelKey)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input type="hidden" name="dealThrough" value={dealThrough} />
          </div>
          <TextField id="ownerName" label={t("commercialListings.ownerName")} defaultValue={listing?.ownerName ?? prefillOwnerName} readOnly={readOnly} />
          <PhoneField id="mobile1" label={t("commercialListings.mobile1")} defaultValue={listing?.mobile1 ?? prefillMobile1} readOnly={readOnly} />
          <PhoneField id="mobile2" label={t("commercialListings.mobile2")} defaultValue={listing?.mobile2 ?? prefillMobile2} readOnly={readOnly} />
          <ComboboxField
            id="nationality"
            label={t("common.nationality")}
            defaultValue={listing?.nationality ?? NATIONALITIES[0]}
            readOnly={readOnly}
            options={NATIONALITIES.map((n) => ({
              value: n,
              label: n,
            }))}
          />
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="propertyType" className="text-xs font-medium">
              {t("commercialListings.propertyType")} <span className="text-destructive">*</span>
            </Label>
            <Select value={propertyType} onValueChange={setPropertyType} disabled={readOnly}>
              <SelectTrigger id="propertyType" className="mt-1">
                <SelectValue placeholder={listingCategory ? t("common.choose") : t("commercialListings.chooseCategoryFirst")} />
              </SelectTrigger>
              <SelectContent>
                {getPropertyTypesByCategory(listingCategoryToArabic(listingCategory)).map((type) => (
                  <SelectItem key={type} value={type}>{type}</SelectItem>
                ))}
                {propertyType && !getPropertyTypesByCategory(listingCategoryToArabic(listingCategory)).includes(propertyType) && (
                  <SelectItem value={propertyType}>{propertyType}</SelectItem>
                )}
              </SelectContent>
            </Select>
            <input type="hidden" name="propertyType" value={propertyType} />
          </div>
          <TextField id="roomsCount" label={t("commercialListings.roomsCount")} defaultValue={listing?.roomsCount} readOnly={readOnly} type="number" min={0} />
          <TextField id="buildingAge" label={t("commercialListings.buildingAge")} defaultValue={listing?.buildingAge} readOnly={readOnly} type="number" min={0} />
          <TextField id="hasElevator" label={t("commercialListings.hasElevator")} defaultValue={listing?.hasElevator} readOnly={readOnly} />
          <TextField id="availableUnits" label={t("commercialListings.availableUnits")} defaultValue={listing?.availableUnits} readOnly={readOnly} type="number" min={0} />
          <TextField id="deedNumber" label={t("commercialListings.deedNumber")} defaultValue={listing?.deedNumber} readOnly={readOnly} />
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <ComboboxField
              id="city"
              label={t("common.city")}
              defaultValue={listing?.city ?? ""}
              readOnly={readOnly}
              options={CITIES.map((c) => ({ value: c, label: c }))}
              onValueChange={setSelectedCity}
            />
          </div>
          <div className="space-y-2">
            <MultiComboboxField
              key={selectedCity}
              id="district"
              label={t("common.district")}
              defaultValue={listing?.district ?? null}
              readOnly={readOnly}
              disabled={!selectedCity}
              options={
                selectedCity
                  ? getDistricts(selectedCity).map((d) => ({ value: d, label: d }))
                  : []
              }
            />
          </div>
          <TextField id="location" label={t("commercialListings.location")} defaultValue={listing?.location} readOnly={readOnly} />
          <div className="space-y-3 sm:col-span-2">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <TextField
                  id="coordinates"
                  label={t("commercialListings.coordinates")}
                  defaultValue={listing?.coordinates}
                  value={coordinates}
                  onChange={(value) => {
                    setCoordinates(value);
                    setResolvedCoordinates(null);
                  }}
                  readOnly={readOnly}
                />
              </div>
              {!readOnly && /^https?:\/\//i.test(coordinates.trim()) && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResolveCoordinates}
                  disabled={resolvingCoordinates}
                  className="gap-2"
                >
                  {resolvingCoordinates && <Loader2 className="h-4 w-4 animate-spin" />}
                  {resolvingCoordinates
                    ? t("map.resolving", { defaultValue: "Resolving…" })
                    : t("map.resolveLink", { defaultValue: "Resolve link" })}
                </Button>
              )}
            </div>
            <ListingLocationMap
              coordinates={coordinates}
              resolvedCoordinates={resolvedCoordinates}
            />
            {coordinates && (
              <Button
                asChild
                variant="outline"
                className="mt-4 w-full flex items-center justify-center gap-2"
              >
                <a
                  href={coordinates.startsWith("http") ? coordinates : `https://www.google.com/maps/search/?api=1&query=${coordinates}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MapPin className="h-4 w-4 text-gold" />
                  {t("common.openInGoogleMaps")}
                </a>
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextareaField id="adText1" label={t("commercialListings.adText1")} defaultValue={listing?.adText1} readOnly={readOnly} className="sm:col-span-2" />
          <TextareaField id="adText2" label={t("commercialListings.adText2")} defaultValue={listing?.adText2} readOnly={readOnly} className="sm:col-span-2" />
          <TextField id="rentAmount" label={listingType === "Sale" ? t("commercialListings.salePrice") : t("commercialListings.rentAmount")} defaultValue={listing?.rentAmount} readOnly={readOnly} type="number" min={0} />
          <div className="space-y-2">
            <Label htmlFor="paymentType" className="text-xs font-medium">{t("commercialListings.paymentType")}</Label>
            <input type="hidden" name="paymentType" value={paymentType === "__other__" ? (paymentTypeOther || "__other__") : paymentType} />
            <Select value={paymentType} onValueChange={setPaymentType} defaultValue={listing?.paymentType ?? ""} disabled={readOnly}>
              <SelectTrigger id="paymentType" className="mt-1">
                <SelectValue placeholder={t("commercialListings.paymentType")} />
              </SelectTrigger>
              <SelectContent>
                {(listingType === "Sale" ? SALE_PAYMENT_TYPES : RENTAL_PAYMENT_TYPES).map((p) => (
                  <SelectItem key={p} value={p}>{p}</SelectItem>
                ))}
                <SelectItem value="__other__">اخري</SelectItem>
              </SelectContent>
            </Select>
            {paymentType === "__other__" && (
              <Input
                value={paymentTypeOther}
                onChange={(e) => setPaymentTypeOther(e.target.value)}
                placeholder="اكتب نوع السداد"
                disabled={readOnly}
                className="mt-2"
              />
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-border bg-background px-3 py-3">
            <div className="flex items-center gap-3">
              <Checkbox id="hasKey" checked={hasKey} onCheckedChange={(checked) => {
                setHasKey(checked === true);
                if (!checked) setKeyHolder("");
              }} disabled={readOnly} />
              <div className="space-y-1">
                <Label htmlFor="hasKey" className="text-sm font-medium">{t("commercialListings.hasKey")}</Label>
              </div>
              <input type="hidden" name="hasKey" value={String(hasKey)} />
            </div>
            {hasKey && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="keyHolder" className="text-xs font-medium">{t("commercialListings.keyHolder")}</Label>
                  <Select value={keyHolder || "none"} onValueChange={(value) => setKeyHolder(value === "none" ? "" : value)} disabled={readOnly}>
                    <SelectTrigger id="keyHolder" className="mt-1">
                      <SelectValue placeholder={t("common.selectPartner")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t("common.notProvided")}</SelectItem>
                      <SelectItem value="مع المكتب">{t("commercialListings.keyWithOffice")}</SelectItem>
                      <SelectItem value="مع المالك">{t("commercialListings.keyWithOwner")}</SelectItem>
                      <SelectItem value="مع الحارس">{t("commercialListings.keyWithGuard")}</SelectItem>
                    </SelectContent>
                  </Select>
                  <input type="hidden" name="keyHolder" value={keyHolder} />
                </div>
                {keyHolder === "مع الحارس" && (
                  <PhoneField id="guardPhone" label={t("commercialListings.guardPhone")} defaultValue={listing?.guardPhone} readOnly={readOnly} />
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="flex items-center justify-between gap-3">
          <Label className="text-sm font-medium">{t("commercialListings.brokerageContracts")}</Label>
          {!readOnly && (
            <Button type="button" variant="outline" size="sm" onClick={addContract}>
              <Plus className="me-1 h-4 w-4" />
              {t("commercialListings.addBrokerageContract")}
            </Button>
          )}
        </div>
        <div className="space-y-4">
          {contracts.map((contract, index) => (
            <BrokerageContractRow key={contract.id} contract={contract} index={index} readOnly={readOnly} onChange={updateContract} onRemove={removeContract} t={t} />
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
        <Label className="text-sm font-medium">{t("commercialListings.publishingChannels")}</Label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PUBLISHING_CHANNELS.map((channel) => (
            <label key={channel.key} className="flex items-center gap-2 text-sm">
              <Checkbox checked={!!publishing[channel.key]} onCheckedChange={(checked) => { if (readOnly) return; setPublishing((prev) => ({ ...prev, [channel.key]: checked === true })); }} disabled={readOnly} />
              <span>{t(channel.labelKey)}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <Label className="text-sm font-medium">{t("nav.amenities", { defaultValue: "Amenities" })}</Label>
        {amenities.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {amenities
              .filter((amenity) => amenity.isSelectable || selectedAmenityIds.includes(amenity.id))
              .map((amenity) => (
                <label key={amenity.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={selectedAmenityIds.includes(amenity.id)}
                    onCheckedChange={(checked) => {
                      if (readOnly) return;
                      setSelectedAmenityIds((prev) =>
                        checked ? [...prev, amenity.id] : prev.filter((id) => id !== amenity.id)
                      );
                    }}
                    disabled={readOnly}
                  />
                  <span>{amenity.name}</span>
                </label>
              ))}
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">{t("common.noData", { defaultValue: "No amenities available" })}</div>
        )}
        <input type="hidden" name="amenityIds" value={selectedAmenityIds.join(",")} />
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <TextareaField id="notes" label={t("common.notes")} defaultValue={listing?.notes} readOnly={readOnly} />
      </div>

      {listing?.id ? (
        <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
          <CommercialListingImageManager
            listingId={listing.id}
            images={listing.images ?? []}
            onChange={onImagesChange ?? (() => { })}
            readOnly={readOnly}
            onImageZoom={onImageZoom}
          />
        </div>
      ) : !isUnit ? (
        <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
          <FileManager
            urls={[]}
            alt=""
            onDraftChange={(draft) => onCreateImagesDraftChange?.(draft.files)}
            readOnly={readOnly}
            accept="image/*,video/*"
            allowedKinds={["image", "video"]}
            title={t("common.images")}
          />
        </div>
      ) : null}

      {!isUnit && (
        <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
          <RecordDocuments
            recordType="listing"
            recordId={listing?.id}
            onDraftChange={onCreateDocumentsDraftChange}
            readOnly={readOnly}
          />
        </div>
      )}

      {listing?.id && (
        <ListingSeekerSuggestions listingId={listing.id} />
      )}

      {normalizePropertyType(listing?.propertyType) === "Building" && !isUnit && (
        <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
          <div className="flex items-center justify-between gap-3">
            <Label className="text-sm font-medium">{t("common.units", { defaultValue: "Units" })}</Label>
            {onAddUnit && !readOnly && (
              <Button type="button" variant="outline" size="sm" onClick={onAddUnit}>
                <Plus className="me-1 h-4 w-4" />
                {t("common.add")} {t("common.unit", { defaultValue: "Unit" })}
              </Button>
            )}
          </div>
          {(listing?.units?.length ?? 0) > 0 ? (
            <div className="space-y-3">
              {listing?.units?.map(u => (
                <div key={u.id} className="flex items-center justify-between rounded-md border bg-card p-3 shadow-sm">
                  <div>
                    <div className="text-sm font-bold tracking-wide">{u.offerCode || "-"}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {t(`propertyType.${u.propertyType}`)} &bull; {u.rentAmount ? `${u.rentAmount} SAR` : "-"} &bull; {u.propertyStatus}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center text-sm text-muted-foreground py-4">
              {t("common.noRecords", { defaultValue: "No records found" })}
            </div>
          )}
        </div>
      )}
    </FormDialog>
  );
}

function DateField({
  id,
  label,
  defaultValue,
  readOnly,
  className,
}: {
  id: string;
  label: string;
  defaultValue?: string | null;
  readOnly: boolean;
  className?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-xs font-medium">
        {label}
      </Label>

      <Input
        id={id}
        name={id}
        type="date"
        defaultValue={
          defaultValue ?? todayLocal()
        }
        readOnly={readOnly}
        disabled={readOnly}
        className={className ?? "mt-1 w-full [&::-webkit-calendar-picker-indicator]:ml-auto"}
      />
    </div>
  );
}


function TextField({
  id,
  label,
  defaultValue,
  value,
  onChange,
  readOnly,
  type = "text",
  min,
}: {
  id: string;
  label: string;
  defaultValue?: string | number | null;
  value?: string | number;
  onChange?: (value: string) => void;
  readOnly: boolean;
  type?: "text" | "number";
  min?: number;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-xs font-medium">
        {label}
      </Label>
      <Input
        id={id}
        name={id}
        type={type}
        min={min}
        defaultValue={value === undefined ? defaultValue ?? "" : undefined}
        value={value}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        readOnly={readOnly}
        disabled={readOnly}
        className="mt-1"
      />
    </div>
  );
}

function TextareaField({ id, label, defaultValue, readOnly, className }: { id: string; label: string; defaultValue?: string | null; readOnly: boolean; className?: string; }) {
  return (
    <div className={className ? `space-y-2 ${className}` : "space-y-2"}>
      <Label htmlFor={id} className="text-xs font-medium">{label}</Label>
      <Textarea id={id} name={id} defaultValue={defaultValue ?? ""} readOnly={readOnly} disabled={readOnly} rows={3} className="mt-1" />
    </div>
  );
}

function PublicVisibleCheckbox({ publicVisible, setPublicVisible, readOnly }: { publicVisible: boolean; setPublicVisible: (v: boolean) => void; readOnly: boolean; }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-background px-3 py-3">
      <Checkbox id="publicVisible" checked={publicVisible} onCheckedChange={(checked) => setPublicVisible(checked === true)} disabled={readOnly} />
      <div className="space-y-1">
        <Label htmlFor="publicVisible" className="text-sm font-medium">{t("commercialListings.publicVisible")}</Label>
      </div>
    </div>
  );
}

/**
 * Private share link for a listing.
 *
 * Anyone holding the link can open the listing on its public page, but the
 * listing stays out of the public index. Toggling it on mints a fresh token,
 * so a link that escaped can be retired by switching sharing off and on again.
 */
function ListingShareControl({ listingId, readOnly }: { listingId?: number; readOnly: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["listing-share", listingId],
    queryFn: () => fetchListingShare(listingId as number),
    enabled: !!listingId,
  });

  const token = data?.token ?? null;
  const shareUrl = token && listingId
    ? `${window.location.origin}/available-properties/${listingId}?token=${encodeURIComponent(token)}`
    : null;

  const setShare = (next: ListingShare) => {
    qc.setQueryData(["listing-share", listingId], next);
  };

  const toggleShare = async (next: boolean) => {
    if (!listingId) return;
    setBusy(true);
    try {
      if (next) {
        const res = await enableListingShare(listingId);
        setShare(res);
        toast.success(t("commercialListings.shareLinkCreated"));
      } else {
        await disableListingShare(listingId);
        setShare({ enabled: false, token: null });
        toast.success(t("commercialListings.shareLinkRevoked"));
      }
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, t));
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  if (!listingId) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-background px-3 py-3">
        <p className="text-sm font-medium">{t("commercialListings.privateShare")}</p>
        <p className="text-xs text-muted-foreground">{t("commercialListings.privateShareSaveFirst")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border border-border bg-background px-3 py-3">
      <div className="flex items-center gap-3">
        <Switch
          id="listingShare"
          checked={data?.enabled ?? false}
          onCheckedChange={(checked) => toggleShare(checked === true)}
          disabled={readOnly || busy || isLoading}
        />
        <div className="space-y-1">
          <Label htmlFor="listingShare" className="text-sm font-medium">
            {t("commercialListings.privateShare")}
          </Label>
          {!data?.enabled && (
            <p className="text-xs text-muted-foreground">{t("commercialListings.privateShareHint")}</p>
          )}
        </div>
      </div>

      {shareUrl && (
        <div className="flex items-center gap-2">
          <code
            dir="ltr"
            className="min-w-0 flex-1 truncate rounded-md bg-muted px-2 py-1.5 font-mono text-xs text-muted-foreground"
            title={shareUrl}
          >
            {shareUrl}
          </code>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 shrink-0 gap-1.5"
            onClick={copyLink}
            title={t("commercialListings.copyShareLink")}
            aria-label={t("commercialListings.copyShareLink")}
          >
            {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
            {t("commercialListings.copyShareLink")}
          </Button>
        </div>
      )}
    </div>
  );
}

function ListingSeriesField({
  listingType,
  propertyType,
  listingCategory,
  hasBroker,
  currentPrefix,
  readOnly,
  isNew,
  manualSelection,
  onSelect,
}: {
  listingType: string;
  propertyType: string;
  listingCategory: string;
  hasBroker: boolean;
  currentPrefix: string;
  readOnly: boolean;
  isNew: boolean;
  manualSelection: boolean;
  onSelect: (prefix: string, isOfficeListing: boolean, isManual: boolean) => void;
}) {
  const { t } = useTranslation();
  const [options, setOptions] = useState<ListingSeriesOption[]>([]);
  const [currentPrefixKnown, setCurrentPrefixKnown] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const lookupPrefix = isNew ? "" : currentPrefix;

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    fetchListingSeriesOptions({
      listingType,
      propertyType,
      listingCategory,
      hasBroker,
      currentPrefix: lookupPrefix || undefined,
    })
      .then((res) => {
        if (cancelled) return;
        setOptions(res.options);
        setCurrentPrefixKnown(res.currentPrefixKnown);
        setLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setOptions([]);
        setLoaded(true);
      });
    return () => { cancelled = true; };
  }, [listingType, propertyType, listingCategory, hasBroker, lookupPrefix]);

  // New listings follow the server suggestion directly in the dropdown until
  // the user picks a different series. An invalid manual pick (after changing
  // the listing type) falls back to the suggestion.
  useEffect(() => {
    if (!isNew || !loaded || options.length === 0) return;

    const currentValid = Boolean(currentPrefix) && options.some((o) => o.prefix === currentPrefix);
    if (manualSelection && currentValid) return;

    const target = options.find((o) => o.isDefault) ?? options[0];
    if (!target || target.prefix === currentPrefix) return;
    onSelect(target.prefix, target.isOfficeListing, false);
  }, [isNew, manualSelection, loaded, options, currentPrefix, onSelect]);

  // Existing listings adopt the server's suggestion only when the stored
  // series no longer applies to the current listing type. A prefix the server
  // does not recognise (e.g. "L" on lead-created listings) is left alone until
  // the user explicitly picks another series.
  useEffect(() => {
    if (isNew) return;
    if (!loaded || options.length === 0) return;
    if (currentPrefix && !currentPrefixKnown) return;

    const stillValid = options.some((o) => o.prefix === currentPrefix);
    if (stillValid) return;

    const target = options.find((o) => o.isDefault) ?? options[0];
    if (target) onSelect(target.prefix, target.isOfficeListing, false);
  }, [isNew, loaded, options, currentPrefix, currentPrefixKnown, onSelect]);

  // A prefix the server does not recognise is offered as-is so its current
  // value stays visible, while still allowing a switch to any real series.
  const displayOptions = useMemo<ListingSeriesOption[]>(() => {
    if (!currentPrefix || currentPrefixKnown) return options;
    if (options.some((o) => o.prefix === currentPrefix)) return options;
    return [
      {
        prefix: currentPrefix,
        listingType: "",
        isOfficeListing: false,
        labelKey: "commercialListings.seriesOwnerSubmitted",
        isDefault: false,
      },
      ...options,
    ];
  }, [options, currentPrefix, currentPrefixKnown]);

  const suggestedOption = options.find((o) => o.isDefault) ?? options[0];

  return (
    <div className="space-y-2">
      <Label htmlFor="prefix" className="text-xs font-medium">{t("commercialListings.seriesLabel")}</Label>
      <Select
        value={currentPrefix || undefined}
        onValueChange={(v) => {
          const picked = displayOptions.find((o) => o.prefix === v);
          if (!picked) return;
          const keepAutomatic = isNew && suggestedOption?.prefix === picked.prefix;
          onSelect(picked.prefix, picked.isOfficeListing, !keepAutomatic);
        }}
        disabled={readOnly || !loaded}
      >
        <SelectTrigger id="prefix" className="mt-1">
          <SelectValue placeholder={t("commercialListings.seriesLabel")} />
        </SelectTrigger>
        <SelectContent>
          {displayOptions.map((option) => (
            <SelectItem key={option.prefix} value={option.prefix}>
              {option.prefix} — {t(option.labelKey)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">{t("commercialListings.seriesHint")}</p>
    </div>
  );
}

const BrokerageContractRow = memo(function BrokerageContractRow({ contract, index, readOnly, onChange, onRemove, t }: { contract: BrokerageContractFormValue; index: number; readOnly: boolean; onChange: (id: string, field: keyof Omit<BrokerageContractFormValue, "id">, value: string) => void; onRemove: (id: string) => void; t: (key: string) => string; }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-muted-foreground">{t("commercialListings.brokerageContracts")} {index + 1}</span>
        {!readOnly && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onRemove(contract.id)}>
            <X className="me-1 h-4 w-4" />
            {t("common.delete")}
          </Button>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor={`brokerageContract-${contract.id}`} className="text-xs font-medium">{t("commercialListings.brokerageContract")}</Label>
          <Input id={`brokerageContract-${contract.id}`} value={contract.brokerageContract} onChange={(event) => onChange(contract.id, "brokerageContract", event.target.value)} readOnly={readOnly} disabled={readOnly} className="mt-1" />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`licenseNumber-${contract.id}`} className="text-xs font-medium">{t("commercialListings.licenseNumber")}</Label>
          <Input id={`licenseNumber-${contract.id}`} value={contract.licenseNumber} onChange={(event) => onChange(contract.id, "licenseNumber", event.target.value)} readOnly={readOnly} disabled={readOnly} className="mt-1" />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`contractExpiry-${contract.id}`} className="text-xs font-medium">{t("commercialListings.contractExpiry")}</Label>
          <Input id={`contractExpiry-${contract.id}`} value={contract.contractExpiry} onChange={(event) => onChange(contract.id, "contractExpiry", event.target.value)} readOnly={readOnly} disabled={readOnly} className="mt-1" />
        </div>
      </div>
    </div>
  );
});

function ListingSeekerSuggestions({ listingId }: { listingId: number }) {
  const { t } = useTranslation();
  const suggestionsQuery = useQuery({
    queryKey: ["listing-seeker-suggestions", listingId],
    queryFn: () => api<SeekerSuggestion[]>(`/api/commercial-listings/${listingId}/seeker-suggestions?limit=30`),
    enabled: !!listingId,
  });

  const suggestions = suggestionsQuery.data;

  const {
    visible: visibleSuggestions,
    reserve: reserveSuggestions,
    shuffle: shuffleSuggestion,
    switchedIndex,
  } = useSuggestionShuffle<SeekerSuggestion>(suggestions);

  return (
    <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">
            {t("common.matchingSeekers", { defaultValue: "الطلبات المطابقة" })}
          </p>
          <p className="text-xs text-muted-foreground">{t("common.autoMatched", { defaultValue: "Auto matched" })}</p>
        </div>
        <Badge variant="outline" className="gap-1">
          <Sparkles className="h-3.5 w-3.5" />
          {suggestions?.length ?? 0}
        </Badge>
      </div>

      {suggestionsQuery.isLoading ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {t("common.loading")}
        </div>
      ) : suggestionsQuery.error ? (
        <div className="rounded-lg border border-dashed border-destructive/40 px-4 py-6 text-center text-sm text-destructive">
          {t("common.error")}
        </div>
      ) : visibleSuggestions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {t("common.noData", { defaultValue: "لا توجد طلبات مقترحة" })}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleSuggestions.map((seeker, index) => (
            <div
              key={seeker.id}
              className={cn(
                "overflow-hidden rounded-xl border border-border bg-card p-3 shadow-sm",
                switchedIndex === index && "animate-suggestion-switch",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-muted-foreground font-medium">
                      <Sparkles className="h-3 w-3" />
                      {t("common.match")} {seeker.score}%
                    </span>
                    {seeker.serialNumber && (
                      <span className="font-mono text-muted-foreground">#{seeker.serialNumber}</span>
                    )}
                    {switchedIndex === index && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary animate-fade-in">
                        <Shuffle className="h-3 w-3" />
                        {t("common.switchedSuggestion")}
                      </span>
                    )}
                  </div>
                  <div className="font-medium text-sm truncate flex items-center gap-1.5 mt-1">
                    <User className="h-4 w-4 text-gold shrink-0" />
                    <span>{seeker.fullName || seeker.mobile || t("common.notProvided")}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {(seeker.city || seeker.preferredLocation) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {[seeker.city, seeker.preferredLocation, Array.isArray(seeker.district) ? seeker.district.join(", ") : ""].filter(Boolean).join(" - ")}
                      </span>
                    )}
                    {seeker.maxBudget && (
                      <span>&bull; {t("common.maxBudget")}: {seeker.maxBudget}</span>
                    )}
                    {seeker.roomCount != null && (
                      <span>&bull; {t("residentialSeekers.roomCount")}: {seeker.roomCount}</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  <Badge variant="outline">
                    {seeker.listingType ? t(`listingType.${seeker.listingType}`, { defaultValue: seeker.listingType }) : "-"}
                  </Badge>
                  <Button asChild size="sm" variant="ghost" className="h-7 text-xs">
                    <Link to="/app/residential-seekers" search={(prev: any) => ({ ...prev, selected: seeker.id })}>
                      {t("common.view")}
                    </Link>
                  </Button>
                  {reserveSuggestions.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className={cn(
                        "h-7 w-7 p-0",
                        switchedIndex === index && "animate-suggestion-sweep",
                      )}
                      title={t("common.shuffleSuggestion")}
                      aria-label={t("common.shuffleSuggestion")}
                      onClick={() => shuffleSuggestion(index)}
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}