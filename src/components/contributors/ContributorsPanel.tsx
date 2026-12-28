import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/DataTable";
import { ConfirmDialog } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ContributorDialog } from "@/components/contributors/ContributorDialog";
import {
  createContributor,
  deleteContributor,
  fetchContributors,
  updateContributor,
  type Contributor,
  type ContributorInput,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getFriendlyErrorMessage } from "@/lib/errorUtils";
import { formatDate } from "@/lib/format";
import { matchesTextOrPhoneQuery } from "@/lib/search";

export function ContributorsPanel() {
  const { t } = useTranslation();
  const auth = useAuth();
  const qc = useQueryClient();

  const canManage = auth.hasRole("Admin");
  const canDelete = canManage;

  const list = useQuery({
    queryKey: ["contributors"],
    queryFn: fetchContributors,
    enabled: canManage,
  });

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Contributor | null>(null);
  const [deleting, setDeleting] = useState<Contributor | null>(null);
  const [search, setSearch] = useState("");

  const upsert = useMutation({
    mutationFn: async (vals: ContributorInput & { id?: string }) => {
      const { id, ...input } = vals;
      if (id) return updateContributor(id, input);
      return createContributor(input);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contributors"] });
      toast.success(t("common.success"));
      setCreating(false);
      setEditing(null);
    },
    onError: (e: unknown) => toast.error(getFriendlyErrorMessage(e, t)),
  });

  const del = useMutation({
    mutationFn: (id: string) => deleteContributor(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contributors"] });
      toast.success(t("common.deleted"));
      setDeleting(null);
    },
    onError: (e: unknown) => toast.error(getFriendlyErrorMessage(e, t)),
  });

  const cols: Column<Contributor>[] = [
    {
      key: "name",
      header: t("contributors.name"),
      cell: (r) => <span className="font-medium">{r.name}</span>,
    },
    {
      key: "type",
      header: t("contributors.type"),
      cell: (r) => r.contributorType,
    },
    {
      key: "category",
      header: t("contributors.category"),
      cell: (r) => r.category,
    },
    {
      key: "phone",
      header: t("contributors.phone"),
      cell: (r) => <span dir="ltr">{r.phone}</span>,
    },
    {
      key: "activity",
      header: t("contributors.activity"),
      cell: (r) => r.activity ?? "—",
    },
    {
      key: "created",
      header: t("common.createdAt"),
      cell: (r) => formatDate(r.createdAt),
    },
  ];

  const filtered = useMemo(() => {
    let result = list.data ?? [];
    if (search.trim()) {
      result = result.filter((c) =>
        matchesTextOrPhoneQuery(
          [c.name, c.contributorType, c.category, c.activity ?? ""],
          [c.phone],
          search,
        ),
      );
    }
    return [...result].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [list.data, search]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Input
          placeholder={t("contributors.searchPlaceholder")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        {canManage && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="me-1 h-4 w-4" /> {t("contributors.add")}
          </Button>
        )}
      </div>

      <DataTable
        columns={cols}
        rows={filtered}
        loading={list.isLoading}
        error={list.error}
        rowKey={(r) => r.id}
        onRowClick={canManage ? (r) => setEditing(r) : undefined}
        onEdit={canManage ? (r) => setEditing(r) : undefined}
        onDelete={canDelete ? (r) => setDeleting(r) : undefined}
      />

      <ContributorDialog
        open={creating || !!editing}
        onOpenChange={(v) => {
          if (!v) {
            setCreating(false);
            setEditing(null);
          }
        }}
        contributor={editing}
        submitting={upsert.isPending}
        onSubmit={(vals) => upsert.mutate({ ...vals, id: editing?.id })}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={t("common.delete")}
        description={deleting?.name ?? t("contributors.tabContributors")}
        confirmLabel={t("common.delete")}
        destructive
        loading={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}
