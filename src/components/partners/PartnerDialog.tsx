import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { FileManager, type PhotoDraft } from "@/components/FileManager";
import { PhoneField } from "@/components/form/PhoneField";
import { type Partner } from "@/lib/api";
import { CONTRIBUTOR_CATEGORIES } from "@/lib/contributors";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const EMPTY_SELECT = "__none__";

export function FormField({
  id,
  label,
  defaultValue,
  type = "text",
  required = false,
}: {
  id: string;
  label: string;
  defaultValue?: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} type={type} defaultValue={defaultValue} required={required} />
    </div>
  );
}

export function PartnerDialog({
  open,
  onOpenChange,
  partner,
  defaultIsContributor = false,
  defaultContributorCategory = "",
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  partner: Partner | null;
  defaultIsContributor?: boolean;
  defaultContributorCategory?: string;
  onSubmit: (vals: {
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
    photos?: File[] | null;
    removePhotoUrls?: string[] | null;
  }) => void;
  submitting?: boolean;
}) {
  const { t } = useTranslation();
  const [partnerType, setPartnerType] = useState<string>(partner?.partnerType ?? "فرد");
  const [isContributor, setIsContributor] = useState(
    partner?.isContributor ?? defaultIsContributor,
  );
  const [contributorCategory, setContributorCategory] = useState(
    partner?.contributorCategory ?? defaultContributorCategory,
  );
  const [photoDraft, setPhotoDraft] = useState<PhotoDraft>({ files: [], removedUrls: [] });

  useEffect(() => {
    if (!open) return;
    setPartnerType(partner?.partnerType ?? "فرد");
    setIsContributor(partner?.isContributor ?? defaultIsContributor);
    setContributorCategory(partner?.contributorCategory ?? defaultContributorCategory);
  }, [open, partner, defaultIsContributor, defaultContributorCategory]);

  const key = `${partner?.id ?? "new"}-${open}`;
  return (
    <FormDialog
      key={key}
      open={open}
      onOpenChange={onOpenChange}
      title={partner ? t("common.edit") : t("common.add")}
      submitting={submitting}
      size="lg"
      onSubmit={(e) => {
        e.preventDefault();
        if (isContributor && !contributorCategory) {
          toast.error(t("contributors.categoryRequired"));
          return;
        }
        const fd = new FormData(e.currentTarget);
        const phone = String(fd.get("phone") ?? "").trim();
        if (isContributor && !phone) {
          toast.error(t("contributors.phoneRequired"));
          return;
        }
        onSubmit({
          fullName: String(fd.get("fullName") ?? ""),
          phone: phone || undefined,
          email: String(fd.get("email") ?? "") || undefined,
          nationalId: String(fd.get("nationalId") ?? "") || undefined,
          falLicenseNumber: String(fd.get("falLicenseNumber") ?? "") || undefined,
          commercialRegistrationNumber:
            String(fd.get("commercialRegistrationNumber") ?? "") || undefined,
          location: String(fd.get("location") ?? "") || undefined,
          notes: String(fd.get("notes") ?? "") || undefined,
          partnerType: String(fd.get("partnerType") ?? "") || undefined,
          companyName: String(fd.get("companyName") ?? "") || undefined,
          isContributor,
          contributorCategory: isContributor ? contributorCategory : undefined,
          activity: isContributor ? String(fd.get("activity") ?? "") || undefined : undefined,
          photos: photoDraft.files.length > 0 ? photoDraft.files : null,
          removePhotoUrls: photoDraft.removedUrls.length > 0 ? photoDraft.removedUrls : null,
        });
      }}
    >
      <FormField
        id="fullName"
        label={t("common.fullName")}
        defaultValue={partner?.fullName}
        required
      />
      <div className="space-y-2">
        <Label>{t("common.partnerType")}</Label>
        <RadioGroup
          name="partnerType"
          value={partnerType}
          onValueChange={setPartnerType}
          className="flex gap-4"
        >
          <div className="flex items-center space-x-2 space-x-reverse">
            <RadioGroupItem value="فرد" id="type-individual" />
            <Label htmlFor="type-individual">فرد</Label>
          </div>
          <div className="flex items-center space-x-2 space-x-reverse">
            <RadioGroupItem value="منشأة" id="type-facility" />
            <Label htmlFor="type-facility">منشأة</Label>
          </div>
        </RadioGroup>
      </div>
      {partnerType === "منشأة" && (
        <FormField
          id="companyName"
          label={t("common.companyName")}
          defaultValue={partner?.companyName ?? ""}
        />
      )}
      <div className="flex items-center gap-2">
        <Checkbox
          id="isContributor"
          checked={isContributor}
          onCheckedChange={(value) => setIsContributor(value === true)}
        />
        <Label htmlFor="isContributor">{t("contributors.isContributor")}</Label>
      </div>
      {isContributor && (
        <>
          <div className="space-y-2">
            <Label htmlFor="contributorCategory">{t("contributors.category")}</Label>
            <Select
              value={contributorCategory || EMPTY_SELECT}
              onValueChange={(value) => setContributorCategory(value === EMPTY_SELECT ? "" : value)}
            >
              <SelectTrigger id="contributorCategory">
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
          <FormField
            id="activity"
            label={t("contributors.activity")}
            defaultValue={partner?.activity ?? ""}
          />
        </>
      )}
      <PhoneField id="phone" label={t("common.phone")} defaultValue={partner?.phone ?? ""} readOnly={false} />
      <FormField id="email" label={t("common.email")} type="email" defaultValue={partner?.email ?? ""} />
      <FormField id="nationalId" label={t("common.nationalId")} defaultValue={partner?.nationalId ?? ""} />
      <FormField id="falLicenseNumber" label={t("common.falLicenseNumber")} defaultValue={partner?.falLicenseNumber ?? ""} />
      <FormField id="commercialRegistrationNumber" label={t("common.commercialRegistrationNumber")} defaultValue={partner?.commercialRegistrationNumber ?? ""} />
      <FormField id="location" label={t("common.partnerLocation")} defaultValue={partner?.location ?? ""} />
      {partner?.id && (
        <div className="rounded-lg border border-border bg-muted/30 p-4">
          <FileManager
            urls={partner.photoUrls ?? []}
            alt={partner.fullName}
            onDraftChange={setPhotoDraft}
          />
        </div>
      )}
      <FormField id="notes" label={t("common.notes")} defaultValue={partner?.notes ?? ""} />
    </FormDialog>
  );
}
