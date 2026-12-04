import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Download, Eye, FileText, Loader2, Paperclip, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  canPreviewRecordDocument,
  deleteRecordDocument,
  downloadRecordDocument,
  fetchRecordDocuments,
  previewRecordDocument,
  uploadRecordDocument,
  type RecordDocument,
  type RecordDocumentType,
} from "@/lib/api";
import { MAX_MEDIA_SIZE_BYTES, MAX_MEDIA_SIZE_MB } from "@/lib/media";
import { cn } from "@/lib/utils";

const DOCUMENT_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp,.txt";
const DOCUMENT_EXTENSIONS = [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".jpg", ".jpeg", ".png", ".webp", ".txt"];
const DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/plain",
];

function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

function isAllowedDocument(file: File): boolean {
  const ext = fileExtension(file.name);
  if (!DOCUMENT_EXTENSIONS.includes(ext)) return false;

  const mime = (file.type || "").toLowerCase();
  if (!mime || mime === "application/octet-stream") return true;
  if (DOCUMENT_MIME_TYPES.includes(mime)) return true;
  if (mime.startsWith("image/")) return [".jpg", ".jpeg", ".png", ".webp"].includes(ext);
  return false;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function RecordDocuments({
  recordType,
  recordId,
  onDraftChange,
  readOnly = false,
  className,
}: {
  recordType: RecordDocumentType;
  recordId?: number | null;
  onDraftChange?: (files: File[]) => void;
  readOnly?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [staged, setStaged] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);

  const documentsQuery = useQuery({
    queryKey: ["record-documents", recordType, recordId],
    queryFn: () => fetchRecordDocuments(recordType, recordId!),
    enabled: !!recordId,
  });

  useEffect(() => {
    onDraftChange?.(staged);
  }, [staged, onDraftChange]);

  const handleFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (inputRef.current) inputRef.current.value = "";
    if (files.length === 0) return;

    const rejectedType: string[] = [];
    const rejectedSize: string[] = [];
    const accepted: File[] = [];

    for (const file of files) {
      if (!isAllowedDocument(file)) rejectedType.push(file.name);
      else if (file.size > MAX_MEDIA_SIZE_BYTES) rejectedSize.push(file.name);
      else accepted.push(file);
    }

    if (rejectedType.length > 0) {
      toast.error(`${t("common.unsupportedFileType")}: ${rejectedType.join(", ")}`);
    }
    if (rejectedSize.length > 0) {
      toast.error(`${t("common.fileTooLarge", { size: MAX_MEDIA_SIZE_MB })}: ${rejectedSize.join(", ")}`);
    }

    if (accepted.length > 0) {
      setStaged((current) => [...current, ...accepted]);
    }
  };

  const removeStaged = (index: number) => {
    setStaged((current) => current.filter((_, i) => i !== index));
  };

  const uploadStaged = async () => {
    if (!recordId || staged.length === 0) return;
    setUploading(true);
    const failed: File[] = [];

    for (const file of staged) {
      try {
        await uploadRecordDocument(recordType, recordId, file);
      } catch (error) {
        console.error("Document upload failed", error);
        failed.push(file);
      }
    }

    setStaged(failed);
    setUploading(false);
    await qc.invalidateQueries({ queryKey: ["record-documents", recordType, recordId] });

    if (failed.length > 0) {
      toast.error(`${t("common.documentsUploadFailed")}: ${failed.map((file) => file.name).join(", ")}`);
    } else {
      toast.success(t("common.documentsUploaded"));
    }
  };

  const handleDownload = async (document: RecordDocument) => {
    try {
      await downloadRecordDocument(recordType, recordId!, document);
    } catch (error) {
      console.error("Document download failed", error);
      toast.error(t("common.failedDownloadDocument"));
    }
  };

  // [DOCUMENT PREVIEW] Remove this handler with the Preview button below.
  const handlePreview = async (document: RecordDocument) => {
    try {
      await previewRecordDocument(recordType, recordId!, document);
    } catch (error) {
      console.error("Document preview failed", error);
      toast.error(t("common.failedPreviewDocument"));
    }
  };

  const handleDelete = async (document: RecordDocument) => {
    if (!recordId || !window.confirm(t("common.confirmDeleteDocument"))) return;
    try {
      await deleteRecordDocument(recordType, recordId, document.id);
      await qc.invalidateQueries({ queryKey: ["record-documents", recordType, recordId] });
      toast.success(t("common.deleted"));
    } catch (error) {
      console.error("Document delete failed", error);
      toast.error(t("common.failedDeleteDocument"));
    }
  };

  const documents = documentsQuery.data ?? [];

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-medium">
            <Paperclip className="h-4 w-4" />
            {t("common.documents")}
          </h3>
        </div>
        {!readOnly && (
          <div>
            <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
              <Upload className="h-4 w-4" />
              <span className="ms-1">{t("common.addDocuments")}</span>
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept={DOCUMENT_ACCEPT}
              multiple
              className="hidden"
              onChange={handleFiles}
            />
          </div>
        )}
      </div>

      {staged.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">{t("common.selectedDocuments")}</p>
          {staged.map((file, index) => (
            <div key={`${file.name}-${file.size}-${index}`} className="flex items-center gap-3 rounded-md border bg-card px-3 py-2">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{file.name}</p>
                <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
              </div>
              {!readOnly && (
                <Button type="button" variant="ghost" size="icon" onClick={() => removeStaged(index)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
          {!recordId && (
            <p className="text-xs text-muted-foreground">{t("common.documentsUploadOnSave")}</p>
          )}
          {recordId && !readOnly && (
            <Button type="button" size="sm" onClick={uploadStaged} disabled={uploading}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              <span className="ms-1">{uploading ? t("common.saving") : t("common.uploadDocuments")}</span>
            </Button>
          )}
        </div>
      )}

      {recordId && (
        <div className="space-y-2">
          {documentsQuery.isLoading ? (
            <div className="rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
              {t("common.loading")}
            </div>
          ) : documents.length === 0 ? (
            <div className="rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
              {t("common.noDocuments")}
            </div>
          ) : (
            documents.map((document) => (
              <div key={document.id} className="flex items-center gap-3 rounded-md border bg-card px-3 py-2">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{document.title || document.originalFileName}</p>
                  <p className="text-xs text-muted-foreground">
                    {document.title ? `${document.originalFileName} · ` : ""}
                    {formatBytes(document.sizeBytes)}
                  </p>
                </div>
                {/* [DOCUMENT PREVIEW] Remove this block to disable browser preview. */}
                {canPreviewRecordDocument(document) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handlePreview(document)}
                    title={t("common.openInNewTab")}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                )}
                {/* [/DOCUMENT PREVIEW] */}
                <Button type="button" variant="ghost" size="icon" onClick={() => handleDownload(document)}>
                  <Download className="h-4 w-4" />
                </Button>
                {!readOnly && (
                  <Button type="button" variant="ghost" size="icon" onClick={() => handleDelete(document)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
