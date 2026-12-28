import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type Contributor, type ContributorInput } from "@/lib/api";
import {
  CONTRIBUTOR_CATEGORIES,
  CONTRIBUTOR_TYPE_FACILITY,
  CONTRIBUTOR_TYPE_INDIVIDUAL,
} from "@/lib/contributors";

const EMPTY_SELECT = "__none__";

export function ContributorDialog({
  open,
  onOpenChange,
  contributor,
  defaultCategory,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  contributor: Contributor | null;
  defaultCategory?: string;
  onSubmit: (vals: ContributorInput) => void;
  submitting?: boolean;
}) {
  const { t } = useTranslation();
  const [contributorType, setContributorType] = useState(
    contributor?.contributorType ?? CONTRIBUTOR_TYPE_INDIVIDUAL,
  );
  const [category, setCategory] = useState(contributor?.category ?? defaultCategory ?? "");

  useEffect(() => {
    if (!open) return;
    setContributorType(contributor?.contributorType ?? CONTRIBUTOR_TYPE_INDIVIDUAL);
    setCategory(contributor?.category ?? defaultCategory ?? "");
  }, [open, contributor, defaultCategory]);

  return (
    <FormDialog
      key={`${contributor?.id ?? "new"}-${defaultCategory ?? ""}-${open}`}
      open={open}
      onOpenChange={onOpenChange}
      title={contributor ? t("contributors.edit") : t("contributors.add")}
      submitting={submitting}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const name = String(fd.get("name") ?? "").trim();
        const phone = String(fd.get("phone") ?? "").trim();
        const activity = String(fd.get("activity") ?? "").trim();

        if (!name) {
          toast.error("الاسم مطلوب.");
          return;
        }
        if (!phone) {
          toast.error("رقم التليفون مطلوب.");
          return;
        }
        if (!category) {
          toast.error("يرجى اختيار صفة المساهم.");
          return;
        }

        onSubmit({
          contributorType,
          name,
          phone,
          activity: activity || undefined,
          category,
        });
      }}
    >
      <div className="space-y-2">
        <Label>{t("contributors.type")}</Label>
        <RadioGroup
          name="contributorType"
          value={contributorType}
          onValueChange={setContributorType}
          className="flex gap-4"
        >
          <div className="flex items-center space-x-2 space-x-reverse">
            <RadioGroupItem value={CONTRIBUTOR_TYPE_INDIVIDUAL} id="contributor-type-individual" />
            <Label htmlFor="contributor-type-individual">{t("contributors.typeIndividual")}</Label>
          </div>
          <div className="flex items-center space-x-2 space-x-reverse">
            <RadioGroupItem value={CONTRIBUTOR_TYPE_FACILITY} id="contributor-type-facility" />
            <Label htmlFor="contributor-type-facility">{t("contributors.typeFacility")}</Label>
          </div>
        </RadioGroup>
      </div>

      <div className="space-y-2">
        <Label htmlFor="contributor-name">{t("contributors.name")}</Label>
        <Input id="contributor-name" name="name" defaultValue={contributor?.name ?? ""} required />
      </div>

      <div className="space-y-2">
        <Label htmlFor="contributor-phone">{t("contributors.phone")}</Label>
        <Input
          id="contributor-phone"
          name="phone"
          type="tel"
          defaultValue={contributor?.phone ?? ""}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="contributor-category">{t("contributors.category")}</Label>
        <Select
          value={category || EMPTY_SELECT}
          onValueChange={(v) => setCategory(v === EMPTY_SELECT ? "" : v)}
        >
          <SelectTrigger id="contributor-category">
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
      </div>

      <div className="space-y-2">
        <Label htmlFor="contributor-activity">{t("contributors.activity")}</Label>
        <Input
          id="contributor-activity"
          name="activity"
          defaultValue={contributor?.activity ?? ""}
        />
      </div>
    </FormDialog>
  );
}
