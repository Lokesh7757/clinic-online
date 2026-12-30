import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { AppError } from "@/lib/errors";
import { sha256Hex } from "@/lib/security/crypto";

export interface StoredFileMetadata {
  fileName: string;
  storageKey: string;
  mimeType: string;
  fileSize: number;
  fileHash: string;
}

export interface FileStorageProvider {
  save(clinicId: string, patientId: string, data: Buffer, extension: string, mimeType: string): Promise<StoredFileMetadata>;
  read(storageKey: string): Promise<Buffer>;
  remove(storageKey: string): Promise<void>;
}

const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

function startsWithBytes(buffer: Buffer, signature: number[]): boolean {
  if (buffer.length < signature.length) return false;
  return signature.every((byte, idx) => buffer[idx] === byte);
}

export interface ValidatedAttachmentFile {
  mimeType: "image/jpeg" | "image/png" | "application/pdf";
  extension: ".jpg" | ".png" | ".pdf";
  fileHash: string;
}

export function validateAttachmentBuffer(
  buffer: Buffer,
  declaredMimeType: string,
  options: { maxBytes: number; allowPdf: boolean },
): ValidatedAttachmentFile {
  if (buffer.length === 0) {
    throw new AppError("Uploaded file is empty.", "EMPTY_FILE", 400);
  }
  if (buffer.length > options.maxBytes) {
    throw new AppError("File exceeds maximum allowed size.", "FILE_TOO_LARGE", 413);
  }

  const normalizedMime = declaredMimeType.toLowerCase().trim();
  const isJpeg = startsWithBytes(buffer, JPEG_MAGIC);
  const isPng = startsWithBytes(buffer, PNG_MAGIC);
  const isPdf = startsWithBytes(buffer, PDF_MAGIC);

  if ((normalizedMime === "image/jpeg" || normalizedMime === "image/jpg") && isJpeg) {
    return { mimeType: "image/jpeg", extension: ".jpg", fileHash: sha256Hex(buffer) };
  }
  if (normalizedMime === "image/png" && isPng) {
    return { mimeType: "image/png", extension: ".png", fileHash: sha256Hex(buffer) };
  }
  if (normalizedMime === "application/pdf" && isPdf) {
    if (!options.allowPdf) {
      throw new AppError("PDF uploads are disabled for this clinic.", "UNSUPPORTED_FILE_TYPE", 415);
    }
    return { mimeType: "application/pdf", extension: ".pdf", fileHash: sha256Hex(buffer) };
  }

  throw new AppError(
    "Unsupported or mismatched file type. Only valid JPG, PNG" + (options.allowPdf ? ", or PDF" : "") + " files are allowed.",
    "INVALID_FILE_SIGNATURE",
    415,
  );
}

export function sanitizeDisplayFilename(original: string): string {
  const base = path.basename(original).replace(/[^\w.\- ]+/g, "_").trim();
  return (base || "attachment").slice(0, 180);
}

export class LocalFilesystemStorageProvider implements FileStorageProvider {
  private readonly root: string;

  constructor(storageRoot: string) {
    this.root = path.resolve(storageRoot);
  }

  private resolveSafePath(storageKey: string): string {
    const resolved = path.resolve(this.root, storageKey);
    if (!resolved.startsWith(this.root + path.sep)) {
      throw new AppError("Invalid storage key.", "INVALID_STORAGE_PATH", 400);
    }
    return resolved;
  }

  async save(
    clinicId: string,
    patientId: string,
    data: Buffer,
    extension: string,
    mimeType: string,
  ): Promise<StoredFileMetadata> {
    const safeClinic = clinicId.replace(/[^a-zA-Z0-9\-]/g, "");
    const safePatient = patientId.replace(/[^a-zA-Z0-9\-]/g, "");
    if (!safeClinic || !safePatient) {
      throw new AppError("Invalid clinic or patient scope.", "INVALID_STORAGE_SCOPE", 400);
    }

    const fileName = `${randomUUID()}${extension}`;
    const storageKey = path.join(safeClinic, safePatient, fileName);
    const fullPath = this.resolveSafePath(storageKey);

    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, data, { flag: "wx" });

    return {
      fileName,
      storageKey,
      mimeType,
      fileSize: data.length,
      fileHash: sha256Hex(data),
    };
  }

  async read(storageKey: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(storageKey);
    return readFile(fullPath);
  }

  async remove(storageKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    await unlink(fullPath);
  }
}
