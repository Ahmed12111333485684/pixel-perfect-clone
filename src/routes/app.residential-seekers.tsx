import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  api,
  resolveApiAssetUrl,
  createPartner,
  fetchContributorsLookup,
  uploadRecordDocument,
  type ResidentialSeeker,
  type RequestPropertySuggestion,
  type ContributorLookup,
  fetchPartnersLookup,
  type UserDto,
  type Partner,
  ApiError,
} from "@/lib/api";
import { getFriendlyErrorMessage } from "@/lib/errorUtils";
import { syncCreated, syncUpdated, syncRemoved } from "@/lib/queryCache";
import { PartnerDialog } from "@/components/partners/PartnerDialog";
import { CONTRIBUTOR_CATEGORIES } from "@/lib/contributors";
import { useAuth } from "@/lib/auth";
import { todayLocal, todayLocalDdMmYyyy, formatDateTime12h, formatNumber } from "@/lib/format";
import { exportToExcel, type ExcelColumn } from "@/lib/excelExport";
import { usePageSize } from "@/hooks/use-page-size";
import { useViewMode } from "@/hooks/use-view-mode";
import { useFilterLock } from "@/hooks/use-filter-lock";
import { useSuggestionShuffle } from "@/hooks/use-suggestion-shuffle";
import { PageSizeSelect } from "@/components/PageSizeSelect";
import {
  PROPERTY_CATEGORIES,
  getPropertyTypesByCategory,
  getPropertyTypeFilterOptions,
  matchesPropertyType,
  localizePropertyType,
} from "@/lib/property-types";
import { NATIONALITIES } from "@/lib/nationalities";
import { PAYMENT_TYPES, RENTAL_PAYMENT_TYPES } from "@/lib/payment-types";
import { PageHeader, StatusBadge } from "@/components/PageHeader";
import { DataTable, type Column } from "@/components/DataTable";
import { FormDialog, ConfirmDialog } from "@/components/FormDialog";
import { RecordDocuments } from "@/components/RecordDocuments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Building2, Copy, MapPin, Plus, Sparkles, LayoutGrid, List, Shuffle, Download, Loader2 } from "lucide-react";
import { RiyalIcon } from "@/components/icons/RiyalIcon";
import { toast } from "sonner";
import { ComboboxField } from "@/components/form/ComboboxField";
import { MultiComboboxField } from "@/components/form/MultiComboboxField";
import { cn } from "@/lib/utils";
import { PhoneField } from "@/components/form/PhoneField";
import { CITIES, getDistricts } from "@/lib/locations";
import { FilterBar } from "@/components/search/FilterBar";
import { QuickFilterBar } from "@/components/search/QuickFilterBar";
import {
  useUrlSearchState,
  matchesTextOrPhoneQuery,
  normalizeForSearch,
  parseAmount,
} from "@/lib/search";
import { toAsciiDigits } from "@/lib/digits";
import { buildSeekerCopyText } from "@/lib/seekerCopy";

export const Route = createFileRoute("/app/residential-seekers")({
  validateSearch: (search: Record<string, unknown>) => ({
    selected: search.selected ? Number(search.selected) : undefined,
    q: typeof search.q === "string" ? search.q : "",
    minBudget: typeof search.minBudget === "string" ? search.minBudget : "",
    maxBudget: typeof search.maxBudget === "string" ? search.maxBudget : "",
    status: typeof search.status === "string" && search.status ? search.status : "all",
    listingType:
      typeof search.listingType === "string" && search.listingType ? search.listingType : "all",
    requestCategory:
      typeof search.requestCategory === "string" && search.requestCategory
        ? search.requestCategory
        : "all",
    propertyType:
      typeof search.propertyType === "string" && search.propertyType
        ? search.propertyType
        : "all",
    roomCount:
      typeof search.roomCount === "string" && search.roomCount
        ? search.roomCount
        : "all",
    city: typeof search.city === "string" ? search.city : "",
    district: typeof search.district === "string" ? search.district : "",
    attention:
      typeof search.attention === "string" && search.attention === "urgent" ? "urgent" : "all",
    employee: typeof search.employee === "string" ? search.employee : "",
    page: typeof search.page === "number" && search.page > 0 ? search.page : 1,
    sortBy: typeof search.sortBy === "string" ? search.sortBy : "createdAt",
    sortDir: search.sortDir === "asc" ? "asc" : "desc",
    create: typeof search.create === "string" ? search.create : "",
    prefillFullName: typeof search.prefillFullName === "string" ? search.prefillFullName : "",
    prefillMobile: typeof search.prefillMobile === "string" ? search.prefillMobile : "",
    prefillMobile2:
      typeof search.prefillMobile2 === "string" ? search.prefillMobile2 : "",
    source: typeof search.source === "string" ? search.source : "",
  }),
  component: ResidentialSeekersPage,
});

interface ResidentialSeekersSearchResult {
  total: number;
  page: number;
  pageSize: number;
  items: ResidentialSeeker[];
}

const STATUS_DONE = "تم";
const STATUS_NOT_DONE = "لم يتم";

// Values of the "listing type" and "category" facets. The quick shortcut
// buttons and the facets share them, so a shortcut can never drift from what
// it filters.
const SEEKER_LISTING_TYPE_RENTAL = "Rental";
const SEEKER_LISTING_TYPE_SALE = "Sale";
const SEEKER_LISTING_TYPE_OTHER = "Other";
const REQUEST_CATEGORY_RESIDENTIAL = "سكني";
const REQUEST_CATEGORY_COMMERCIAL = "تجاري";
const FILTER_ALL = "all";

/**
 * Spellings of the listing type that mean the same thing. Older records were
 * imported with the Arabic spelling ("ايجار" / "بيع") while the form stores the
 * English one ("Rental" / "Sale"), so a filter has to accept both.
 */
const SEEKER_LISTING_TYPE_ALIASES: Record<string, string[]> = {
  [SEEKER_LISTING_TYPE_RENTAL]: [SEEKER_LISTING_TYPE_RENTAL, "ايجار", "إيجار"],
  [SEEKER_LISTING_TYPE_SALE]: [SEEKER_LISTING_TYPE_SALE, "بيع"],
  [SEEKER_LISTING_TYPE_OTHER]: [SEEKER_LISTING_TYPE_OTHER, "اخرى", "أخرى"],
};

function matchesListingType(value: string | null | undefined, selected: string): boolean {
  if (!selected || selected === FILTER_ALL) return true;
  const aliases = SEEKER_LISTING_TYPE_ALIASES[selected];
  const normalized = normalizeForSearch(value);
  if (!aliases) return normalized === normalizeForSearch(selected);
  return aliases.some((alias) => normalizeForSearch(alias) === normalized);
}

type InspectionAttention = "overdue" | "today" | null;

function inspectionAttentionLevel(r: ResidentialSeeker): InspectionAttention {
  if (normalizeValue(r.status) === STATUS_DONE) return null;
  const date = normalizeValue(r.inspectionDate);
  if (!date) return null;
  const today = todayLocal();
  if (date < today) return "overdue";
  if (date === today) return "today";
  return null;
}

function daysLate(date: string): number {
  const [fy, fm, fd] = date.split("-").map(Number);
  const [ty, tm, td] = todayLocal().split("-").map(Number);
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.max(1, Math.round((b - a) / 86400000));
}

function attentionCardClass(level: InspectionAttention): string {
  if (level === "overdue") return "border-destructive/50 bg-destructive/5";
  if (level === "today") return "border-warning/60 bg-warning/5";
  return "";
}

function attentionRowClass(level: InspectionAttention): string {
  if (level === "overdue") return "bg-destructive/5";
  if (level === "today") return "bg-warning/5";
  return "";
}

const EMPTY_SELECT_VALUE = "__none__";

const RESIDENTIAL_FIELDS = [
  "serialNumber",
  "requestDate",
  "reviewDate",
  "inspectionDate",
  "status",
  "employee",
  "receiver",
  "sourceChannel",
  "listingType",
  "propertyType",
  "contributorId",
  "fullName",
  "nationalId",
  "mobile",
  "mobile2",
  "nationality",
  "profession",
  "familyCount",
  "roomCount",
  "requestDescription",
  "maxBudget",
  "paymentType",
  "preferredLocation",
  "city",
  "district",
  "notes",
  "requestCategory",
  "activity",
  "requiredSpace",
] as const;

type ResidentialFieldKey = (typeof RESIDENTIAL_FIELDS)[number];

function normalizeValue(value: string | string[] | null | undefined) {
  if (Array.isArray(value)) return JSON.stringify(value);
  return (value ?? "").trim();
}

function toSourceChannelArray(value: string | string[] | null | undefined): string[] | null {
  if (Array.isArray(value)) return value.length ? value : null;
  if (typeof value === "string" && value.trim()) return [value];
  return null;
}

function readFieldValue(fd: FormData, key: string) {
  return String(fd.get(key) ?? "").trim();
}

