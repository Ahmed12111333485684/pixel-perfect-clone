import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getFriendlyFieldLabel } from "@/lib/errorUtils";

function getMissingRequiredLabels(form: HTMLFormElement, fallback: string): string[] {
  const missing: string[] = [];
  const elements = Array.from(form.elements) as Array<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >;
  for (const el of elements) {
    if (el.disabled || !el.required || !el.validity.valueMissing) continue;
    let label = "";
    if (el.id) {
      label =
        form.querySelector<HTMLLabelElement>(`label[for="${el.id}"]`)?.textContent?.trim() ?? "";
    }
    if (!label && el.name) {
      label =
        form.querySelector<HTMLLabelElement>(`label[for="${el.name}"]`)?.textContent?.trim() ?? "";
    }
    if (!label) label = el.name || el.id || fallback;
    const friendly = getFriendlyFieldLabel(label.replace(/[*:]/g, "").trim());
    if (!missing.includes(friendly)) missing.push(friendly);
  }
  return missing;
}

function getInvalidLabels(form: HTMLFormElement, fallback: string): string[] {
  const invalid: string[] = [];
  const elements = Array.from(form.elements) as Array<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >;
  for (const el of elements) {
    if (el.disabled || el.validity.valid) continue;
    let label = "";
    if (el.id) {
      label =
        form.querySelector<HTMLLabelElement>(`label[for="${el.id}"]`)?.textContent?.trim() ?? "";
    }
    if (!label && el.name) {
      label =
        form.querySelector<HTMLLabelElement>(`label[for="${el.name}"]`)?.textContent?.trim() ?? "";
    }
    if (!label) label = el.name || el.id || fallback;
    const friendly = getFriendlyFieldLabel(label.replace(/[*:]/g, "").trim());
    if (!invalid.includes(friendly)) invalid.push(friendly);
  }
  return invalid;
}

interface FormDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  submitting?: boolean;
  submitLabel?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
  size?: "default" | "lg";
  readOnly?: boolean;
}

export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  onSubmit,
  submitting,
  submitLabel,
  headerActions,
  children,
  size = "default",
  readOnly,
}: FormDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onPointerDownOutside={(e) => {
          if ((e.target as Element)?.closest?.("#media-lightbox")) return;
          e.preventDefault();
        }}
        onInteractOutside={(e) => {
          // Always prevent closing the FormDialog when clicking outside
          e.preventDefault();
        }}
        className={`max-h-[90vh] overflow-y-auto rounded-xl ${size === "lg" ? "sm:max-w-2xl" : "sm:max-w-md"
          }`}
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!readOnly) {
              const form = e.currentTarget;
              const missing = getMissingRequiredLabels(form, t("common.requiredField"));
              if (missing.length > 0) {
                toast.error(`${t("common.requiredFieldsMissing")}: ${missing.join("، ")}`);
                return;
              }
              if (!form.checkValidity()) {
                const invalid = getInvalidLabels(form, t("common.requiredField"));
                toast.error(
                  invalid.length > 0
                    ? `${t("common.invalidFields")}: ${invalid.join("، ")}`
                    : t("common.invalidFields")
                );
                return;
              }
            }
            onSubmit(e);
          }}
          className="space-y-4"
        >
          {headerActions && (
            <div className="absolute right-12 top-5 z-10">{headerActions}</div>
          )}
          <DialogHeader>
            <DialogTitle className="font-display">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="space-y-4">{children}</div>
          <DialogFooter>
            {!readOnly && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                {t("common.cancel")}
              </Button>
            )}
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {submitLabel ?? t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: () => unknown;
  destructive?: boolean;
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  destructive,
  loading,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            {t("common.cancel")}
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {confirmLabel ?? t("common.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
