import path from "node:path";

export const DEFAULT_WINDOWS_DATA_ROOT = "C:\\ProgramData\\ClinicManagement";

export interface ClinicRuntimePaths {
  root: string;
  dataDir: string;
  attachmentsDir: string;
  backupsDir: string;
  logsDir: string;
  configDir: string;
}

export function resolveClinicPaths(baseRoot?: string): ClinicRuntimePaths {
  const isWindows = process.platform === "win32";
  const fallback = isWindows
    ? DEFAULT_WINDOWS_DATA_ROOT
    : path.resolve(process.cwd(), ".clinic-data");
  const root = (baseRoot ?? process.env.CLINIC_DATA_ROOT ?? fallback).trim() || fallback;

  const joinFn = root.includes("\\") ? path.win32.join : path.join;
  return {
    root,
    dataDir: joinFn(root, "data"),
    attachmentsDir: joinFn(root, "attachments"),
    backupsDir: joinFn(root, "backups"),
    logsDir: joinFn(root, "logs"),
    configDir: joinFn(root, "config"),
  };
}

/**
 * Prevents exposing raw local filesystem paths in public health responses.
 */
export function redactFilesystemPath(targetPath: string): string {
  const normalized = targetPath.replace(/\\/g, "/");
  const segments = normalized.split("/").filter(Boolean);
  if (segments.length <= 1) return "[local-path]";
  return `.../${segments[segments.length - 1]}`;
}