function buildResidentialPayload(fd: FormData, original?: ResidentialSeeker | null) {
  const payload: Record<string, unknown> = {};

  RESIDENTIAL_FIELDS.forEach((key) => {
    let value: string | null = readFieldValue(fd, key);
    if (value === EMPTY_SELECT_VALUE) value = "";
    const originalValue = original?.[key as ResidentialFieldKey];
    const numericFields = ["roomCount", "familyCount", "maxBudget", "requiredSpace"];
    const unchanged =
      original &&
      (numericFields.includes(key)
        ? value === String(originalValue ?? "")
        : value === normalizeValue(originalValue as string | string[] | null | undefined));
    if (original && unchanged) return;
    if (key === "serialNumber" && value === "") return;
    if (numericFields.includes(key) && value === "") value = original ? "" : null;
    if (key === "contributorId") {
      payload[key] = value || null;
      return;
    }
    payload[key] = value;
  });

  const districtRaw = fd.get("district");
  if (districtRaw) {
    try {
      payload.district = JSON.parse(String(districtRaw));
    } catch {
      payload.district = [String(districtRaw)];
    }
  }

  const sourceChannelRaw = fd.get("sourceChannel");
  if (sourceChannelRaw) {
    try {
      payload.sourceChannel = JSON.parse(String(sourceChannelRaw));
    } catch {
      payload.sourceChannel = [String(sourceChannelRaw)];
    }
  }

  return payload;
}

