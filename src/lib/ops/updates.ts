import { LATEST_SCHEMA_VERSION } from "@/lib/ops/migrations";
import { getAppVersion } from "@/lib/ops/health";

export interface UpdateCompatibilityCheck {
  currentAppVersion: string;
  targetAppVersion: string;
  currentSchemaVersion: string;
  requiredSchemaVersion: string;
  compatible: boolean;
  preUpdateBackupRequired: boolean;
  signatureVerificationStatus: "NOT_CONFIGURED_MANUAL_ONLY" | "VERIFIED";
  reasons: string[];
}

export function evaluateUpdateCompatibility(input: {
  currentAppVersion?: string;
  targetAppVersion: string;
  currentSchemaVersion: string;
  requiredSchemaVersion: string;
  preUpdateBackupCompleted: boolean;
  signatureVerified?: boolean;
}): UpdateCompatibilityCheck {
  const currentAppVersion = input.currentAppVersion ?? getAppVersion();
  const reasons: string[] = [];

  const curNum = Number(input.currentSchemaVersion);
  const reqNum = Number(input.requiredSchemaVersion);
  if (Number.isNaN(curNum) || Number.isNaN(reqNum)) {
    reasons.push("Schema version comparison failed due to non-numeric version value.");
  } else if (curNum > reqNum) {
    reasons.push(
      `Installed schema (${input.currentSchemaVersion}) is newer than target release (${input.requiredSchemaVersion}); downgrade is blocked.`,
    );
  }

  if (!input.preUpdateBackupCompleted) {
    reasons.push("A verified pre-update SQL Server and attachment backup is required before upgrading.");
  }

  const signatureVerificationStatus = input.signatureVerified
    ? "VERIFIED"
    : "NOT_CONFIGURED_MANUAL_ONLY";
  if (!input.signatureVerified) {
    reasons.push(
      "Automated code-signature verification is not configured. Use only manually verified, signed release installers.",
    );
  }

  return {
    currentAppVersion,
    targetAppVersion: input.targetAppVersion,
    currentSchemaVersion: input.currentSchemaVersion,
    requiredSchemaVersion: input.requiredSchemaVersion,
    compatible: reasons.length === 0,
    preUpdateBackupRequired: true,
    signatureVerificationStatus,
    reasons,
  };
}

export function getCurrentUpdateStatus() {
  return {
    currentAppVersion: getAppVersion(),
    expectedSchemaVersion: LATEST_SCHEMA_VERSION,
    autoUpdateEnabled: false,
    updateChannel: "manual-verified-installer",
    signatureVerificationImplemented: false,
    rollbackProcedureDoc: "docs/windows-upgrade-and-uninstall.md",
    notes:
      "Automatic background downloading and execution of update binaries are intentionally disabled until code signing and trusted update distribution are configured.",
  };
}
