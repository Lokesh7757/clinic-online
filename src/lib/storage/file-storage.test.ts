import { describe, expect, it } from "vitest";
import {
  sanitizeDisplayFilename,
  validateAttachmentBuffer,
} from "@/lib/storage/file-storage";

const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const VALID_PDF = Buffer.from("%PDF-1.7\n");
const FAKE_EXE = Buffer.from("MZ\x90\x00fake-executable");

describe("Prescription attachment validation", () => {
  it("accepts a valid JPEG and computes its SHA-256 hash", () => {
    const result = validateAttachmentBuffer(VALID_JPEG, "image/jpeg", {
      maxBytes: 1024 * 1024,
      allowPdf: false,
    });
    expect(result.mimeType).toBe("image/jpeg");
    expect(result.extension).toBe(".jpg");
    expect(result.fileHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("accepts a valid PNG", () => {
    const result = validateAttachmentBuffer(VALID_PNG, "image/png", {
      maxBytes: 1024 * 1024,
      allowPdf: false,
    });
    expect(result.extension).toBe(".png");
  });

  it("rejects a PDF when PDF uploads are disabled, accepts when enabled", () => {
    expect(() =>
      validateAttachmentBuffer(VALID_PDF, "application/pdf", {
        maxBytes: 1024 * 1024,
        allowPdf: false,
      }),
    ).toThrow(/PDF uploads are disabled/i);

    const enabled = validateAttachmentBuffer(VALID_PDF, "application/pdf", {
      maxBytes: 1024 * 1024,
      allowPdf: true,
    });
    expect(enabled.extension).toBe(".pdf");
  });

  it("rejects spoofed MIME type / executable file signature", () => {
    expect(() =>
      validateAttachmentBuffer(FAKE_EXE, "image/jpeg", {
        maxBytes: 1024 * 1024,
        allowPdf: true,
      }),
    ).toThrow(/Unsupported or mismatched/i);
  });

  it("rejects oversized files and empty files", () => {
    expect(() =>
      validateAttachmentBuffer(Buffer.alloc(0), "image/jpeg", {
        maxBytes: 1024,
        allowPdf: false,
      }),
    ).toThrow(/empty/i);

    expect(() =>
      validateAttachmentBuffer(VALID_JPEG, "image/jpeg", {
        maxBytes: 3,
        allowPdf: false,
      }),
    ).toThrow(/maximum allowed size/i);
  });

  it("sanitizes dangerous original filenames", () => {
    expect(sanitizeDisplayFilename("../../evil<script>.jpg")).toBe("evil_script_.jpg");
  });
});