function truncateText(value: string, max: number) {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(0, max - 1))}…`;
}

const RESIDENTIAL_SEEKER_FILTER_DEFAULTS = {
  selected: undefined as number | undefined,
  q: "",
  minBudget: "",
  maxBudget: "",
  status: "all",
  listingType: "all",
  requestCategory: "all",
  propertyType: "all",
  roomCount: "all",
  city: "",
  district: "",
  attention: "all",
  employee: "",
  page: 1,
  sortBy: "createdAt",
  sortDir: "desc" as "asc" | "desc",
};

function ResidentialSeekersPage() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const qc = useQueryClient();

  const [urlState, setUrlState] = useUrlSearchState(Route, RESIDENTIAL_SEEKER_FILTER_DEFAULTS);
  const { locked: filtersLocked, toggle: toggleFiltersLock } = useFilterLock(
    Route,
    RESIDENTIAL_SEEKER_FILTER_DEFAULTS,
    "residential-seekers",
  );
  const { q, minBudget, maxBudget, status, listingType, requestCategory, propertyType, roomCount, city, district, attention, employee, page, sortBy, sortDir } =
    urlState;
  const { create: createFromClient, prefillFullName, prefillMobile, prefillMobile2, source: returnTo } =
    Route.useSearch();
  const returnToRef = useRef(returnTo);
  if (createFromClient === "true" && returnTo) {
    returnToRef.current = returnTo;
  }
  const [pageSize, setPageSize] = usePageSize();
  const [exporting, setExporting] = useState(false);
  // --- debounced search ---
  const [inputQ, setInputQ] = useState(q);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoOpenRef = useRef(false);
  useEffect(() => { setInputQ(q); }, [q]);
  const setInputQDebounced = (value: string) => {
    setInputQ(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setUrlState({ q: value, page: 1 }), 250);
  };
  // -------------------------
  // Auto-open create dialog when navigated from clients page with ?create=true
  useEffect(() => {
    if (createFromClient !== "true" || autoOpenRef.current) return;
    autoOpenRef.current = true;
    setCreating(true);
    // Clear create/prefill/source params so a refresh doesn't reopen the dialog
    navigate({
      search: (prev) => {
        const { create: _, prefillFullName: _2, prefillMobile: _3, prefillMobile2: _4, source: _5, ...rest } = prev;
        return rest;
      },
      replace: true,
    });
  }, [createFromClient]);
  const deferredInputQ = useDeferredValue(inputQ);
  const setStatus = (value: string) => setUrlState({ status: value, page: 1 });
  const setListingType = (value: string) => setUrlState({ listingType: value, page: 1 });
  const setPropertyTypeFilter = (value: string) => setUrlState({ propertyType: value, page: 1 });
  // The property type options follow the category, so a type that no longer
  // belongs to the chosen category is cleared instead of matching nothing.
  const setRequestCategory = (value: string) => {
    const options = getPropertyTypeFilterOptions(value);
    setUrlState({
      requestCategory: value,
      propertyType:
        propertyType !== "all" && !options.includes(propertyType) ? "all" : propertyType,
      page: 1,
    });
  };
  const setRoomCount = (value: string) => setUrlState({ roomCount: value, page: 1 });
  const setCity = (value: string) => setUrlState({ city: value, district: "", page: 1 });
  const setDistrict = (value: string) => setUrlState({ district: value, page: 1 });
  const setAttention = (value: string) => setUrlState({ attention: value, page: 1 });
  const setEmployee = (value: string) => setUrlState({ employee: value, page: 1 });
  const setMinBudget = (value: string) => setUrlState({ minBudget: value, page: 1 });
  const setMaxBudget = (value: string) => setUrlState({ maxBudget: value, page: 1 });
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
  };
  const [creating, setCreating] = useState(false);
  const [createDocumentDraft, setCreateDocumentDraft] = useState<File[]>([]);
  const [selected, setSelected] = useState<ResidentialSeeker | null>(null);
  const [deleting, setDeleting] = useState<ResidentialSeeker | null>(null);
  const [copiedSeekerText, setCopiedSeekerText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState(false);
  const [partnerDialogOpen, setPartnerDialogOpen] = useState(false);
  const [partnerToSelect, setPartnerToSelect] = useState<string | null>(null);
  const [contributorDialogOpen, setContributorDialogOpen] = useState(false);
  const [contributorDialogCategory, setContributorDialogCategory] = useState("");
  const [contributorToSelect, setContributorToSelect] = useState<{
    id: string;
    category: string;
    name: string;
  } | null>(null);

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
      isContributor?: boolean;
      contributorCategory?: string;
      activity?: string;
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
      formData.append("isContributor", String(!!vals.isContributor));
      if (vals.contributorCategory)
        formData.append("contributorCategory", vals.contributorCategory);
      if (vals.activity) formData.append("activity", vals.activity);
      if (vals.photo) formData.append("photo", vals.photo);
      return await createPartner(formData);
    },
    onSuccess: async (created, vals) => {
      qc.invalidateQueries({ queryKey: ["partners"] });
      qc.invalidateQueries({ queryKey: ["partners", "lookup"] });
      qc.invalidateQueries({ queryKey: ["contributors"] });
      toast.success(t("common.success"));
      if (vals.isContributor) {
        setContributorDialogOpen(false);
        const name = (created?.fullName || vals.fullName).trim();
        const category = created?.contributorCategory || vals.contributorCategory || "";
        if (!name || !category) return;
        let id: string | undefined = created?.id;
        if (!id) {
          try {
            const entries = await qc.fetchQuery<ContributorLookup[]>({
              queryKey: ["contributors", "lookup", category],
              queryFn: () => fetchContributorsLookup(category),
            });
            id = entries.find((item) => item.name.trim() === name)?.id;
          } catch {
            id = undefined;
          }
        }
        if (!id) return;
        const lookupEntry: ContributorLookup = {
          id,
          name,
          category,
          contributorType: created?.partnerType || vals.partnerType || "فرد",
        };
        qc.setQueryData<ContributorLookup[]>(["contributors", "lookup", category], (prev) => {
          const rest = (prev ?? []).filter((item) => item.id !== id);
          return [...rest, lookupEntry].sort((a, b) => a.name.localeCompare(b.name));
        });
        setContributorToSelect({ id, category, name });
      } else {
        setPartnerDialogOpen(false);
        const createdName = vals.fullName.trim();
        if (createdName) setPartnerToSelect(createdName);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const [viewMode, setViewMode] = useViewMode("residential-seekers", auth.user?.username);

  const hasAccess =
    auth.hasRole("Admin") ||
    auth.isPartner ||
    auth.user?.screenPermissions.includes("/app/residential-seekers");
  const canManage = auth.isStaff || auth.isPartner;
  const isAdmin = auth.hasRole("Admin");
  const canAddContributor = auth.isStaff;

  const openContributorDialog = (category: string) => {
    setContributorDialogCategory(category);
    setContributorDialogOpen(true);
  };

  // Fetch all seekers (paginated client-side) so we can filter locally on every facet.
  const seekers = useQuery<ResidentialSeeker[]>({
    queryKey: ["residential-seekers", "all"],
    queryFn: async () => {
      const fetchPage = (pageNumber: number) =>
        api<ResidentialSeekersSearchResult>("/residential-seekers", {
          query: { page: pageNumber, pageSize: 100 },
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

  const { selected: selectedId } = Route.useSearch();
  const navigate = useNavigate();
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (!selectedId || autoOpenedRef.current || !seekers.data) return;
    const match = seekers.data.find((r) => r.id === selectedId);
    if (match) {
      autoOpenedRef.current = true;
      setSelected(match);
      navigate({
        search: ((prev: Record<string, unknown>) => ({ ...prev, selected: undefined })) as any,
        replace: true,
      });
      requestAnimationFrame(() => {
        document.querySelector(`[data-seeker-id="${match.id}"]`)?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      });
    }
  }, [selectedId, seekers.data, navigate]);

  const suggestionsQuery = useQuery({
    queryKey: ["residential-seeker-suggestions", selected?.id],
    queryFn: () =>
      api<RequestPropertySuggestion[]>(
        `/api/residential-seekers/${selected?.id}/property-suggestions?limit=30`,
      ),
    enabled: !!selected?.id,
  });

  const users = useQuery({
    queryKey: ["users", "lookup"],
    queryFn: () => api<UserDto[]>("/users/lookup"),
    enabled: hasAccess,
  });

  const handleReset = () => {
    setInputQ("");
    setUrlState({ q: "", minBudget: "", maxBudget: "", status: "all", listingType: "all", requestCategory: "all", propertyType: "all", roomCount: "all", city: "", district: "", attention: "all", employee: "", page: 1 });
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData(e.currentTarget);
      const payload = buildResidentialPayload(fd);
      const saved = await api<ResidentialSeeker>("/residential-seekers", { method: "POST", body: payload });

      const failed: string[] = [];
      for (const file of createDocumentDraft) {
        try {
          await uploadRecordDocument("residential-seeker", saved.id, file);
        } catch {
          failed.push(file.name);
        }
      }

      setCreateDocumentDraft([]);
      setCreating(false);
      syncCreated(qc, "residential-seekers", saved);

      if (failed.length > 0) {
        toast.error(`${t("common.documentsUploadFailed")}: ${failed.join(", ")}`);
      } else {
        toast.success(t("common.created"));
      }
      if (returnToRef.current) {
        window.location.href = returnToRef.current;
      }
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, t));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    try {
      const fd = new FormData(e.currentTarget);
      const payload = buildResidentialPayload(fd, selected);
      if (Object.keys(payload).length === 0) {
        setSelected(null);
        return;
      }
      const saved = await api<ResidentialSeeker>(`/api/residential-seekers/${selected.id}`, {
        method: "PUT",
        body: payload,
      });
      toast.success(t("common.updated"));
      setSelected(null);
      syncUpdated(qc, "residential-seekers", saved);
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, t));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeletingRecord(true);
    try {
      await api(`/api/residential-seekers/${deleting.id}`, { method: "DELETE" });
      toast.success(t("common.deleted"));
      setDeleting(null);
      syncRemoved(qc, "residential-seekers", deleting.id);
    } catch (e) {
      toast.error(getFriendlyErrorMessage(e, t));
    } finally {
      setDeletingRecord(false);
    }
  };

  const statusTone = (value?: string | null) => {
    const normalized = normalizeValue(value);
    if (normalized === STATUS_DONE) return "success" as const;
    if (normalized === STATUS_NOT_DONE) return "warning" as const;
    return "neutral" as const;
  };

  const statusLabel = (value?: string | null) => {
    const normalized = normalizeValue(value);
    if (!normalized) return t("common.notProvided");
    if (normalized === STATUS_DONE) return t("residentialSeekers.statusDone");
    if (normalized === STATUS_NOT_DONE) return t("residentialSeekers.statusNotDone");
    return value ?? t("common.notProvided");
  };

  const maxBudgetLabelFor = (value?: string | null) =>
    normalizeValue(value).toLowerCase() === "rental"
      ? t("residentialSeekers.maxRentalBudget")
      : t("residentialSeekers.maxBudget");

  const inspectionBadge = (r: ResidentialSeeker) => {
    const level = inspectionAttentionLevel(r);
    if (level === "overdue") {
      return (
        <StatusBadge tone="destructive">
          {t("residentialSeekers.reviewOverdueDays", { count: daysLate(r.inspectionDate!) })}
        </StatusBadge>
      );
    }
    if (level === "today") {
      return <StatusBadge tone="warning">{t("residentialSeekers.reviewToday")}</StatusBadge>;
    }
    return null;
  };

  const requestCategoryLabel = (value?: string | null) =>
    value === REQUEST_CATEGORY_RESIDENTIAL
      ? t("listingCategory.Residential")
      : value === REQUEST_CATEGORY_COMMERCIAL
        ? t("listingCategory.Commercial")
        : value || t("common.notProvided");

  const compactJoin = (values: Array<string | null | undefined>, separator = " - ") =>
    values.map((value) => value?.trim()).filter(Boolean).join(separator);

  const compactLocationLabel = (seeker: ResidentialSeeker) =>
    compactJoin([
      Array.isArray(seeker.district) ? seeker.district.join(" - ") : seeker.district,
      seeker.city,
    ]);

  const employeeNameByUsername = new Map(
    (users.data ?? []).map((user) => [user.username, user.fullName || user.username]),
  );

  const employeeLabel = (value?: string | null) =>
    value ? employeeNameByUsername.get(value) ?? value : t("common.notProvided");

  const columns: Column<ResidentialSeeker>[] = [
    {
      key: "serialNumber",
      header: t("common.code"),
      cell: (r) => (
        <span className="font-mono font-medium">{r.serialNumber || t("common.notProvided")}</span>
      ),
    },
    {
      key: "requestDate",
      header: t("common.date"),
      cell: (r) => r.requestDate || t("common.notProvided"),
      sortable: true,
    },
    {
      key: "requestCategory",
      header: t("common.category"),
      cell: (r) => requestCategoryLabel(r.requestCategory),
    },
    {
      key: "status",
      header: t("residentialSeekers.status"),
      cell: (r) => <StatusBadge tone={statusTone(r.status)}>{statusLabel(r.status)}</StatusBadge>,
      sortable: true,
    },
    {
      key: "sourceChannel",
      header: t("residentialSeekers.sourceChannel"),
      cell: (r) => (toSourceChannelArray(r.sourceChannel) ?? []).join(" - ") || t("common.notProvided"),
    },
    {
      key: "fullName",
      header: t("common.clientName"),
      cell: (r) => <span className="font-medium">{r.fullName || t("common.notProvided")}</span>,
      sortable: true,
    },
    {
      key: "requestDescription",
      header: t("common.details"),
      cell: (r) =>
        r.requestDescription ? (
          <span className="block max-w-[260px] truncate" title={r.requestDescription}>
            {truncateText(r.requestDescription, 80)}
          </span>
        ) : (
          t("common.notProvided")
        ),
    },
    {
      key: "mobile",
      header: t("common.phoneNumber"),
      cell: (r) => r.mobile || r.mobile2 || t("common.notProvided"),
    },
    {
      key: "propertyType",
      header: t("common.propertyType"),
      cell: (r) =>
        r.propertyType ? localizePropertyType(t, r.propertyType) : t("common.notProvided"),
    },
    {
      key: "maxBudget",
      header: t("residentialSeekers.maxBudget"),
      cell: (r) => r.maxBudget || t("common.notProvided"),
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
      key: "employee",
      header: t("common.employee"),
      cell: (r) => employeeLabel(r.employee),
      sortable: true,
    },
  ];

  const exportColumns: ExcelColumn<ResidentialSeeker>[] = [
    { header: t("residentialSeekers.serialNumber"), value: (r) => r.serialNumber, width: 16, text: true },
    { header: t("residentialSeekers.requestDate"), value: (r) => r.requestDate, width: 14 },
    { header: t("residentialSeekers.reviewDate"), value: (r) => r.reviewDate, width: 14 },
    { header: t("residentialSeekers.inspectionDate"), value: (r) => r.inspectionDate, width: 14 },
    { header: t("residentialSeekers.status"), value: (r) => (r.status ? statusLabel(r.status) : ""), width: 12 },
    { header: t("residentialSeekers.fullName"), value: (r) => r.fullName, width: 24 },
    { header: t("common.nationalId"), value: (r) => r.nationalId, width: 18, text: true },
    { header: t("common.phone"), value: (r) => r.mobile, width: 18, text: true },
    { header: t("residentialSeekers.mobile2"), value: (r) => r.mobile2, width: 18, text: true },
    { header: t("residentialSeekers.nationality"), value: (r) => r.nationality, width: 14 },
    { header: t("residentialSeekers.requestDescription"), value: (r) => r.requestDescription, width: 40 },
    { header: t("residentialSeekers.maxBudget"), value: (r) => parseAmount(r.maxBudget), width: 14, numberFormat: "#,##0.00" },
    { header: t("residentialSeekers.paymentType"), value: (r) => r.paymentType, width: 16 },
    { header: t("residentialSeekers.listingType"), value: (r) => (r.listingType ? t(`listingType.${r.listingType}`, { defaultValue: r.listingType }) : ""), width: 14 },
    { header: t("residentialSeekers.propertyType"), value: (r) => (r.propertyType ? localizePropertyType(t, r.propertyType) : ""), width: 18 },
    {
      header: t("residentialSeekers.contributor"),
      value: (r) =>
        r.contributorName
          ? [r.contributorName, r.contributorCategory].filter(Boolean).join(" - ")
          : "",
      width: 24,
    },
    { header: t("residentialSeekers.preferredLocation"), value: (r) => r.preferredLocation, width: 22 },
    { header: t("common.city"), value: (r) => r.city, width: 14 },
    { header: t("common.district"), value: (r) => (Array.isArray(r.district) ? r.district.join(" - ") : r.district), width: 18 },
    { header: t("residentialSeekers.employee"), value: (r) => (r.employee ? employeeNameByUsername.get(r.employee) ?? r.employee : ""), width: 20 },
    { header: t("residentialSeekers.receiver"), value: (r) => r.receiver, width: 20 },
    { header: t("residentialSeekers.sourceChannel"), value: (r) => (toSourceChannelArray(r.sourceChannel) ?? []).join(" - "), width: 20 },
    { header: t("residentialSeekers.profession"), value: (r) => r.profession, width: 16 },
    { header: t("residentialSeekers.familyCount"), value: (r) => r.familyCount, width: 14 },
    { header: t("residentialSeekers.roomCount"), value: (r) => r.roomCount, width: 10, numberFormat: "0" },
    { header: t("residentialSeekers.activity"), value: (r) => r.activity, width: 16 },
    { header: t("residentialSeekers.requiredSpace"), value: (r) => r.requiredSpace, width: 16 },
    {
      header: t("residentialSeekers.requestCategory"),
      value: (r) => (r.requestCategory === REQUEST_CATEGORY_RESIDENTIAL
        ? t("listingCategory.Residential")
        : r.requestCategory === REQUEST_CATEGORY_COMMERCIAL
          ? t("listingCategory.Commercial")
          : r.requestCategory),
      width: 16,
    },
    { header: t("common.notes"), value: (r) => r.notes, width: 30 },
    { header: t("common.createdAt"), value: (r) => (r.createdAt ? formatDateTime12h(r.createdAt) : ""), width: 20 },
    { header: t("common.updatedAt"), value: (r) => (r.updatedAt ? formatDateTime12h(r.updatedAt) : ""), width: 20 },
  ];

  // The property type options follow the selected category.
  const propertyTypeOptions = useMemo(
    () => getPropertyTypeFilterOptions(requestCategory),
    [requestCategory],
  );

  // Employee options from the user lookup, plus any legacy values in the data.
  const employeeFilterOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const user of users.data ?? []) {
      names.set(user.username, user.fullName || user.username);
    }
    for (const record of seekers.data ?? []) {
      if (record.employee && !names.has(record.employee)) names.set(record.employee, record.employee);
    }
    return Array.from(names, ([value, label]) => ({ value, label })).sort((a, b) =>
      a.label.localeCompare(b.label),
    );
  }, [users.data, seekers.data]);

  const filteredSeekers = useMemo(() => {
    const items = seekers.data ?? [];
    // Budget range: keep requests whose budget falls between the two bounds.
    // An empty bound is ignored; requests without a parseable budget are
    // excluded while either bound is active.
    const minBudgetLimit = parseAmount(minBudget);
    const maxBudgetLimit = parseAmount(maxBudget);
    const locationMatch = (r: ResidentialSeeker) => {
      const normalizedCity = city ? normalizeForSearch(city) : "";
      const normalizedDistrict = district ? normalizeForSearch(district) : "";

      const rCity = normalizeForSearch(r.city);
      const rDistricts = Array.isArray(r.district)
        ? r.district.map((d) => normalizeForSearch(d))
        : [];
      const rPrefLoc = normalizeForSearch(r.preferredLocation);

      // Check primary City & District fields
      const cityMatches = !normalizedCity || rCity === normalizedCity;
      const districtMatches =
        !normalizedDistrict || rDistricts.some((d) => d === normalizedDistrict);

      if (cityMatches && districtMatches) {
        return true;
      }

      // Fallback chain: check if preferredLocation matches the location criteria
      if (rPrefLoc) {
        const prefLocMatchesCity = !normalizedCity || rPrefLoc.includes(normalizedCity);
        const prefLocMatchesDistrict =
          !normalizedDistrict || rPrefLoc.includes(normalizedDistrict);
        return prefLocMatchesCity && prefLocMatchesDistrict;
      }

      return false;
    };

    const filtered = items.filter((r) => {
      const qMatch = matchesTextOrPhoneQuery(
        [
          r.serialNumber,
          r.fullName,
          r.mobile,
          r.mobile2,
          r.preferredLocation,
          r.city,
          r.district,
          r.requestDescription,
          r.notes,
          r.listingType,
          r.propertyType,
          r.contributorName,
          r.contributorCategory,
        ],
        [r.mobile, r.mobile2],
        deferredInputQ,
      );
      const statusMatch = status === "all" || r.status === status;
      const attentionMatch = attention === "all" || inspectionAttentionLevel(r) !== null;
      const listingTypeMatch = matchesListingType(r.listingType, listingType);
      const requestCategoryMatch =
        requestCategory === "all" ||
        normalizeForSearch(r.requestCategory) === normalizeForSearch(requestCategory);
      const roomCountMatch =
        roomCount === "all" ||
        (roomCount === "6"
          ? (r.roomCount ?? 0) >= 6
          : String(r.roomCount) === roomCount);
      const propertyTypeMatch = matchesPropertyType(r.propertyType, propertyType);
      const employeeMatch = !employee || r.employee === employee;
      const requestBudget = parseAmount(r.maxBudget);
      const budgetMatch =
        (minBudgetLimit === null && maxBudgetLimit === null) ||
        (requestBudget !== null &&
          (minBudgetLimit === null || requestBudget >= minBudgetLimit) &&
          (maxBudgetLimit === null || requestBudget <= maxBudgetLimit));
      return (
        qMatch &&
        statusMatch &&
        attentionMatch &&
        listingTypeMatch &&
        requestCategoryMatch &&
        roomCountMatch &&
        propertyTypeMatch &&
        employeeMatch &&
        budgetMatch &&
        locationMatch(r)
      );
    });

    const dir = sortDir === "asc" ? 1 : -1;
    const sorted = [...filtered].sort((a, b) => {
      let av: string;
      let bv: string;
      switch (sortBy) {
        case "requestDate":
          av = a.requestDate ?? "";
          bv = b.requestDate ?? "";
          break;
        case "reviewDate":
          av = a.reviewDate ?? "";
          bv = b.reviewDate ?? "";
          break;
        case "inspectionDate":
          av = a.inspectionDate ?? "";
          bv = b.inspectionDate ?? "";
          break;
        case "fullName":
          av = a.fullName ?? "";
          bv = b.fullName ?? "";
          break;
        case "status":
          av = a.status ?? "";
          bv = b.status ?? "";
          break;
        case "employee":
          av = a.employee ?? "";
          bv = b.employee ?? "";
          break;
        default:
          av = a.createdAt ?? "";
          bv = b.createdAt ?? "";
          break;
      }
      if (av === bv) return 0;
      return av.localeCompare(bv, "ar") * dir;
    });

    // Urgent requests always float to the top; sort() is stable so the
    // primary ordering is preserved within each urgency bucket.
    const urgencyOf = (r: ResidentialSeeker) =>
      inspectionAttentionLevel(r) === "overdue"
        ? 0
        : inspectionAttentionLevel(r) === "today"
          ? 1
          : 2;
    return [...sorted].sort((a, b) => urgencyOf(a) - urgencyOf(b));
  }, [seekers.data, deferredInputQ, minBudget, maxBudget, status, listingType, requestCategory, propertyType, roomCount, city, district, attention, employee, sortBy, sortDir]);

  const handleExport = async () => {
    if (!isAdmin || exporting) return;
    if (filteredSeekers.length === 0) {
      toast.error(t("common.exportEmpty"));
      return;
    }
    setExporting(true);
    try {
      await exportToExcel({
        fileName: `الطلبات_${todayLocalDdMmYyyy()}.xlsx`,
        sheet: t("residentialSeekers.exportSheet"),
        columns: exportColumns,
        rows: filteredSeekers,
        rightToLeft: i18n.dir() === "rtl",
      });
      toast.success(t("common.exportSuccess"));
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, t));
    } finally {
      setExporting(false);
    }
  };

  const handleCopySeeker = async (seeker: ResidentialSeeker) => {
    const text = buildSeekerCopyText(seeker);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSeekerText(text);
      toast.success(t("residentialSeekers.copySuccess"));
    } catch {
      toast.error(t("residentialSeekers.copyFailed"));
    }
  };

  const totalPages = Math.max(1, Math.ceil(filteredSeekers.length / pageSize));

  const visibleSeekers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSeekers.slice(start, start + pageSize);
  }, [filteredSeekers, page, pageSize]);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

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
        title={t("residentialSeekers.pageTitle")}
        subtitle={t("residentialSeekers.pageSubtitle")}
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
        activeCount={
          [
            q,
            minBudget || maxBudget,
            status !== "all" ? status : "",
            listingType !== "all" ? listingType : "",
            requestCategory !== "all" ? requestCategory : "",
            propertyType !== "all" ? propertyType : "",
            roomCount !== "all" ? roomCount : "",
            city,
            district,
            attention !== "all" ? attention : "",
            employee,
          ].filter(Boolean).length
        }
        search={
          <>
            <div className="min-w-[220px] flex-1">
              <Label htmlFor="q" className="text-xs font-medium">
                {t("common.search")}
              </Label>
              <Input
                id="q"
                placeholder={t("residentialSeekers.searchPlaceholder")}
                value={inputQ}
                onChange={(e) => setInputQDebounced(e.target.value)}
                className="mt-1 w-full"
              />
            </div>
            <div className="w-64">
              <Label htmlFor="minBudget" className="text-xs font-medium">
                {t("residentialSeekers.maxBudget")}
              </Label>
              <div className="mt-1 flex items-center gap-1.5">
                <Input
                  id="minBudget"
                  type="text"
                  inputMode="numeric"
                  placeholder={t("common.minBudget")}
                  aria-label={t("common.minBudget")}
                  value={minBudget}
                  onChange={(e) => setMinBudget(toAsciiDigits(e.target.value))}
                  className="w-full"
                />
                <span aria-hidden className="text-muted-foreground">–</span>
                <Input
                  id="maxBudget"
                  type="text"
                  inputMode="numeric"
                  placeholder={t("common.maxBudget")}
                  aria-label={t("common.maxBudget")}
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(toAsciiDigits(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          </>
        }
        facets={[
          {
            label: t("residentialSeekers.status"),
            value: status,
            onValueChange: setStatus,
            options: [
              { value: STATUS_NOT_DONE, label: t("residentialSeekers.statusNotDone") },
              { value: STATUS_DONE, label: t("residentialSeekers.statusDone") },
            ],
          },
          {
            label: t("residentialSeekers.needsAttention"),
            value: attention,
            onValueChange: setAttention,
            options: [{ value: "urgent", label: t("residentialSeekers.needsAttention") }],
          },
          {
            label: t("common.employee"),
            value: employee,
            onValueChange: setEmployee,
            options: employeeFilterOptions,
          },
          {
            label: t("residentialSeekers.listingType"),
            value: listingType,
            onValueChange: setListingType,
            options: [
              { value: SEEKER_LISTING_TYPE_RENTAL, label: t("listingType.Rental") },
              { value: SEEKER_LISTING_TYPE_SALE, label: t("listingType.Sale") },
              { value: SEEKER_LISTING_TYPE_OTHER, label: t("listingType.Other") },
            ],
          },
          {
            label: t("residentialSeekers.requestCategory"),
            value: requestCategory,
            onValueChange: setRequestCategory,
            options: PROPERTY_CATEGORIES.map((cat) => ({
              value: cat,
              label: t(`listingCategory.${cat === "سكني" ? "Residential" : "Commercial"}`),
            })),
          },
          {
            label: t("residentialSeekers.propertyType"),
            value: propertyType,
            onValueChange: setPropertyTypeFilter,
            options: propertyTypeOptions.map((type) => ({ value: type, label: type })),
          },
          {
            label: t("residentialSeekers.roomCount"),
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
            label: t("residentialSeekers.sortBy"),
            value: `${sortBy}-${sortDir}`,
            allowAll: false,
            onValueChange: (val) => {
              const [k, d] = val.split("-");
              setSortBy(k);
              setSortDir(d as "asc" | "desc");
            },
            options: [
              { value: "createdAt-desc", label: t("residentialSeekers.sortNewest") },
              { value: "createdAt-asc", label: t("residentialSeekers.sortOldest") },
              { value: "requestDate-desc", label: t("residentialSeekers.sortRequestDateNewest") },
              { value: "requestDate-asc", label: t("residentialSeekers.sortRequestDateOldest") },
              { value: "fullName-asc", label: t("residentialSeekers.sortNameAsc") },
              { value: "fullName-desc", label: t("residentialSeekers.sortNameDesc") },
            ],
          },
        ]}
      />

      <QuickFilterBar
        groups={[
          {
            key: "listingType",
            value: listingType,
            options: [
              { value: SEEKER_LISTING_TYPE_RENTAL, label: t("listingType.Rental") },
              { value: SEEKER_LISTING_TYPE_SALE, label: t("listingType.Sale") },
              { value: SEEKER_LISTING_TYPE_OTHER, label: t("listingType.Other") },
            ],
            onSelect: (value) => setUrlState({ listingType: value, page: 1 }),
          },
          {
            key: "requestCategory",
            value: requestCategory,
            options: [
              { value: REQUEST_CATEGORY_RESIDENTIAL, label: t("listingCategory.Residential") },
              { value: REQUEST_CATEGORY_COMMERCIAL, label: t("listingCategory.Commercial") },
            ],
            onSelect: (value) => {
              // The property type options follow the category, so a type that
              // no longer belongs to the chosen category is cleared.
              const options = getPropertyTypeFilterOptions(value);
              setUrlState({
                requestCategory: value,
                propertyType:
                  propertyType !== "all" && !options.includes(propertyType) ? "all" : propertyType,
                page: 1,
              });
            },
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

      {seekers.isLoading ? (
        <div className="flex justify-center p-8 text-muted-foreground">
          {t("common.loading", { defaultValue: "Loading..." })}
        </div>
      ) : seekers.error ? (
        <div className="rounded-xl border border-dashed border-destructive/40 p-8 text-center text-destructive">
          {getFriendlyErrorMessage(seekers.error, t)}
        </div>
      ) : filteredSeekers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
          {t("common.noData", { defaultValue: "No data found." })}
        </div>
      ) : viewMode === "table" ? (
        <DataTable
          columns={columns}
          rows={visibleSeekers}
          loading={seekers.isLoading}
          error={seekers.error}
          rowKey={(r) => r.id}
          onCopy={(row) => void handleCopySeeker(row)}
          onEdit={canManage ? (row) => setSelected(row) : undefined}
          onDelete={canManage ? (row) => setDeleting(row) : undefined}
          onRowClick={auth.isPartner ? undefined : (row) => setSelected(row)}
          sortKey={sortBy}
          sortDir={sortDir}
          onSort={handleSort}
          getRowClassName={(r) => attentionRowClass(inspectionAttentionLevel(r))}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {visibleSeekers.map((r) => (
            <div
              key={r.id}
              data-seeker-id={r.id}
              className={`group cursor-pointer flex flex-col justify-between rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/50 hover:shadow-md ${attentionCardClass(inspectionAttentionLevel(r))}`}
              onClick={() => setSelected(r)}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div
                    className="font-medium truncate"
                    title={r.fullName || t("common.notProvided")}
                  >
                    {r.fullName || t("common.notProvided")}
                  </div>
                  <StatusBadge tone={statusTone(r.status)}>{statusLabel(r.status)}</StatusBadge>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {t("residentialSeekers.propertyType")}
                    </span>
                    <span>
                      {r.propertyType
                        ? localizePropertyType(t, r.propertyType)
                        : t("common.notProvided")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {t("residentialSeekers.contributor")}
                    </span>
                    <span className="truncate max-w-[140px]" title={r.contributorName ?? undefined}>
                      {r.contributorName
                        ? r.contributorCategory
                          ? `${r.contributorName} (${r.contributorCategory})`
                          : r.contributorName
                        : t("common.notProvided")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {t("residentialSeekers.listingType")}
                    </span>
                    <span>
                      {r.listingType
                        ? t(`listingType.${r.listingType}`, { defaultValue: r.listingType })
                        : t("common.notProvided")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {t("residentialSeekers.preferredLocation")}
                    </span>
                    <span
                      className="truncate max-w-[120px]"
                      title={r.preferredLocation ?? undefined}
                    >
                      {r.preferredLocation || t("common.notProvided")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("common.city")}</span>
                    <span>{r.city || t("common.notProvided")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("common.district")}</span>
                    <span>
                      {Array.isArray(r.district)
                        ? r.district.join(" - ")
                        : r.district || t("common.notProvided")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {maxBudgetLabelFor(r.listingType)}
                    </span>
                    <span>{r.maxBudget || t("common.notProvided")}</span>
                  </div>
                  {r.requestDescription && (
                    <div className="pt-2">
                      <p
                        className="text-xs text-muted-foreground line-clamp-2"
                        title={r.requestDescription}
                      >
                        {r.requestDescription}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-border flex flex-col gap-1 text-xs text-muted-foreground">
                <div className="flex items-center justify-between">
                  <div>
                    {t("residentialSeekers.requestDate")}:{" "}
                    {r.requestDate || t("common.notProvided")}
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      title={t("common.copy")}
                      aria-label={t("common.copy")}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopySeeker(r);
                      }}
                    >
                      <Copy className="me-1 h-3.5 w-3.5" />
                      {t("common.copy")}
                    </Button>
                    {canManage && (
                      <>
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
                      </>
                    )}
                  </div>
                </div>
                <div>
                  {t("residentialSeekers.reviewDate")}: {r.reviewDate || t("common.notProvided")}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span>
                    {t("residentialSeekers.inspectionDate")}:{" "}
                    {r.inspectionDate || t("common.notProvided")}
                  </span>
                  {inspectionBadge(r)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {filteredSeekers.length > 0 && (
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
            {t("common.of", { defaultValue: "Showing" })} {(page - 1) * pageSize + 1}
            {" - "}
            {Math.min(page * pageSize, filteredSeekers.length)}{" "}
            {t("common.of", { defaultValue: "of" })} {filteredSeekers.length}
          </div>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
            >
              {t("common.previous")}
            </Button>
            <div className="flex items-center gap-2">
              <span className="text-sm">{page}</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              {t("common.next")}
            </Button>
          </div>
        </div>
      )}

      <ResidentialSeekerDialog
        key={`new-${creating}`}
        open={creating}
        onOpenChange={setCreating}
        seeker={null}
        suggestions={undefined}
        suggestionsLoading={false}
        suggestionsError={null}
        users={users.data ?? []}
        usersLoading={users.isLoading}
        readOnly={!canManage}
        submitting={submitting}
        title={`${t("common.add")} ${t("nav.residentialSeekers")}`}
        submitLabel={t("common.create")}
        onSubmit={handleCreate}
        onAddPartner={() => setPartnerDialogOpen(true)}
        partnerToSelect={partnerToSelect}
        onPartnerSelected={() => setPartnerToSelect(null)}
        canAddContributor={canAddContributor}
        onAddContributor={openContributorDialog}
        contributorToSelect={contributorToSelect}
        onContributorSelected={() => setContributorToSelect(null)}
        onDocumentsDraftChange={setCreateDocumentDraft}
        isAdmin={isAdmin}
        prefillFullName={prefillFullName}
        prefillMobile={prefillMobile}
        prefillMobile2={prefillMobile2}
      />

      <ResidentialSeekerDialog
        key={`${selected?.id ?? "new"}-${!!selected}`}
        open={!!selected}
        onOpenChange={(value) => {
          if (!value) setSelected(null);
        }}
        seeker={selected}
        suggestions={suggestionsQuery.data}
        suggestionsLoading={suggestionsQuery.isLoading}
        suggestionsError={suggestionsQuery.error}
        users={users.data ?? []}
        usersLoading={users.isLoading}
        readOnly={!canManage}
        submitting={submitting}
        title={canManage ? t("common.edit") : t("common.details")}
        submitLabel={canManage ? t("common.save") : t("common.close")}
        onSubmit={
          canManage
            ? handleUpdate
            : (e) => {
              e.preventDefault();
              setSelected(null);
            }
        }
        onAddPartner={() => setPartnerDialogOpen(true)}
        partnerToSelect={partnerToSelect}
        onPartnerSelected={() => setPartnerToSelect(null)}
        canAddContributor={canAddContributor}
        onAddContributor={openContributorDialog}
        contributorToSelect={contributorToSelect}
        onContributorSelected={() => setContributorToSelect(null)}
        onCopy={(seeker) => void handleCopySeeker(seeker)}
        isAdmin={isAdmin}
      />

      <PartnerDialog
        open={partnerDialogOpen}
        onOpenChange={setPartnerDialogOpen}
        partner={null}
        submitting={createPartnerMut.isPending}
        onSubmit={(vals) => createPartnerMut.mutate(vals)}
      />

      <PartnerDialog
        open={contributorDialogOpen}
        onOpenChange={setContributorDialogOpen}
        partner={null}
        defaultIsContributor
        defaultContributorCategory={contributorDialogCategory}
        submitting={createPartnerMut.isPending}
        onSubmit={(vals) => createPartnerMut.mutate({ ...vals, isContributor: true })}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(value) => {
          if (!value) setDeleting(null);
        }}
        title={t("common.delete")}
        description={deleting?.fullName ?? t("residentialSeekers.pageTitle")}
        confirmLabel={t("common.delete")}
        destructive
        loading={deletingRecord}
        onConfirm={handleDelete}
      />

      <Dialog
        open={copiedSeekerText !== null}
        onOpenChange={(open) => {
          if (!open) setCopiedSeekerText(null);
        }}
      >
        <DialogContent dir={i18n.dir() === "rtl" ? "rtl" : "ltr"} className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">
              {t("residentialSeekers.copyDialogTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("residentialSeekers.copyDialogDescription")}
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted/40 p-3 text-start font-sans text-sm leading-7 text-foreground">
            {copiedSeekerText}
          </pre>
          <DialogFooter>
            <Button type="button" onClick={() => setCopiedSeekerText(null)}>
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ResidentialSeekerDialog({
  open,
  onOpenChange,
  seeker,
  suggestions,
  suggestionsLoading = false,
  suggestionsError = null,
  users,
  usersLoading,
  readOnly,
  submitting,
  title,
  submitLabel,
  onSubmit,
  onAddPartner,
  partnerToSelect = null,
  onPartnerSelected,
  canAddContributor = false,
  onAddContributor,
  contributorToSelect = null,
  onContributorSelected,
  onCopy,
  onDocumentsDraftChange,
  isAdmin,
  prefillFullName = "",
  prefillMobile = "",
  prefillMobile2 = "",
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  seeker: ResidentialSeeker | null;
  suggestions: RequestPropertySuggestion[] | undefined;
  suggestionsLoading: boolean;
  suggestionsError: unknown;
  users: UserDto[];
  usersLoading: boolean;
  readOnly: boolean;
  submitting?: boolean;
  title: string;
  submitLabel: string;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onAddPartner?: () => void;
  partnerToSelect?: string | null;
  onPartnerSelected?: () => void;
  canAddContributor?: boolean;
  onAddContributor?: (category: string) => void;
  contributorToSelect?: { id: string; category: string; name: string } | null;
  onContributorSelected?: () => void;
  onCopy?: (seeker: ResidentialSeeker) => void;
  onDocumentsDraftChange?: (files: File[]) => void;
  isAdmin: boolean;
  prefillFullName?: string;
  prefillMobile?: string;
  prefillMobile2?: string;
}) {
  const { t } = useTranslation();
  const [sourceChannelValue, setSourceChannelValue] = useState<string[]>(
    () => toSourceChannelArray(seeker?.sourceChannel) ?? [],
  );

  useEffect(() => {
    if (!open || !partnerToSelect) return;
    setSourceChannelValue((prev) =>
      prev.includes(partnerToSelect) ? prev : [...prev, partnerToSelect],
    );
    onPartnerSelected?.();
  }, [open, partnerToSelect, onPartnerSelected]);

  const [contributorCategory, setContributorCategory] = useState(seeker?.contributorCategory ?? "");
  const [contributorId, setContributorId] = useState(seeker?.contributorId ?? "");
  const [contributorFallbackName, setContributorFallbackName] = useState(
    seeker?.contributorName ?? "",
  );
  const contributorNameRef = useRef(seeker?.contributorName ?? "");

  useEffect(() => {
    if (!open || !contributorToSelect) return;
    const previousName = contributorNameRef.current;
    const nextName = contributorToSelect.name;
    contributorNameRef.current = nextName;
    setContributorCategory(contributorToSelect.category);
    setContributorId(contributorToSelect.id);
    setContributorFallbackName(nextName);
    setSourceChannelValue((prev) => {
      let updated =
        previousName && previousName !== nextName
          ? prev.filter((item) => item !== previousName)
          : prev;
      if (nextName && !updated.includes(nextName)) updated = [...updated, nextName];
      return updated;
    });
    onContributorSelected?.();
  }, [open, contributorToSelect, onContributorSelected]);

  const [listingType, setListingType] = useState(seeker?.listingType ?? "Rental");
  const [requestCategory, setRequestCategory] = useState(seeker?.requestCategory ?? "سكني");
  const [propertyType, setPropertyType] = useState(seeker?.propertyType ?? "");
  const [selectedCity, setSelectedCity] = useState(seeker?.city ?? "");
  const initialListingType = seeker?.listingType ?? "Rental";
  const initialPaymentOptions =
    initialListingType === "Rental" ? RENTAL_PAYMENT_TYPES : PAYMENT_TYPES;
  const initialPaymentIsCustom =
    !!seeker?.paymentType &&
    seeker.paymentType !== "__other__" &&
    !initialPaymentOptions.includes(seeker.paymentType);
  const [paymentTypeValue, setPaymentTypeValue] = useState(
    initialPaymentIsCustom ? "__other__" : (seeker?.paymentType ?? ""),
  );
  const [paymentTypeOther, setPaymentTypeOther] = useState(
    initialPaymentIsCustom ? (seeker?.paymentType ?? "") : "",
  );
  const maxBudgetLabel =
    listingType === "Rental"
      ? t("residentialSeekers.maxRentalBudget")
      : t("residentialSeekers.maxBudget");

  const {
    visible: visibleSuggestions,
    reserve: reserveSuggestions,
    shuffle: shuffleSuggestion,
    switchedIndex,
  } = useSuggestionShuffle<RequestPropertySuggestion>(suggestions);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      submitLabel={submitLabel}
      submitting={submitting}
      headerActions={
        seeker && onCopy ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            title={t("common.copy")}
            aria-label={t("common.copy")}
            onClick={() => onCopy(seeker)}
          >
            <Copy className="me-1 h-3.5 w-3.5" />
            {t("common.copy")}
          </Button>
        ) : undefined
      }
      size="lg"
      onSubmit={onSubmit}
    >
      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {isAdmin ? (
            <TextField
              id="serialNumber"
              label={t("residentialSeekers.serialNumber")}
              defaultValue={seeker?.serialNumber}
              readOnly={readOnly}
            />
          ) : (
            <div className="space-y-2">
              <Label htmlFor="serialNumber" className="text-xs font-medium">
                {t("residentialSeekers.serialNumber")}
              </Label>
              <div className="mt-1 rounded-md border-2 border-gold/30 bg-gold/5 px-3 py-2 text-sm font-bold tracking-wide text-foreground">
                {seeker?.serialNumber || "—"}
              </div>
            </div>
          )}
          <DateField
            id="requestDate"
            label={t("residentialSeekers.requestDate")}
            defaultValue={seeker?.requestDate || todayLocal()}
            readOnly={readOnly}
            className="mt-1 w-full [color-scheme:light] [&::-webkit-calendar-picker-indicator]:ml-auto"
          />
          <DateField
            id="reviewDate"
            label={t("residentialSeekers.reviewDate")}
            defaultValue={seeker?.reviewDate}
            readOnly={readOnly}
            className="mt-1 w-full [color-scheme:light] [&::-webkit-calendar-picker-indicator]:ml-auto"
          />
          <DateField
            id="inspectionDate"
            label={t("residentialSeekers.inspectionDate")}
            defaultValue={seeker?.inspectionDate}
            readOnly={readOnly}
            className="mt-1 w-full [color-scheme:light] [&::-webkit-calendar-picker-indicator]:ml-auto"
          />
          <SelectField
            id="status"
            label={t("residentialSeekers.status")}
            defaultValue={seeker?.status ?? STATUS_NOT_DONE}
            readOnly={readOnly}
            options={[
              { value: STATUS_NOT_DONE, label: STATUS_NOT_DONE },
              { value: STATUS_DONE, label: STATUS_DONE },
            ]}
          />

          <SelectField
            id="employee"
            label={t("common.employee")}
            defaultValue={seeker?.employee ?? ""}
            readOnly={readOnly || usersLoading}
            allowEmpty
            options={users.map((u) => ({ value: u.username, label: u.fullName || u.username }))}
          />
          <SelectField
            id="receiver"
            label={t("residentialSeekers.receiver")}
            defaultValue={seeker?.receiver ?? ""}
            readOnly={readOnly || usersLoading}
            allowEmpty
            options={users.map((u) => ({ value: u.username, label: u.fullName || u.username }))}
          />
          {readOnly ? (
            <TextField
              id="sourceChannel"
              label={t("residentialSeekers.sourceChannel")}
              defaultValue={(toSourceChannelArray(seeker?.sourceChannel) ?? []).join("، ")}
              readOnly={readOnly}
            />
          ) : (
            <SourceChannelField
              label={t("residentialSeekers.sourceChannel")}
              value={sourceChannelValue}
              onValueChange={setSourceChannelValue}
              action={
                isAdmin ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 shrink-0 gap-1 px-2 text-xs"
                    onClick={onAddPartner}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("common.add")}
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      </div>

      {/* --> Personal Info */}
      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="fullName"
            label={t("residentialSeekers.fullName")}
            defaultValue={seeker?.fullName ?? prefillFullName}
            readOnly={readOnly}
          />
          <TextField
            id="nationalId"
            label={t("common.nationalId")}
            defaultValue={seeker?.nationalId}
            readOnly={readOnly}
            inputMode="numeric"
            digitsOnly
          />
          <PhoneField
            id="mobile"
            label={t("common.mobileNumber")}
            defaultValue={seeker?.mobile ?? prefillMobile}
            readOnly={readOnly}
          />
          <PhoneField
            id="mobile2"
            label={t("common.secondMobileNumber")}
            defaultValue={seeker?.mobile2 ?? prefillMobile2}
            readOnly={readOnly}
          />
          <ComboboxField
            id="nationality"
            label={t("residentialSeekers.nationality")}
            defaultValue={seeker?.nationality ?? "سعودي"}
            readOnly={readOnly}
            options={NATIONALITIES.map((n) => ({
              value: n,
              label: n,
            }))}
          />
          {listingType === "Rental" && requestCategory === "سكني" && (
            <>
              <TextField
                id="profession"
                label={t("residentialSeekers.profession")}
                defaultValue={seeker?.profession}
                readOnly={readOnly}
              />
            </>
          )}
        </div>
      </div>

      {/* --> Listing Info */}
      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="listingType"
            label={t("residentialSeekers.listingType")}
            defaultValue={seeker?.listingType ?? "Rental"}
            readOnly={readOnly}
            onValueChange={setListingType}
            options={[
              { value: "Rental", label: t("listingType.Rental") },
              { value: "Sale", label: t("listingType.Sale") },
              { value: SEEKER_LISTING_TYPE_OTHER, label: t("listingType.Other") },
            ]}
          />
          <SelectField
            id="requestCategory"
            label={t("residentialSeekers.requestCategory")}
            defaultValue={requestCategory}
            readOnly={readOnly}
            onValueChange={(v) => {
              setRequestCategory(v);
              setPropertyType("");
            }}
            options={PROPERTY_CATEGORIES.map((cat) => ({
              value: cat,
              label: t(`listingCategory.${cat === "سكني" ? "Residential" : "Commercial"}`),
            }))}
          />
          <div key={requestCategory}>
            <SelectField
              id="propertyType"
              label={t("residentialSeekers.propertyType")}
              defaultValue={propertyType}
              readOnly={readOnly || !requestCategory}
              value={propertyType}
              allowEmpty
              onValueChange={setPropertyType}
              options={getPropertyTypesByCategory(requestCategory).map((type) => ({
                value: type,
                label: localizePropertyType(t, type),
              }))}
            />
          </div>
          {requestCategory === REQUEST_CATEGORY_RESIDENTIAL && (
            <TextField
              id="roomCount"
              label={t("residentialSeekers.roomCount")}
              defaultValue={seeker?.roomCount}
              readOnly={readOnly}
              type="number"
              min={1}
            />
          )}
          {requestCategory === REQUEST_CATEGORY_RESIDENTIAL && (
            <TextField
              id="familyCount"
              label={t("residentialSeekers.familyCount")}
              defaultValue={seeker?.familyCount}
              readOnly={readOnly}
              type="number"
              min={1}
            />
          )}
          {listingType === SEEKER_LISTING_TYPE_OTHER && (
            <ContributorField
              category={contributorCategory}
              value={contributorId}
              fallbackName={contributorFallbackName}
              readOnly={readOnly}
              canAdd={canAddContributor && !!onAddContributor}
              onCategoryChange={(value) => {
                const previousName = contributorNameRef.current;
                contributorNameRef.current = "";
                setContributorCategory(value);
                setContributorId("");
                setContributorFallbackName("");
                if (previousName) {
                  setSourceChannelValue((prev) => prev.filter((item) => item !== previousName));
                }
              }}
              onValueChange={(value, name) => {
                const previousName = contributorNameRef.current;
                const nextName = value ? name : "";
                contributorNameRef.current = nextName;
                setContributorId(value);
                setContributorFallbackName(nextName);
                setSourceChannelValue((prev) => {
                  let updated =
                    previousName && previousName !== nextName
                      ? prev.filter((item) => item !== previousName)
                      : prev;
                  if (nextName && !updated.includes(nextName)) updated = [...updated, nextName];
                  return updated;
                });
              }}
              onAdd={() => onAddContributor?.(contributorCategory)}
            />
          )}
          {listingType === "Rental" && requestCategory === "تجاري" && (
            <>
              <TextField
                id="activity"
                label={t("residentialSeekers.activity")}
                defaultValue={seeker?.activity}
                readOnly={readOnly}
              />
              <TextField
                id="requiredSpace"
                label={t("residentialSeekers.requiredSpace")}
                defaultValue={seeker?.requiredSpace}
                readOnly={readOnly}
                type="number"
                min={0}
              />
            </>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextareaField
            id="requestDescription"
            label={t("residentialSeekers.requestDescription")}
            defaultValue={seeker?.requestDescription}
            readOnly={readOnly}
            className="sm:col-span-2"
          />
          <TextField
            id="maxBudget"
            label={maxBudgetLabel}
            defaultValue={seeker?.maxBudget}
            readOnly={readOnly}
            type="number"
          />
          <SelectField
            id="paymentType"
            label={t("residentialSeekers.paymentType")}
            defaultValue={seeker?.paymentType ?? ""}
            readOnly={readOnly}
            value={paymentTypeValue}
            onValueChange={setPaymentTypeValue}
            showOther
            otherValue={paymentTypeOther}
            onOtherValueChange={setPaymentTypeOther}
            options={
              listingType === "Rental"
                ? RENTAL_PAYMENT_TYPES.map((p) => ({ value: p, label: p }))
                : PAYMENT_TYPES.map((p) => ({
                  value: p,
                  label: p === "كاش" ? t("paymentTypes.cash") : t("paymentTypes.finance"),
                }))
            }
          />
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="preferredLocation"
            label={t("residentialSeekers.preferredLocation")}
            defaultValue={seeker?.preferredLocation}
            readOnly={readOnly}
          />
          <ComboboxField
            id="city"
            label={t("common.city")}
            defaultValue={seeker?.city ?? ""}
            readOnly={readOnly}
            options={CITIES.map((c) => ({ value: c, label: c }))}
            onValueChange={setSelectedCity}
          />
          <MultiComboboxField
            key={selectedCity}
            id="district"
            label={t("common.district")}
            defaultValue={seeker?.district ?? []}
            readOnly={readOnly}
            disabled={!selectedCity}
            options={
              selectedCity ? getDistricts(selectedCity).map((d) => ({ value: d, label: d })) : []
            }
          />
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <TextareaField
          id="notes"
          label={t("common.notes")}
          defaultValue={seeker?.notes}
          readOnly={readOnly}
        />
      </div>

      <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
        <RecordDocuments
          recordType="residential-seeker"
          recordId={seeker?.id}
          onDraftChange={onDocumentsDraftChange}
          readOnly={readOnly}
        />
      </div>

      {seeker && (
        <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">
                {t("common.suggestions", { defaultValue: "Suggested properties" })}
              </p>
              <p className="text-xs text-muted-foreground">{t("common.autoMatched")}</p>
            </div>
            <Badge variant="outline" className="gap-1">
              <Sparkles className="h-3.5 w-3.5" />
              {suggestions?.length ?? 0}
            </Badge>
          </div>

          {suggestionsLoading ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              {t("common.loading")}
            </div>
          ) : suggestionsError ? (
            <div className="rounded-lg border border-dashed border-destructive/40 px-4 py-6 text-center text-sm text-destructive">
              {t("common.error")}
            </div>
          ) : visibleSuggestions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              {t("common.noData", { defaultValue: "لا يوجد ترشيحات لهذا الطلب" })}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleSuggestions.map((property, index) => (
                <div
                  key={property.id}
                  className={cn(
                    "overflow-hidden rounded-xl border border-border bg-card shadow-sm",
                    switchedIndex === index && "animate-suggestion-switch",
                  )}
                >
                  <div className="flex gap-3 p-3">
                    <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
                      {property.primaryImageUrl ? (
                        <img
                          src={resolveApiAssetUrl(property.primaryImageUrl)}
                          alt={property.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-muted-foreground">
                          <Building2 className="h-5 w-5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5">
                              <Sparkles className="h-3 w-3" />
                              {t("common.match")} {property.score}%
                            </span>
                            {switchedIndex === index && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary animate-fade-in">
                                <Shuffle className="h-3 w-3" />
                                {t("common.switchedSuggestion")}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 truncate font-medium">{property.name}</div>
                          <div className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{property.address}</span>
                          </div>
                        </div>

                        <Badge variant="outline">
                          {t(`listingType.${property.listingType}`, {
                            defaultValue: property.listingType,
                          })}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <span>{localizePropertyType(t, property.type)}</span>
                        {property.region && <span>{property.region}</span>}
                        {property.city && <span>{property.city}</span>}
                        {property.district && <span>{property.district}</span>}
                        {(property.rentPrice ?? property.salePrice) != null && (
                          <span className="inline-flex items-center gap-1">
                            <RiyalIcon className="h-3.5 w-3.5" />
                            {formatNumber((property.rentPrice ?? property.salePrice)!)}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {property.reasons.slice(0, 3).map((reason, index) => {
                          const args = reason.args ? { ...reason.args } : undefined;
                          if (args && args.listingType) {
                            args.listingType = t(`requestType.${args.listingType}`, {
                              defaultValue: args.listingType,
                            });
                          }
                          if (args && args.propertyType) {
                            args.propertyType = localizePropertyType(t, args.propertyType);
                          }

                          return (
                            <Badge
                              key={`${reason.key}-${index}`}
                              variant="outline"
                              className="text-[11px]"
                            >
                              {t(`suggestions.reasons.${reason.key}`, args || {})}
                            </Badge>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button asChild size="sm" variant="outline">
                          <Link
                            to="/app/listings"
                            search={{ selected: property.id } as any}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {t("common.open")}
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
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </FormDialog>
  );
}

function TextField({
  id,
  label,
  defaultValue,
  readOnly,
  type = "text",
  min,
  inputMode,
  digitsOnly,
}: {
  id: string;
  label: string;
  defaultValue?: string | number | null;
  readOnly: boolean;
  type?: "text" | "number";
  min?: number;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  digitsOnly?: boolean;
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
        inputMode={inputMode}
        onInput={
          digitsOnly
            ? (e) => {
                const target = e.currentTarget;
                const sanitized = toAsciiDigits(target.value).replace(/[^0-9]/g, "");
                if (target.value !== sanitized) target.value = sanitized;
              }
            : undefined
        }
        defaultValue={defaultValue ?? ""}
        readOnly={readOnly}
        disabled={readOnly}
        className="mt-1"
      />
    </div>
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
        defaultValue={defaultValue ?? ""}
        readOnly={readOnly}
        disabled={readOnly}
        className={className ?? "mt-1 w-full [&::-webkit-calendar-picker-indicator]:ml-auto"}
      />
    </div>
  );
}

function TextareaField({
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
    <div className={className ? `space-y-2 ${className}` : "space-y-2"}>
      <Label htmlFor={id} className="text-xs font-medium">
        {label}
      </Label>
      <Textarea
        id={id}
        name={id}
        defaultValue={defaultValue ?? ""}
        readOnly={readOnly}
        disabled={readOnly}
        rows={3}
        className="mt-1"
      />
    </div>
  );
}

function SelectField({
  id,
  label,
  defaultValue,
  readOnly,
  options,
  onValueChange,
  value,
  allowEmpty,
  showOther,
  otherValue,
  onOtherValueChange,
}: {
  id: string;
  label: string;
  defaultValue: string;
  readOnly: boolean;
  options: Array<{ value: string; label: string }>;
  onValueChange?: (value: string) => void;
  value?: string;
  allowEmpty?: boolean;
  showOther?: boolean;
  otherValue?: string;
  onOtherValueChange?: (value: string) => void;
}) {
  const { t } = useTranslation();
  const isOther = value === "__other__";
  const currentValue = value !== undefined ? value : defaultValue;
  const controlledValue =
    value !== undefined ? (allowEmpty && !value ? EMPTY_SELECT_VALUE : value) : undefined;
  const initialValue = allowEmpty && !defaultValue ? EMPTY_SELECT_VALUE : defaultValue;
  const hasCurrentOption = options.some((option) => option.value === currentValue);
  const handleValueChange = (next: string) => {
    onValueChange?.(allowEmpty && next === EMPTY_SELECT_VALUE ? "" : next);
  };
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-xs font-medium">
        {label}
      </Label>
      {showOther && (
        <input
          type="hidden"
          name={id}
          value={value === "__other__" ? (otherValue || "__other__") : (value ?? defaultValue)}
        />
      )}
      <Select
        name={showOther ? undefined : id}
        defaultValue={initialValue}
        disabled={readOnly}
        value={controlledValue}
        onValueChange={handleValueChange}
      >
        <SelectTrigger id={id} className="mt-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {allowEmpty && (
            <SelectItem value={EMPTY_SELECT_VALUE}>{t("common.notSpecified")}</SelectItem>
          )}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
          {currentValue && currentValue !== EMPTY_SELECT_VALUE && !hasCurrentOption && (
            <SelectItem value={currentValue}>{currentValue}</SelectItem>
          )}
          {showOther && <SelectItem value="__other__">اخري</SelectItem>}
        </SelectContent>
      </Select>
      {showOther && isOther && (
        <Input
          value={otherValue ?? ""}
          onChange={(e) => onOtherValueChange?.(e.target.value)}
          placeholder="اكتب نوع السداد"
          disabled={readOnly}
          className="mt-1"
        />
      )}
    </div>
  );
}

function ContributorField({
  category,
  value,
  fallbackName = "",
  readOnly,
  canAdd,
  onCategoryChange,
  onValueChange,
  onAdd,
}: {
  category: string;
  value: string;
  fallbackName?: string;
  readOnly: boolean;
  canAdd: boolean;
  onCategoryChange: (value: string) => void;
  onValueChange: (value: string, name: string) => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const { data, isLoading } = useQuery({
    queryKey: ["contributors", "lookup", category],
    queryFn: () => fetchContributorsLookup(category),
    enabled: !!category,
  });
  const contributors = data ?? [];
  const hasValueOption = contributors.some((c) => c.id === value);

  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-medium">{t("residentialSeekers.contributor")}</Label>
        {canAdd && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            disabled={!category || readOnly}
            onClick={onAdd}
            title={t("contributors.add")}
          >
            <Plus className="h-3.5 w-3.5" />
            {t("common.add")}
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Select
          value={category || EMPTY_SELECT_VALUE}
          onValueChange={(next) => onCategoryChange(next === EMPTY_SELECT_VALUE ? "" : next)}
          disabled={readOnly}
        >
          <SelectTrigger aria-label={t("contributors.category")}>
            <SelectValue placeholder={t("contributors.selectCategory")} />
          </SelectTrigger>
          <SelectContent>
            {CONTRIBUTOR_CATEGORIES.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={value || EMPTY_SELECT_VALUE}
          onValueChange={(next) => {
            const selected = next === EMPTY_SELECT_VALUE ? "" : next;
            const picked = contributors.find((c) => c.id === selected);
            const name = picked?.name ?? (selected && selected === value ? fallbackName : "");
            onValueChange(selected, name);
          }}
          disabled={readOnly || !category || isLoading}
        >
          <SelectTrigger aria-label={t("residentialSeekers.contributor")}>
            <SelectValue
              placeholder={
                category ? t("contributors.selectContributor") : t("contributors.categoryPrompt")
              }
            />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EMPTY_SELECT_VALUE}>{t("common.notSpecified")}</SelectItem>
            {contributors.map((contributor) => (
              <SelectItem key={contributor.id} value={contributor.id}>
                {contributor.name}
              </SelectItem>
            ))}
            {value && !hasValueOption && fallbackName && (
              <SelectItem value={value}>{fallbackName}</SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      <input type="hidden" name="contributorId" value={value} />
    </div>
  );
}

function SourceChannelField({
  value,
  label,
  onValueChange,
  action,
}: {
  value: string[];
  label: string;
  onValueChange: (value: string[]) => void;
  action?: React.ReactNode;
}) {
  const { data } = useQuery({ queryKey: ["partners", "lookup"], queryFn: fetchPartnersLookup });
  const partners = data ?? [];

  const partnerOptions = partners
    .filter((partner) => partner.fullName.trim().length > 0)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  return (
    <MultiComboboxField
      id="sourceChannel"
      label={label}
      labelAction={action}
      value={value}
      onValueChange={onValueChange}
      options={partnerOptions.map((partner) => ({ value: partner.fullName, label: partner.fullName }))}
    />
  );
}
