import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  api,
  type CommercialListing,
  type Lead,
  type LeadStatus,
  type RequestListItem,
  type ResidentialSeeker,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { buildClients, waHref, type ClientRecord, type ClientRecordKind } from "@/lib/clients";
import {
  commercialListingToClientRecord,
  leadToClientRecord,
  requestRecordToClientRecord,
  residentialSeekerToClientRecord,
} from "@/lib/clientRecords";
import { LoadingBlock, ErrorBlock, EmptyState, StatusBadge } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyNumber } from "@/components/CopyNumber";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { ArrowLeft, ChevronDown, Plus, Search, User } from "lucide-react";
import { formatDate, leadStatusTone } from "@/lib/format";
import { matchesTextOrPhoneQuery, useUrlSearchState } from "@/lib/search";

interface SearchResult<T> {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
}

type ClientSort = "recent" | "name";
type ClientKindFilter = "all" | "requests" | "listings" | "leads";

export const Route = createFileRoute("/app/clients/$id")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : "",
    page: typeof search.page === "number" && search.page > 0 ? search.page : 1,
    sort: search.sort === "name" ? "name" : ("recent" as ClientSort),
    kind: ["all", "requests", "listings", "leads"].includes(search.kind as string)
      ? (search.kind as ClientKindFilter)
      : ("all" as ClientKindFilter),
  }),
  component: ClientDetailPage,
});

const KIND_ORDER: { key: ClientRecordKind; labelKey: string }[] = [
  { key: "seeker", labelKey: "clients.kindSeekers" },
  { key: "listing", labelKey: "clients.kindListings" },
  { key: "lead", labelKey: "clients.kindLeads" },
  { key: "request", labelKey: "clients.kindRequests" },
];

const STATUS_LABEL_BY_KIND: Record<ClientRecordKind, string> = {
  request: "status",
  seeker: "status",
  listing: "listingStatus",
  lead: "leadStatus",
};

function statusTone(
  kind: ClientRecordKind,
  value: string,
): "success" | "warning" | "destructive" | "info" | "neutral" {
  if (kind === "lead") return leadStatusTone(value as LeadStatus);
  if (value === "تم") return "success";
  if (value === "لم يتم") return "warning";
  return "neutral";
}

function recordHeadline(record: ClientRecord): { label: string; value: string } {
  const value = (label: string) => record.fields.find((f) => f.label === label)?.value ?? "";
  const primary: Record<ClientRecordKind, string> = {
    seeker: "serialNumber",
    listing: "offerCode",
    lead: "propertyName",
    request: "requestType",
  };
  const fallback: Record<ClientRecordKind, string> = {
    seeker: "listingType",
    listing: "propertyType",
    lead: "intent",
    request: "location",
  };
  const chosen = value(primary[record.kind]) ? primary[record.kind] : fallback[record.kind];
  return { label: chosen, value: value(chosen) };
}

function useClientData(enabled: boolean | undefined) {
  const fetchAllPages =
    <T,>(path: string) =>
      async () => {
        const fetchPage = (pageNumber: number) =>
          api<SearchResult<T>>(path, { query: { page: pageNumber, pageSize: 100 } });
        const first = await fetchPage(1);
        const totalPages = Math.max(1, Math.ceil((first.total ?? 0) / 100));
        if (totalPages === 1) return first.items ?? [];
        const rest = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) => fetchPage(index + 2)),
        );
        return [...(first.items ?? []), ...rest.flatMap((result) => result.items ?? [])];
      };

  const requests = useQuery<RequestListItem[]>({
    queryKey: ["clients", "requests"],
    queryFn: fetchAllPages<RequestListItem>("/requests"),
    enabled,
  });
  const seekers = useQuery<ResidentialSeeker[]>({
    queryKey: ["clients", "residential-seekers"],
    queryFn: fetchAllPages<ResidentialSeeker>("/residential-seekers"),
    enabled,
  });
  const listings = useQuery<CommercialListing[]>({
    queryKey: ["clients", "listings"],
    queryFn: fetchAllPages<CommercialListing>("/listings"),
    enabled,
  });
  const leads = useQuery<Lead[]>({
    queryKey: ["clients", "leads"],
    queryFn: () => api<Lead[]>("/leads"),
    enabled,
  });

  const allRecords = useMemo(
    () => [
      ...(requests.data ?? []).map(requestRecordToClientRecord),
      ...(seekers.data ?? []).map(residentialSeekerToClientRecord),
      ...(listings.data ?? []).map(commercialListingToClientRecord),
      ...(leads.data ?? []).map(leadToClientRecord),
    ],
    [requests.data, seekers.data, listings.data, leads.data],
  );

  const clients = useMemo(() => buildClients(allRecords), [allRecords]);
  const loading = requests.isLoading || seekers.isLoading || listings.isLoading || leads.isLoading;
  const error = requests.error || seekers.error || listings.error || leads.error;

  return { clients, loading, error };
}

function ClientDetailPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  const { id } = Route.useParams();
  const navigate = useNavigate();

  const hasAccess = auth.hasRole("Admin") || auth.user?.screenPermissions.includes("/app/clients");
  const { clients, loading, error } = useClientData(hasAccess);

  const [urlState, setUrlState] = useUrlSearchState(Route, {
    q: "",
    page: 1,
    sort: "recent" as ClientSort,
    kind: "all" as ClientKindFilter,
  });
  const { q, page, sort, kind } = urlState;
  // --- debounced search ---
  const [inputQ, setInputQ] = useState(q);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setInputQ(q); }, [q]);
  const setInputQDebounced = (value: string) => {
    setInputQ(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setUrlState({ q: value }), 250);
  };
  // -------------------------
  const deferredInputQ = useDeferredValue(inputQ);
  const setKind = (value: ClientKindFilter) => setUrlState({ kind: value });

  const client = useMemo(() => clients.find((c) => c.id === id), [clients, id]);

  // All derived computations are in useMemo BEFORE early returns so that
  // useDeferredValue can properly schedule them as low-priority work.
  const SECTION_PAGE_SIZE = 25;

  // Records that match the search term (phone numbers are compared in a
  // format-insensitive way, so "+966 551620530" still matches "0551620530").
  const searchedRecords = useMemo(() => {
    if (!client) return [];
    return client.records.filter((record) =>
      matchesTextOrPhoneQuery(
        [record.name, ...record.phones, ...record.fields.map((field) => field.value)],
        record.phones,
        deferredInputQ,
      ),
    );
  }, [client, deferredInputQ]);

  const visibleRecords = useMemo(() => {
    if (!client) return [];
    return searchedRecords.filter((record) => {
      const kindMatch =
        kind === "all" ||
        (kind === "requests" && (record.kind === "seeker" || record.kind === "request")) ||
        (kind === "listings" && record.kind === "listing") ||
        (kind === "leads" && record.kind === "lead");
      return kindMatch;
    });
  }, [searchedRecords, kind]);

  const sections = useMemo(() =>
    KIND_ORDER.map(({ key, labelKey }) => ({
      key,
      labelKey,
      records: visibleRecords.filter((record) => record.kind === key),
    })).filter((section) => section.records.length > 0),
    [visibleRecords],
  );

  // Counts follow the search term, so a badge never promises rows the list
  // below cannot show.
  const searchedCounts = useMemo(() => {
    const counts = { request: 0, seeker: 0, listing: 0, lead: 0 };
    for (const record of searchedRecords) counts[record.kind] += 1;
    return counts;
  }, [searchedRecords]);

  const filterOptions: { value: ClientKindFilter; labelKey: string; count: number }[] = useMemo(() => [
    { value: "all", labelKey: "clients.filterAll", count: searchedRecords.length },
    {
      value: "requests",
      labelKey: "clients.kindRequests",
      count: searchedCounts.seeker + searchedCounts.request,
    },
    { value: "listings", labelKey: "clients.kindListings", count: searchedCounts.listing },
    { value: "leads", labelKey: "clients.kindLeads", count: searchedCounts.lead },
  ], [searchedRecords, searchedCounts]);

  if (!hasAccess) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">
        {t("common.noScreenAccess")}
      </div>
    );
  }

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorBlock error={error} />;
  if (!client) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">
        {t("error.notFound")}
      </div>
    );
  }

  return (
    <div>
      <Link
        to="/app/clients"
        search={{ q, page, sort, kind }}
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("common.back")}
      </Link>

      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary/10 text-xl font-semibold text-primary">
              {client.name.charAt(0)}
            </div>
            <div>
              <h2 className="font-display text-2xl font-semibold">{client.name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                {client.phones.map((phone, index) => (
                  <span key={index} className="inline-flex items-center gap-1.5">
                    <CopyNumber phone={phone} className="text-foreground" />
                    <a
                      href={waHref(phone)}
                      target="_blank"
                      rel="noreferrer"
                      title={t("clients.whatsapp")}
                      aria-label={t("clients.whatsapp")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-green-600"
                    >
                      <WhatsAppIcon className="h-3.5 w-3.5" />
                    </a>
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {searchedCounts.seeker > 0 && (
              <Badge variant="outline">
                {t("clients.kindSeekers")} {searchedCounts.seeker}
              </Badge>
            )}
            {searchedCounts.listing > 0 && (
              <Badge variant="outline">
                {t("clients.kindListings")} {searchedCounts.listing}
              </Badge>
            )}
            {searchedCounts.lead > 0 && (
              <Badge variant="outline">
                {t("clients.kindLeads")} {searchedCounts.lead}
              </Badge>
            )}
            {searchedCounts.request > 0 && (
              <Badge variant="outline">
                {t("clients.kindRequests")} {searchedCounts.request}
              </Badge>
            )}
            <div className="flex flex-wrap gap-1 px-2 border-l border-border ml-2">
              <Button
                onClick={() =>
                  navigate({
                    to: "/app/residential-seekers",
                    search: {
                      create: "true",
                      source: `/app/clients/${id}`,
                      prefillFullName: client.name,
                      prefillMobile: client.phones[1] ?? "",
                      prefillMobile2: client.phones[0] ?? "",
                    },
                  })
                }
              >
                <Plus className="me-1 h-4 w-4" />
                {t("clients.createSeeker")}
              </Button>
              <Button
                onClick={() =>
                  navigate({
                    to: "/app/listings",
                    search: {
                      create: "true",
                      source: `/app/clients/${id}`,
                      prefillOwnerName: client.name,
                      prefillMobile1: client.phones[1] ?? "",
                      prefillMobile2: client.phones[0] ?? "",
                    },
                  })
                }
              >
                <Plus className="me-1 h-4 w-4" />
                {t("clients.createListing")}
              </Button>
            </div>
          </div>
        </div>
        </div>

      <div className="mt-4 space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="min-w-[220px] sm:max-w-sm">
          <Label htmlFor="client-records-q" className="text-xs font-medium">
            {t("clients.searchSerial")}
          </Label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="client-records-q"
              value={inputQ}
              onChange={(e) => setInputQDebounced(e.target.value)}
              className="w-full ps-9"
              placeholder={t("clients.searchSerial")}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {filterOptions.map((option) => (
            <Button
              key={option.value}
              size="sm"
              variant={kind === option.value ? "default" : "outline"}
              onClick={() => setKind(option.value)}
            >
              {t(option.labelKey)} {option.count}
            </Button>
          ))}
        </div>
      </div>

      {sections.length === 0 ? (
        <div className="mt-4">
          <EmptyState message={t("clients.noRecords")} icon={<User className="h-8 w-8" />} />
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {visibleRecords.length < client.count && (
            <div className="text-sm text-muted-foreground">
              {t("clients.records", { count: visibleRecords.length })}
            </div>
          )}
          {sections.map((section) => (
            <SectionGroup
              key={section.key}
              sectionKey={section.key}
              labelKey={section.labelKey}
              records={section.records}
              pageSize={SECTION_PAGE_SIZE}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Renders one collapsible section with its own show-more pagination. */
function SectionGroup({
  sectionKey,
  labelKey,
  records,
  pageSize,
}: {
  sectionKey: string;
  labelKey: string;
  records: ClientRecord[];
  pageSize: number;
}) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(pageSize);
  // Reset when records change (new search/filter applied)
  useEffect(() => { setShown(pageSize); }, [records, pageSize]);
  const visible = records.slice(0, shown);
  const hasMore = shown < records.length;

  return (
    <details key={sectionKey} open className="group/details">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm font-semibold text-foreground/80 [&::-webkit-details-marker]:hidden">
        <span>
          {t("clients.sectionTitle", {
            kind: t(labelKey),
            count: records.length,
          })}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open/details:rotate-180" />
      </summary>
      <div className="mt-2 space-y-2">
        {visible.map((record) => (
          <RecordRow key={`${record.kind}-${record.id}`} record={record} />
        ))}
        {hasMore && (
          <button
            type="button"
            onClick={() => setShown((n) => n + pageSize)}
            className="w-full rounded-lg border border-dashed border-border py-2 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors"
          >
            {t("common.showMore", { defaultValue: "Show more" })} ({records.length - shown})
          </button>
        )}
      </div>
    </details>
  );
}

/** Maps stored enum values to their i18n key, so English literals render in the active language. */
const ENUM_FIELD_MAP: Record<string, { namespace: string; map: Record<string, string> }> = {
  listingCategory: {
    namespace: "listingCategory",
    map: { commercial: "Commercial", residential: "Residential" },
  },
  listingStatus: {
    namespace: "commercialListingStatus",
    map: { available: "Available", occupied: "Occupied", unavailable: "Unavailable" },
  },
  listingType: {
    namespace: "listingType",
    map: { rental: "Rental", sale: "Sale" },
  },
  status: {
    namespace: "requestStatus",
    map: {
      new: "New",
      "in progress": "In Progress",
      completed: "Completed",
      cancelled: "Cancelled",
    },
  },
  requestType: {
    namespace: "requestType",
    map: { rental: "Rental", purchase: "Purchase", sell: "Sell" },
  },
  propertyType: {
    namespace: "propertyType",
    map: {
      apartment: "Apartment",
      furnishedapartment: "FurnishedApartment",
      villa: "Villa",
      office: "Office",
      land: "Land",
      shop: "Shop",
      warehouse: "Warehouse",
      showroom: "Showroom",
      building: "Building",
      resthouse: "RestHouse",
      other: "Other",
    },
  },
  intent: {
    namespace: "intent",
    map: { buy: "Buy", rent: "Rent", sell: "Sell", letout: "LetOut" },
  },
  leadStatus: {
    namespace: "leadStatus",
    map: {
      new: "New",
      contacted: "Contacted",
      qualified: "Qualified",
      closedlost: "ClosedLost",
      closedwon: "ClosedWon",
    },
  },
};

function fieldValueLabel(t: (key: string) => string, label: string, value: string): string {
  const field = ENUM_FIELD_MAP[label];
  if (!field) return value;
  const key = field.map[value.toLowerCase()];
  if (!key) return value;
  return t(`${field.namespace}.${key}`);
}

const RecordRow = memo(function RecordRow({ record }: { record: ClientRecord }) {
  const { t } = useTranslation();
  const headline = recordHeadline(record);
  const statusLabel = STATUS_LABEL_BY_KIND[record.kind];
  const statusField = record.fields.find((field) => field.label === statusLabel);
  const remainingFields = statusField
    ? record.fields.filter((field) => field !== statusField)
    : record.fields;

  const content = (
    <div className="rounded-xl border border-border bg-card p-3.5 shadow-sm transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {headline.value && (
            <div className="truncate font-semibold">
              {fieldValueLabel(t, headline.label, headline.value)}
            </div>
          )}
          <div className="mt-0.5 font-mono text-xs text-muted-foreground">
            {formatDate(record.createdAt)}
          </div>
        </div>
        {statusField?.value && (
          <StatusBadge tone={statusTone(record.kind, statusField.value)}>
            {fieldValueLabel(t, statusField.label, statusField.value)}
          </StatusBadge>
        )}
      </div>
      {remainingFields.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {remainingFields.map((field) => (
            <span key={field.label}>
              <span className="font-medium text-foreground/80">
                {t(`clients.field.${field.label}`)}:
              </span>{" "}
              {fieldValueLabel(t, field.label, field.value)}
            </span>
          ))}
        </div>
      )}
    </div>
  );

  if (!record.link) return content;
  return (
    <Link
      to={record.link.to as never}
      search={record.link.search as never}
      className="block transition-colors hover:ring-1 hover:ring-ring"
    >
      {content}
    </Link>
  );
});

export default ClientDetailPage;
