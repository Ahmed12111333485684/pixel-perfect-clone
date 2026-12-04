import type { TFunction } from "i18next";
import { ApiError } from "./api";

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
const VIDEO_EXTENSIONS = [".mp4", ".m4v", ".mov", ".ogg", ".ogv", ".webm", ".3gp"];
const DOCUMENT_EXTENSIONS = [".pdf", ".docx"];
const ACCEPTED_EXTENSIONS = [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS, ...DOCUMENT_EXTENSIONS];

const ACCEPTED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/x-m4v",
  "video/quicktime",
  "video/ogg",
  "video/webm",
  "video/3gpp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export const MAX_MEDIA_SIZE_BYTES = 100 * 1024 * 1024;
export const MAX_MEDIA_SIZE_MB = MAX_MEDIA_SIZE_BYTES / (1024 * 1024);

export type MediaSource = {
  mimeType?: string | null;
  fileName?: string | null;
  url?: string | null;
};

function extensionOf(value?: string | null): string {
  return (value ?? "").toLowerCase().split(/[?#]/, 1)[0];
}

function endsWithAny(candidate: string, extensions: string[]): boolean {
  return extensions.some((extension) => candidate.endsWith(extension));
}

function fileExtension(fileName: string): string {
  const dotIndex = fileName.lastIndexOf(".");
  return dotIndex >= 0 ? `.${fileName.slice(dotIndex + 1).toLowerCase()}` : "";
}

export function isVideoAsset(source: MediaSource): boolean {
  if (source.mimeType?.toLowerCase().startsWith("video/")) return true;
  if (endsWithAny(extensionOf(source.fileName), VIDEO_EXTENSIONS)) return true;
  return endsWithAny(extensionOf(source.url), VIDEO_EXTENSIONS);
}

export function isDocumentAsset(source: MediaSource): boolean {
  const mime = source.mimeType?.toLowerCase() ?? "";
  if (mime === "application/pdf" || mime.includes("officedocument")) return true;
  if (endsWithAny(extensionOf(source.fileName), DOCUMENT_EXTENSIONS)) return true;
  return endsWithAny(extensionOf(source.url), DOCUMENT_EXTENSIONS);
}

export type MediaKind = "image" | "video" | "document";

export function mediaKind(source: MediaSource): MediaKind {
  if (isVideoAsset(source)) return "video";
  if (isDocumentAsset(source)) return "document";
  return "image";
}

export function isAcceptedMediaFile(file: File): boolean {
  const ext = fileExtension(file.name);
  if (!ACCEPTED_EXTENSIONS.includes(ext)) return false;

  const mime = (file.type ?? "").toLowerCase();
  if (!mime || mime === "application/octet-stream") return true;
  if (ACCEPTED_MIME_TYPES.includes(mime)) return true;
  if (mime.startsWith("image/")) return IMAGE_EXTENSIONS.includes(ext);
  if (mime.startsWith("video/")) return VIDEO_EXTENSIONS.includes(ext);
  return false;
}

export function localizeUploadError(error: unknown, t: TFunction): string {
  if (error instanceof ApiError) {
    if (error.status === 413 || /maximum size|too large|exceeds/i.test(error.message)) {
      return t("common.fileTooLarge", { size: MAX_MEDIA_SIZE_MB });
    }
    if (/unsupported|mime|extension/i.test(error.message)) {
      return t("common.unsupportedFileType");
    }
  }

  if (error instanceof Error && /failed to fetch|network/i.test(error.message)) {
    return t("common.failedUploadImage");
  }

  return t("common.failedUploadImage");
}
