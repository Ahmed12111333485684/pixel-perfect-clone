import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useMemo, useState, type ReactNode } from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/lib/auth";
import { getVisibleNavItems } from "@/lib/navigation";
import { api, type DashboardSummary } from "@/lib/api";
import { PageHeader, ErrorBlock } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Money } from "@/components/icons/RiyalIcon";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import {
  Building2,
  Users,
  Inbox,
  ScrollText,
  Plus,
  Wallet,
  Activity,
  Bell,
  Users2,
  UserPlus,
  ClipboardList,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";

export const Route = createFileRoute("/app/")({
  component: AppHome,
});

function AppHome() {
  const auth = useAuth();
  const role = auth.user?.role;
  const permissions = auth.user?.screenPermissions ?? [];
  if (role === "Employee" && !permissions.includes("/app")) {
    return <EmployeeWelcome />;
  }
  return <Dashboard />;
}

function EmployeeWelcome() {
  const auth = useAuth();
  const { t } = useTranslation();
  const items = getVisibleNavItems(
    auth.user?.role,
    auth.user?.screenPermissions ?? [],
  ).filter((item) => item.to !== "/app");

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("dashboard.welcomeTitle")}
        subtitle={t("dashboard.welcomeSubtitle")}
      />
      {items.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">
          {t("dashboard.welcomeEmpty")}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group flex items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:-translate-y-0.5 hover:border-gold/40 hover:shadow-elegant"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground transition-colors group-hover:bg-gold-gradient group-hover:text-gold-foreground">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="font-display text-base font-semibold">{t(item.label)}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

type Period = "7d" | "30d" | "90d" | "12m";

function periodToDays(period: Period): number {
  return period === "7d" ? 7 : period === "30d" ? 30 : period === "90d" ? 90 : 365;
}

const CATEGORY_COLORS: Record<string, string> = {
  residential: "var(--primary)",
  commercial: "var(--gold)",
  mixed: "var(--success)",
  other: "var(--muted-foreground)",
};

const DEAL_TYPE_COLORS: Record<string, string> = {
  rental: "var(--primary)",
  sale: "var(--gold)",
  investment: "var(--success)",
  other: "var(--muted-foreground)",
};

const CONTRACT_STATUS_COLORS: Record<string, string> = {
  active: "var(--success)",
  expiringSoon: "var(--warning)",
  expired: "var(--destructive)",
  missingExpiry: "var(--muted-foreground)",
};

function formatTrendLabel(start: string, granularity: "day" | "week" | "month", locale: string) {
  const date = new Date(start);
  if (Number.isNaN(date.getTime())) return start;
  return granularity === "month"
    ? date.toLocaleDateString(locale, {
        month: "short",
        year: "2-digit",
        calendar: "gregory",
        numberingSystem: "latn",
      })
    : date.toLocaleDateString(locale, {
        month: "short",
        day: "numeric",
        calendar: "gregory",
        numberingSystem: "latn",
      });
}

function contractStatusPillClass(status: string) {
  if (status === "active") return "bg-success/15 text-success";
  if (status === "expiringSoon") return "bg-warning/20 text-warning-foreground";
  if (status === "expired") return "bg-destructive/15 text-destructive";
  return "bg-muted text-muted-foreground";
}

function Dashboard() {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === "ar";
  const isMobile = useIsMobile();
  const [period, setPeriod] = useState<Period>("12m");
  const days = periodToDays(period);

  const summary = useQuery({
    queryKey: ["dashboard-summary", days],
    queryFn: () => api<DashboardSummary>("/api/dashboard/summary", { query: { days } }),
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  });

  const data = summary.data;
  const can = data?.canView;
  const loading = summary.isLoading;

  const categoryLabel = (key: string) =>
    t(`dashboard.category.${key}`, { defaultValue: key });
  const dealTypeLabel = (key: string) =>
    t(`dashboard.dealType.${key}`, { defaultValue: key });
  const contractStatusLabel = (key: string) =>
    t(`dashboard.contractStatus.${key}`, { defaultValue: key });

  const trendData = useMemo(() => {
    const granularity = data?.charts.trendGranularity ?? "month";
    const locale = isRtl ? "ar-SA" : "en-US";
    return (data?.charts.activityTrend ?? []).map((point) => ({
      label: formatTrendLabel(point.start, granularity, locale),
      listings: point.listings,
      seekers: point.seekers,
      brokerageContracts: point.brokerageContracts,
    }));
  }, [data?.charts.activityTrend, data?.charts.trendGranularity, isRtl]);

  const listingCategoryData = useMemo(
    () =>
      (data?.charts.listingsByCategory ?? []).map((item) => ({
        name: categoryLabel(item.key),
        value: item.count,
        color: CATEGORY_COLORS[item.key] ?? "var(--muted-foreground)",
      })),
    [data?.charts.listingsByCategory, t],
  );

  const listingDealTypeData = useMemo(
    () =>
      (data?.charts.listingsByType ?? []).map((item) => ({
        name: dealTypeLabel(item.key),
        value: item.count,
        color: DEAL_TYPE_COLORS[item.key] ?? "var(--muted-foreground)",
      })),
    [data?.charts.listingsByType, t],
  );

  const seekerCategoryData = useMemo(
    () =>
      (data?.charts.seekersByCategory ?? []).map((item) => ({
        name: categoryLabel(item.key),
        value: item.count,
        color: CATEGORY_COLORS[item.key] ?? "var(--muted-foreground)",
      })),
    [data?.charts.seekersByCategory, t],
  );

  const seekerDealTypeData = useMemo(
    () =>
      (data?.charts.seekersByType ?? []).map((item) => ({
        name: dealTypeLabel(item.key),
        value: item.count,
        color: DEAL_TYPE_COLORS[item.key] ?? "var(--muted-foreground)",
      })),
    [data?.charts.seekersByType, t],
  );

  const contractStatusData = useMemo(
    () =>
      (data?.charts.brokerageStatus ?? []).map((item) => ({
        name: contractStatusLabel(item.key),
        value: item.count,
        color: CONTRACT_STATUS_COLORS[item.key] ?? "var(--muted-foreground)",
      })),
    [data?.charts.brokerageStatus, t],
  );

  const hasTrend = trendData.some(
    (point) => point.listings + point.seekers + point.brokerageContracts > 0,
  );

  const listingItems: ListItem[] = (data?.recent.listings ?? []).map((item) => ({
    key: item.id,
    primary: item.offerCode || `#${item.id}`,
    secondary: [
      categoryLabel(item.category),
      dealTypeLabel(item.dealType),
      item.ownerName,
      item.city,
    ]
      .filter(Boolean)
      .join(" · "),
    meta: formatDate(item.createdAt),
  }));

  const seekerItems: ListItem[] = (data?.recent.seekers ?? []).map((item) => ({
    key: item.id,
    primary: item.fullName || item.serialNumber || `#${item.id}`,
    secondary: [
      categoryLabel(item.category),
      dealTypeLabel(item.dealType),
      item.propertyType,
      item.city,
    ]
      .filter(Boolean)
      .join(" · "),
    meta: formatDate(item.createdAt),
  }));

  const contractItems: ListItem[] = (data?.recent.brokerageContracts ?? []).map((item) => ({
    key: item.id,
    primary: item.brokerageContract || item.listingOfferCode || `#${item.listingId}`,
    secondary: [
      item.listingOwnerName,
      item.expiryDate
        ? formatDate(item.expiryDate)
        : item.expiryStatus === "missingExpiry"
          ? t("dashboard.missingExpiry")
          : null,
    ]
      .filter(Boolean)
      .join(" · "),
    tail: (
      <span
        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium ${contractStatusPillClass(item.expiryStatus)}`}
      >
        {contractStatusLabel(item.expiryStatus)}
      </span>
    ),
  }));

  const notificationItems: ListItem[] = (data?.notifications?.recent ?? []).map((item) => ({
    key: item.id,
    primary:
      (isRtl ? item.title || item.titleEn : item.titleEn || item.title) || t("notifications.title"),
    secondary:
      (isRtl ? item.summary || item.summaryEn : item.summaryEn || item.summary) || undefined,
    meta: formatDateTime(item.createdAt),
    tail: !item.isRead ? (
      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
        {t("notifications.unread")}
      </span>
    ) : undefined,
  }));

  const quickActions = useMemo(() => {
    const items: Array<{ to: string; icon: ReactNode; label: string; badge?: string }> = [];
    if (!data) return items;

    if (data.scope === "partner") {
      items.push({
        to: "/partner/my-properties",
        icon: <Building2 className="h-4 w-4" />,
        label: t("nav.myProperties"),
      });
      items.push({
        to: "/partner/submit-property",
        icon: <Inbox className="h-4 w-4" />,
        label: t("nav.submitProperty"),
      });
      return items;
    }

    if (can?.listings) {
      items.push({
        to: "/app/listings",
        icon: <Plus className="h-4 w-4" />,
        label: t("dashboard.addListing"),
      });
    }
    if (can?.seekers) {
      items.push({
        to: "/app/residential-seekers",
        icon: <Inbox className="h-4 w-4" />,
        label: t("dashboard.addRequest"),
      });
    }
    if (can?.partners) {
      items.push({
        to: "/app/partners",
        icon: <UserPlus className="h-4 w-4" />,
        label: t("dashboard.managePartners"),
      });
    }
    if (can?.notifications && data.notifications) {
      items.push({
        to: "/app/notifications",
        icon: <Bell className="h-4 w-4" />,
        label: t("nav.notifications"),
        badge: data.notifications.unread > 0 ? String(data.notifications.unread) : undefined,
      });
    }
    if (data.role === "Admin" || data.role === "Employee") {
      items.push({
        to: "/app/employee-productivity",
        icon: <ClipboardList className="h-4 w-4" />,
        label:
          data.role === "Admin" ? t("productivity.pageTitle") : t("dashboard.myProductivity"),
      });
    }
    return items;
  }, [data, t]);

  const expensesMax = Math.max(...(data?.expenses?.byCategory.map((item) => item.amount) ?? []), 1);
  const productivityMax = Math.max(
    ...(data?.productivity?.byEmployee.map((item) => item.totalActions) ?? []),
    1,
  );

  return (
    <div className={isMobile ? "space-y-4" : "space-y-6"}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <PageHeader
          title={t("dashboard.title")}
          subtitle={
            data?.scope === "partner" && data.partnerName
              ? t("dashboard.partnerSubtitle", { name: data.partnerName })
              : t("dashboard.subtitle")
          }
        />
        <Tabs value={period} onValueChange={(value) => setPeriod(value as Period)}>
          <TabsList>
            <TabsTrigger value="7d">{t("dashboard.last7Days")}</TabsTrigger>
            <TabsTrigger value="30d">{t("dashboard.last30Days")}</TabsTrigger>
            <TabsTrigger value="90d">{t("dashboard.last90Days")}</TabsTrigger>
            <TabsTrigger value="12m">{t("dashboard.last12Months")}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {loading && !data ? (
        <div className="space-y-4 sm:space-y-6">
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(210px,1fr))]">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-32 w-full rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-[340px] w-full rounded-2xl" />
          <div className="grid gap-4 lg:grid-cols-2">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-64 w-full rounded-2xl" />
            ))}
          </div>
        </div>
      ) : summary.isError && !data ? (
        <div className="space-y-3">
          <ErrorBlock error={summary.error} />
          <Button variant="outline" onClick={() => summary.refetch()}>
            {t("common.refresh")}
          </Button>
        </div>
      ) : data ? (
        <>
          {summary.isError && <ErrorBlock error={summary.error} />}

          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(210px,1fr))]">
            {can?.listings && (
              <KpiCard
                label={t("dashboard.totalListings")}
                value={formatNumber(data.kpis.listings.total)}
                subtitle={t("dashboard.newInPeriodCount", {
                  count: formatNumber(data.kpis.listings.newInPeriod),
                })}
                icon={<Building2 className="h-5 w-5" />}
                accent="gold"
              />
            )}
            {can?.seekers && (
              <KpiCard
                label={t("dashboard.totalSeekers")}
                value={formatNumber(data.kpis.seekers.total)}
                subtitle={t("dashboard.newInPeriodCount", {
                  count: formatNumber(data.kpis.seekers.newInPeriod),
                })}
                icon={<Users className="h-5 w-5" />}
                tone="info"
              />
            )}
            {can?.brokerageContracts && (
              <KpiCard
                label={t("dashboard.activeBrokerageContracts")}
                value={formatNumber(data.kpis.brokerageContracts.active)}
                subtitle={t("dashboard.expiringIn30DaysCount", {
                  count: formatNumber(data.kpis.brokerageContracts.expiringSoon),
                })}
                icon={<ScrollText className="h-5 w-5" />}
                tone="success"
              />
            )}
            {can?.partners && data.kpis.partners && (
              <KpiCard
                label={t("dashboard.partnersCount")}
                value={formatNumber(data.kpis.partners.total)}
                subtitle={t("dashboard.newInPeriodCount", {
                  count: formatNumber(data.kpis.partners.newInPeriod),
                })}
                icon={<Users2 className="h-5 w-5" />}
              />
            )}
            {can?.notifications && data.notifications && (
              <KpiCard
                label={t("dashboard.unreadNotifications")}
                value={formatNumber(data.notifications.unread)}
                icon={<Bell className="h-5 w-5" />}
                tone={data.notifications.unread > 0 ? "destructive" : "success"}
              />
            )}
          </div>

          {(can?.listings || can?.brokerageContracts) && (
            <div className="grid gap-4 lg:grid-cols-2">
              {can?.listings && (
                <StatPanel
                  title={t("dashboard.totalListings")}
                  icon={<Building2 className="h-4 w-4" />}
                >
                  <DetailMetric
                    label={t("dashboard.publicListings")}
                    value={formatNumber(data.kpis.listings.publicVisible)}
                  />
                  <DetailMetric
                    label={t("dashboard.officeListings")}
                    value={formatNumber(data.kpis.listings.officeListings)}
                  />
                  <DetailMetric
                    label={t("dashboard.newInPeriod")}
                    value={formatNumber(data.kpis.listings.newInPeriod)}
                    tone="success"
                  />
                </StatPanel>
              )}
              {can?.brokerageContracts && (
                <StatPanel
                  title={t("dashboard.brokerageStatus")}
                  icon={<ScrollText className="h-4 w-4" />}
                >
                  <DetailMetric
                    label={t("dashboard.newInPeriod")}
                    value={formatNumber(data.kpis.brokerageContracts.newInPeriod)}
                    tone="success"
                  />
                  <DetailMetric
                    label={t("dashboard.expiringSoon")}
                    value={formatNumber(data.kpis.brokerageContracts.expiringSoon)}
                    tone="warning"
                  />
                  <DetailMetric
                    label={t("dashboard.expiredContracts")}
                    value={formatNumber(data.kpis.brokerageContracts.expired)}
                    tone="destructive"
                  />
                  <DetailMetric
                    label={t("dashboard.missingExpiry")}
                    value={formatNumber(data.kpis.brokerageContracts.missingExpiry)}
                  />
                </StatPanel>
              )}
            </div>
          )}

          <ChartCard
            title={t("dashboard.activityTrend")}
            hint={t("dashboard.activityTrendHint")}
          >
            {!hasTrend ? (
              <EmptyChart label={t("dashboard.noData")} />
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                  {can?.listings && (
                    <LegendChip color="var(--primary)" label={t("nav.listings")} />
                  )}
                  {can?.seekers && (
                    <LegendChip color="var(--gold)" label={t("dashboard.totalSeekers")} />
                  )}
                  {can?.brokerageContracts && (
                    <LegendChip
                      color="var(--success)"
                      label={t("dashboard.brokerageContract")}
                    />
                  )}
                </div>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={trendData} margin={{ left: -12, right: 8, top: 8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="dashboardListingsFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="dashboardSeekersFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--gold)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="var(--gold)" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="dashboardContractsFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--success)" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="var(--success)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      minTickGap={16}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickLine={false}
                      axisLine={false}
                      width={36}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    {can?.listings && (
                      <Area
                        type="monotone"
                        dataKey="listings"
                        name={t("nav.listings")}
                        stroke="var(--primary)"
                        strokeWidth={2}
                        fill="url(#dashboardListingsFill)"
                      />
                    )}
                    {can?.seekers && (
                      <Area
                        type="monotone"
                        dataKey="seekers"
                        name={t("dashboard.totalSeekers")}
                        stroke="var(--gold)"
                        strokeWidth={2}
                        fill="url(#dashboardSeekersFill)"
                      />
                    )}
                    {can?.brokerageContracts && (
                      <Area
                        type="monotone"
                        dataKey="brokerageContracts"
                        name={t("dashboard.brokerageContract")}
                        stroke="var(--success)"
                        strokeWidth={2}
                        fill="url(#dashboardContractsFill)"
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </>
            )}
          </ChartCard>

          {(can?.listings || can?.seekers || can?.brokerageContracts) && (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {can?.listings && (
                <DonutBreakdown
                  title={t("dashboard.listingsByCategory")}
                  data={listingCategoryData}
                  totalLabel={t("dashboard.allTime")}
                  empty={t("dashboard.noData")}
                />
              )}
              {can?.listings && (
                <DonutBreakdown
                  title={t("dashboard.listingsByDealType")}
                  data={listingDealTypeData}
                  totalLabel={t("dashboard.allTime")}
                  empty={t("dashboard.noData")}
                />
              )}
              {can?.seekers && (
                <DonutBreakdown
                  title={t("dashboard.requestsByCategory")}
                  data={seekerCategoryData}
                  totalLabel={t("dashboard.allTime")}
                  empty={t("dashboard.noData")}
                />
              )}
              {can?.seekers && (
                <DonutBreakdown
                  title={t("dashboard.requestsByDealType")}
                  data={seekerDealTypeData}
                  totalLabel={t("dashboard.allTime")}
                  empty={t("dashboard.noData")}
                />
              )}
              {can?.brokerageContracts && (
                <DonutBreakdown
                  title={t("dashboard.brokerageStatus")}
                  data={contractStatusData}
                  totalLabel={t("dashboard.allTime")}
                  empty={t("dashboard.noData")}
                />
              )}
            </div>
          )}

          {(can?.listings || can?.seekers || can?.brokerageContracts || can?.notifications) && (
            <div className="grid gap-4 lg:grid-cols-2">
              {can?.listings && (
                <ListCard
                  title={t("dashboard.recentListings")}
                  to="/app/listings"
                  items={listingItems}
                  empty={t("common.empty")}
                />
              )}
              {can?.seekers && (
                <ListCard
                  title={t("dashboard.recentRequests")}
                  to="/app/residential-seekers"
                  items={seekerItems}
                  empty={t("common.empty")}
                />
              )}
              {can?.brokerageContracts && (
                <ListCard
                  title={t("dashboard.expiryWatch")}
                  to="/app/listings"
                  items={contractItems}
                  empty={t("common.empty")}
                />
              )}
              {can?.notifications && data.notifications && (
                <ListCard
                  title={t("dashboard.notificationsTitle")}
                  to="/app/notifications"
                  items={notificationItems}
                  empty={t("common.empty")}
                />
              )}
            </div>
          )}

          {(data.expenses || data.productivity) && (
            <div className="grid gap-4 lg:grid-cols-3">
              {data.expenses && can?.expenses && (
                <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                        <Wallet className="h-4 w-4" />
                      </span>
                      <h3 className="font-display text-base font-semibold">
                        {t("dashboard.expensesPeriod")}
                      </h3>
                    </div>
                    <Link
                      to="/app/expenses"
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      →
                    </Link>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-background p-3">
                      <div className="text-[11px] text-muted-foreground">
                        {t("dashboard.expensesPeriod")}
                      </div>
                      <div className="mt-1 font-display text-lg font-semibold">
                        <Money amount={data.expenses.periodTotal} />
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {t("dashboard.recordsCount", {
                          count: formatNumber(data.expenses.periodCount),
                        })}
                      </div>
                    </div>
                    <div className="rounded-xl border border-border bg-background p-3">
                      <div className="text-[11px] text-muted-foreground">
                        {t("dashboard.expensesThisMonth")}
                      </div>
                      <div className="mt-1 font-display text-lg font-semibold">
                        <Money amount={data.expenses.thisMonthTotal} />
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {t("dashboard.recordsCount", {
                          count: formatNumber(data.expenses.thisMonthCount),
                        })}
                      </div>
                    </div>
                  </div>
                  {data.expenses.byCategory.length > 0 && (
                    <ul className="mt-4 space-y-3">
                      {data.expenses.byCategory.map((item) => (
                        <li key={item.category} className="space-y-1">
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="truncate">{item.category}</span>
                            <span className="shrink-0 tabular-nums text-muted-foreground">
                              {formatNumber(item.count)} · {formatNumber(item.amount)}
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-gold-gradient"
                              style={{ width: `${(item.amount / expensesMax) * 100}%` }}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {data.productivity && can?.productivity && (
                <div className="rounded-2xl border border-border bg-card p-5 shadow-card lg:col-span-2">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                        <Activity className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="font-display text-base font-semibold">
                          {t("productivity.adminTitle")}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {t("dashboard.productivityHint")}
                        </p>
                      </div>
                    </div>
                    <Link
                      to="/app/employee-productivity"
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      →
                    </Link>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <DetailMetric
                      label={t("dashboard.productivityReports")}
                      value={formatNumber(data.productivity.reports)}
                    />
                    <DetailMetric
                      label={t("dashboard.productivityEmployees")}
                      value={formatNumber(data.productivity.employees)}
                    />
                    <DetailMetric
                      label={t("dashboard.productivityActions")}
                      value={formatNumber(data.productivity.totalActions)}
                      tone="success"
                    />
                    <DetailMetric
                      label={t("dashboard.productivityToday")}
                      value={formatNumber(data.productivity.todayReports)}
                    />
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t("dashboard.productivityByEmployee")}
                      </h4>
                      {data.productivity.byEmployee.length === 0 ? (
                        <p className="py-4 text-sm text-muted-foreground">
                          {t("common.empty")}
                        </p>
                      ) : (
                        <ul className="space-y-3">
                          {data.productivity.byEmployee.map((item) => (
                            <li key={item.username} className="space-y-1">
                              <div className="flex items-center justify-between gap-3 text-sm">
                                <span className="truncate font-medium">{item.username}</span>
                                <span className="shrink-0 tabular-nums text-muted-foreground">
                                  {formatNumber(item.totalActions)}
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-muted">
                                <div
                                  className="h-full rounded-full bg-primary"
                                  style={{
                                    width: `${(item.totalActions / productivityMax) * 100}%`,
                                  }}
                                />
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {t("dashboard.productivityRecent")}
                      </h4>
                      {data.productivity.recent.length === 0 ? (
                        <p className="py-4 text-sm text-muted-foreground">
                          {t("common.empty")}
                        </p>
                      ) : (
                        <ul className="divide-y divide-border">
                          {data.productivity.recent.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between gap-3 py-2 text-sm"
                            >
                              <span className="truncate">
                                {item.username} · {formatDate(item.workDate)}
                              </span>
                              <span className="shrink-0 tabular-nums text-muted-foreground">
                                {formatNumber(item.totalActions)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {quickActions.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <h3 className="mb-3 font-display text-base font-semibold">
                {t("dashboard.quickActions")}
              </h3>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {quickActions.map((action) => (
                  <QuickAction
                    key={action.to}
                    to={action.to}
                    icon={action.icon}
                    label={action.label}
                    badge={action.badge}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

function KpiCard({
  label,
  value,
  subtitle,
  icon,
  accent,
  tone,
}: {
  label: string;
  value: ReactNode;
  subtitle?: string;
  icon: ReactNode;
  accent?: "gold";
  tone?: "success" | "info" | "destructive";
}) {
  return (
    <div
      className={`rounded-2xl border border-border bg-card p-5 shadow-card ${accent === "gold" ? "ring-1 ring-gold/30" : ""}`}
    >
      <div className="flex items-start justify-between">
        <span
          className={`grid h-10 w-10 place-items-center rounded-xl ${
            accent === "gold"
              ? "bg-gold-gradient text-gold-foreground"
              : tone === "success"
                ? "bg-success/15 text-success"
                : tone === "info"
                  ? "bg-primary/10 text-primary"
                  : tone === "destructive"
                    ? "bg-destructive/10 text-destructive"
                    : "bg-accent text-accent-foreground"
          }`}
        >
          {icon}
        </span>
      </div>
      <div className="mt-4">
        <div className="font-display text-2xl font-semibold tracking-tight">{value}</div>
        <div className="mt-1 text-xs text-muted-foreground">{label}</div>
        {subtitle && <div className="mt-0.5 text-[11px] text-muted-foreground/80">{subtitle}</div>}
      </div>
    </div>
  );
}

function StatPanel({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <div className="flex items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground">
          {icon}
        </span>
        <h3 className="font-display text-base font-semibold">{title}</h3>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{children}</div>
    </div>
  );
}

function DetailMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: "success" | "warning" | "destructive";
}) {
  const toneClass =
    tone === "success"
      ? "text-success"
      : tone === "warning"
        ? "text-warning-foreground"
        : tone === "destructive"
          ? "text-destructive"
          : "text-foreground";
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={`mt-1 font-display text-lg font-semibold tabular-nums ${toneClass}`}>
        {value}
      </div>
    </div>
  );
}

function ChartCard({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border border-border bg-card p-5 shadow-card ${className ?? ""}`}>
      <div className="mb-3">
        <h3 className="font-display text-base font-semibold">{title}</h3>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function LegendChip({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="grid h-[240px] place-items-center text-sm text-muted-foreground">{label}</div>
  );
}

interface SliceItem {
  name: string;
  value: number;
  color: string;
}

function DonutBreakdown({
  title,
  data,
  totalLabel,
  empty,
}: {
  title: string;
  data: SliceItem[];
  totalLabel: string;
  empty: string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const slices = data.filter((item) => item.value > 0);

  return (
    <ChartCard title={title}>
      {total === 0 || slices.length === 0 ? (
        <div className="grid h-[220px] place-items-center text-sm text-muted-foreground">
          {empty}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <div className="relative h-[180px] w-[180px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={2}
                  stroke="none"
                >
                  {slices.map((item, index) => (
                    <Cell key={`${item.name}-${index}`} fill={item.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-xl font-semibold tabular-nums">
                {formatNumber(total)}
              </span>
              <span className="text-[10px] text-muted-foreground">{totalLabel}</span>
            </div>
          </div>
          <ul className="w-full min-w-0 flex-1 space-y-2">
            {data.map((item, index) => (
              <li
                key={`${item.name}-${index}`}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatNumber(item.value)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}

interface ListItem {
  key: string | number;
  primary: ReactNode;
  secondary?: ReactNode;
  meta?: ReactNode;
  tail?: ReactNode;
}

function ListCard({
  title,
  to,
  items,
  empty,
}: {
  title: string;
  to: string;
  items: ListItem[];
  empty: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-base font-semibold">{title}</h3>
        <Link to={to} className="text-xs text-muted-foreground hover:text-foreground">
          →
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li key={item.key} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{item.primary}</div>
                {item.secondary && (
                  <div className="truncate text-xs text-muted-foreground">{item.secondary}</div>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 text-[11px] text-muted-foreground">
                {item.meta}
                {item.tail}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function QuickAction({
  to,
  icon,
  label,
  badge,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  badge?: string;
}) {
  return (
    <Button asChild variant="outline" className="w-full justify-between">
      <Link to={to}>
        <span className="flex items-center gap-2">
          {icon}
          {label}
        </span>
        {badge && (
          <Badge variant="secondary" className="text-[10px]">
            {badge}
          </Badge>
        )}
      </Link>
    </Button>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    color?: string;
    payload?: Record<string, unknown>;
  }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-popover p-2.5 text-xs shadow-elegant">
      {label && <div className="mb-1 font-medium">{label}</div>}
      <div className="space-y-0.5">
        {payload.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{
                background:
                  item.color ||
                  String(((item.payload as Record<string, unknown>) || {})["color"] ?? ""),
              }}
            />
            <span className="text-muted-foreground">{item.name}:</span>
            <span className="font-medium tabular-nums">
              {typeof item.value === "number" ? formatNumber(item.value) : item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
