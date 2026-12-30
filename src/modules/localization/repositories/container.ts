import {
  SqlServerClinicPrescriptionSettingsRepository,
  SqlServerLocalizationRepository,
  SqlServerPrescriptionSnapshotRepository,
  SqlServerPrescriptionTemplateRepository,
} from "@/modules/localization/repositories/sqlserver-repositories";
import type { Phase3Dependencies } from "@/modules/localization/services/phase3-services";

let cached: Phase3Dependencies | null = null;

export function getPhase3Deps(): Phase3Dependencies {
  if (cached) return cached;
  cached = {
    localizationRepo: new SqlServerLocalizationRepository(),
    templateRepo: new SqlServerPrescriptionTemplateRepository(),
    settingsRepo: new SqlServerClinicPrescriptionSettingsRepository(),
    snapshotRepo: new SqlServerPrescriptionSnapshotRepository(),
  };
  return cached;
}
