import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  api,
  fetchActivityLogs,
  fetchActivityLogObjectTypes,
  fetchActivityLogSummary,
  getStoredToken,
  type ActivityLogDetail,
  type ActivityLogItem,
  type UserDto,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePageSize } from "@/hooks/use-page-size";
import { PageSizeSelect } from "@/components/PageSizeSelect";
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/PageHeader";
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
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  RotateCcw,
  TrendingUp,
  Users,
} from "lucide-react";
import { formatDateTime12h, formatNumber } from "@/lib/format";
import {
  dayKey,
  dayLabel,
  fieldLabel,
  formatDetailValue,
  objectLabel,
  objectTypeLabel,
  specialFieldText,
  userInitials,
  userRoleLabel,
  verbLabel,
  visibleDetails,
} from "@/lib/activityFormat";

export const Route = createFileRoute("/app/activity-log")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    if (!getStoredToken()) throw redirect({ to: "/login" });
  },
  component: ActivityLogPage,
});

function ActivityLogPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  const isAdmin = auth.hasRole("Admin");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize(25);
  const [userId, setUserId] = useState("all");
  const [verb, setVerb] = useState("all");
  const [objectType, setObjectType] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const users = useQuery({
    queryKey: ["activity-log-users"],
    queryFn: () => api<UserDto[]>("/users"),
    enabled: isAdmin,
  });

  const objectTypes = useQuery({
    queryKey: ["activity-log-object-types"],
    queryFn: () => fetchActivityLogObjectTypes(),
    enabled: isAdmin,
  });

  const activity = useQuery({
    queryKey: ["activity-logs", page, pageSize, userId, verb, objectType, from, to, search],
    queryFn: () =>
      fetchActivityLogs({
        page,
        pageSize,
        userId: userId === "all" ? undefined : Number(userId),
        verb: verb === "all" ? undefined : verb,
        objectType: objectType === "all" ? undefined : objectType,
        from: from || undefined,
        to: to || undefined,
        search: search.trim() || undefined,
      }),
    enabled: isAdmin,
  });

  const summary = useQuery({
    queryKey: ["activity-logs-summary", userId, verb, objectType, from, to, search],
    queryFn: () =>
      fetchActivityLogSummary({
        userId: userId === "all" ? undefined : Number(userId),
        verb: verb === "all" ? undefined : verb,
        objectType: objectType === "all" ? undefined : objectType,
        from: from || undefined,
        to: to || undefined,
        search: search.trim() || undefined,
      }),
    enabled: isAdmin,
  });

  const filterByEmployee = (employeeUserId: number | null) => {
    if (employeeUserId == null) return;
    setUserId(String(employeeUserId));
    setPage(1);
  };

  const resetFilters = () => {
    setUserId("all");
    setVerb("all");
    setObjectType("all");
    setFrom("");
    setTo("");
    setSearch("");
    setPage(1);
  };

  const toggleExpanded = (id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const grouped = useMemo(() => {
    const items = activity.data?.items ?? [];
    const groups: { key: string; label: string; items: ActivityLogItem[] }[] = [];
    for (const item of items) {
      const key = dayKey(item.occurredAt);
      let group = groups[groups.length - 1];
      if (!group || group.key !== key) {
        group = { key, label: dayLabel(item.occurredAt, t), items: [] };
        groups.push(group);
      }
      group.items.push(item);
    }
    return groups;
  }, [activity.data, t]);

  const totalPages = activity.data ? Math.ceil(activity.data.totalCount / pageSize) : 0;

  return (
    <div>
      <PageHeader title={t("activityLog.pageTitle")} subtitle={t("activityLog.subtitle")} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="space-y-1.5">
          <Label>{t("activityLog.allUsers")}</Label>
          <Select
            value={userId}
            onValueChange={(v) => {
              setUserId(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("activityLog.allUsers")}</SelectItem>
              {(users.data ?? []).map((user) => (
                <SelectItem key={user.id} value={String(user.id)}>
                  {user.username}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>{t("activityLog.allActions")}</Label>
          <Select
            value={verb}
            onValueChange={(v) => {
              setVerb(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("activityLog.allActions")}</SelectItem>
              <SelectItem value="Created">{verbLabel("Created", t)}</SelectItem>
              <SelectItem value="Updated">{verbLabel("Updated", t)}</SelectItem>
              <SelectItem value="Deleted">{verbLabel("Deleted", t)}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>{t("activityLog.allObjectTypes")}</Label>
          <Select
            value={objectType}
            onValueChange={(v) => {
              setObjectType(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("activityLog.allObjectTypes")}</SelectItem>
              {(objectTypes.data ?? []).map((type) => (
                <SelectItem key={type} value={type}>
                  {objectTypeLabel(type, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="activity-from">{t("activityLog.fromDate")}</Label>
          <Input
            id="activity-from"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="activity-to">{t("activityLog.toDate")}</Label>
          <Input
            id="activity-to"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="activity-search">{t("common.search")}</Label>
          <Input
            id="activity-search"
            value={search}
            placeholder={t("activityLog.searchPlaceholder")}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <section className="mb-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-lg font-semibold">
            {t("activityLog.analyticsTitle")}
          </h3>
          <span className="text-xs text-muted-foreground">
            {t("activityLog.analyticsSubtitle")}
          </span>
        </div>

        {summary.isLoading ? (
          <LoadingBlock />
        ) : summary.error ? (
          <ErrorBlock error={summary.error} message={(summary.error as Error)?.message} />
        ) : summary.data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <SummaryCard
                icon={<Activity className="h-5 w-5" />}
                label={t("activityLog.totalActions")}
                value={formatNumber(summary.data.totalActions)}
                accent
              />
              <SummaryCard
                icon={<Users className="h-5 w-5" />}
                label={t("activityLog.activeEmployees")}
                value={formatNumber(summary.data.activeEmployees)}
              />
              <SummaryCard
                icon={<TrendingUp className="h-5 w-5" />}
                label={t("activityLog.avgActionsPerEmployee")}
                value={formatNumber(summary.data.averageActionsPerEmployee)}
              />
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
              <div className="border-b border-border px-4 py-3">
                <h4 className="text-sm font-semibold">{t("activityLog.employeeBreakdown")}</h4>
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[720px]">
                  <div className="grid grid-cols-[minmax(0,1.6fr)_repeat(3,0.6fr)_0.7fr_minmax(0,1.4fr)] gap-3 border-b border-border bg-muted/40 px-4 py-2.5 text-xs font-medium text-muted-foreground">
                    <div>{t("activityLog.employee")}</div>
                    <div className="text-end">{t("activityLog.createdCount")}</div>
                    <div className="text-end">{t("activityLog.updatedCount")}</div>
                    <div className="text-end">{t("activityLog.deletedCount")}</div>
                    <div className="text-end">{t("activityLog.totalColumn")}</div>
                    <div className="text-end">{t("activityLog.lastActive")}</div>
                  </div>
                  {summary.data.employees.length === 0 ? (
                    <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                      {t("activityLog.noActivityInPeriod")}
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {summary.data.employees.map((employee) => {
                        const filterable = employee.userId != null;
                        return (
                          <button
                            key={`${employee.userId ?? "none"}-${employee.username}`}
                            type="button"
                            disabled={!filterable}
                            title={filterable ? t("activityLog.filterByEmployee") : undefined}
                            onClick={() => filterByEmployee(employee.userId)}
                            className={`grid w-full grid-cols-[minmax(0,1.6fr)_repeat(3,0.6fr)_0.7fr_minmax(0,1.4fr)] items-center gap-3 px-4 py-3 text-start text-sm ${
                              filterable ? "cursor-pointer hover:bg-muted/40" : "cursor-default"
                            } ${employee.userId != null && String(employee.userId) === userId ? "bg-primary/5" : ""}`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium">{employee.username}</div>
                              <div className="truncate text-xs text-muted-foreground">
                                {userRoleLabel(employee.userRole, t)}
                              </div>
                            </div>
                            <div className="text-end tabular-nums">{employee.createdCount}</div>
                            <div className="text-end tabular-nums">{employee.updatedCount}</div>
                            <div className="text-end tabular-nums">{employee.deletedCount}</div>
                            <div className="text-end font-semibold tabular-nums">
                              {employee.totalActions}
                            </div>
                            <div className="text-end text-xs text-muted-foreground">
                              {employee.lastActiveAt
                                ? formatDateTime12h(employee.lastActiveAt)
                                : "—"}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : null}
      </section>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={resetFilters}>
            <RotateCcw className="me-1 h-3.5 w-3.5" />
            {t("activityLog.resetFilters")}
          </Button>
          <span className="text-sm text-muted-foreground">
            {t("activityLog.totalCount", { count: activity.data?.totalCount ?? 0 })}
          </span>
        </div>
      </div>

      {activity.isLoading ? (
        <LoadingBlock />
      ) : activity.error ? (
        <ErrorBlock error={activity.error} message={(activity.error as Error)?.message} />
      ) : grouped.length === 0 ? (
        <EmptyState message={t("activityLog.empty")} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          {grouped.map((group) => (
            <div key={group.key}>
              <div className="border-b border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">
                {group.label}
              </div>
              <div className="divide-y divide-border">
                {group.items.map((item) => {
                  const details = visibleDetails(item);
                  const isOpen = expanded.has(item.id);
                  const label = objectLabel(item);
                  return (
                    <div key={item.id} className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                          {userInitials(item.username)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm leading-5">
                            <span className="font-medium">{item.username || "-"}</span>{" "}
                            <span className="text-muted-foreground">
                              {verbLabel(item.verb, t)} {objectTypeLabel(item.objectType, t)}
                            </span>
                            {label && <span className="font-medium"> {label}</span>}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                            <span>{formatDateTime12h(item.occurredAt)}</span>
                            {item.userRole && <span>· {userRoleLabel(item.userRole, t)}</span>}
                            {details.length > 0 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 gap-1 border-primary/40 px-2.5 text-xs text-primary hover:bg-primary/10 hover:text-primary"
                                onClick={() => toggleExpanded(item.id)}
                              >
                                {isOpen ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                                {isOpen
                                  ? t("activityLog.hideDetails")
                                  : t("activityLog.showDetails")}
                              </Button>
                            )}
                          </div>
                          {details.length > 0 && isOpen && (
                            <ul className="mt-2 space-y-1 rounded-lg bg-muted/40 px-3 py-2 text-xs">
                              {details.map((detail, index) => (
                                <DetailRow
                                  key={`${detail.field}-${index}`}
                                  detail={detail}
                                  objectType={item.objectType}
                                />
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <PageSizeSelect
            value={pageSize}
            onChange={(v) => {
              setPageSize(v);
              setPage(1);
            }}
          />
          <div className="flex items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 text-sm text-muted-foreground">
              {t("activityLog.pageInfo", { page, total: totalPages })}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  accent,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border border-border bg-card p-4 shadow-card ${accent ? "ring-1 ring-gold/20" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={`grid h-10 w-10 place-items-center rounded-xl ${accent ? "bg-gold-gradient text-gold-foreground" : "bg-muted text-foreground/70"}`}
        >
          {icon}
        </span>
        <div className="text-end">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
          <div className="mt-1 font-display text-xl font-semibold tabular-nums tracking-tight">
            {value}
          </div>
        </div>
      </div>
    </div>
  );
}

function DetailRow({ detail, objectType }: { detail: ActivityLogDetail; objectType: string }) {
  const { t } = useTranslation();
  const special = specialFieldText(detail.field, detail.newValue, t);
  if (special) {
    return <li className="text-muted-foreground">{special}</li>;
  }

  const label = fieldLabel(detail.field, t);
  const oldText =
    detail.oldValue != null
      ? formatDetailValue(detail.field, detail.oldValue, t, objectType)
      : null;
  const newText =
    detail.newValue != null
      ? formatDetailValue(detail.field, detail.newValue, t, objectType)
      : null;

  return (
    <li className="flex flex-wrap gap-x-1.5">
      <span className="font-medium">{label}:</span>
      {oldText != null && newText != null ? (
        <>
          <span className="text-muted-foreground line-through decoration-muted-foreground/50">
            {oldText}
          </span>
          <span className="text-muted-foreground">→</span>
          <span>{newText}</span>
        </>
      ) : oldText != null ? (
        <span>{oldText}</span>
      ) : (
        <span>{newText}</span>
      )}
    </li>
  );
}
