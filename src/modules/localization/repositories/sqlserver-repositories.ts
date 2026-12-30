import sql from "mssql";
import { getSqlPool, withSqlTransaction } from "@/lib/db/sqlserver";
import {
  DEFAULT_LANGUAGE_CODE,
  DEFAULT_PRINT_CONFIG,
  SUPPORTED_LANGUAGE_CODES,
} from "@/modules/localization/config/languages";
import type {
  ClinicPrescriptionSettingsRepository,
  LocalizationRepository,
  PrescriptionSnapshotRepository,
  PrescriptionTemplateRepository,
} from "@/modules/localization/repositories/interfaces";
import type {
  ClinicLanguageSetting,
  ClinicPrescriptionSettings,
  PrescriptionLocalizationSnapshot,
  PrescriptionPrintConfig,
  PrescriptionTemplateItem,
  PrescriptionTemplateRecord,
  SupportedLanguageCode,
  TemplateCategory,
  TemplateScope,
  TranslationCategory,
  TranslationEntryRecord,
  TranslationRevisionRecord,
} from "@/modules/localization/types";

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class SqlServerLocalizationRepository implements LocalizationRepository {
  async getLanguageSettings(clinicId: string): Promise<ClinicLanguageSetting[]> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .query(`
        SELECT ClinicId, LanguageCode, IsEnabled, IsDefault, UpdatedBy, UpdatedAt
        FROM dbo.ClinicLanguageSettings
        WHERE ClinicId = @ClinicId
      `);

    const byCode = new Map<string, ClinicLanguageSetting>();
    for (const row of res.recordset) {
      byCode.set(row.LanguageCode, {
        clinicId: row.ClinicId,
        languageCode: row.LanguageCode as SupportedLanguageCode,
        isEnabled: Boolean(row.IsEnabled),
        isDefault: Boolean(row.IsDefault),
        updatedBy: row.UpdatedBy ?? null,
        updatedAt: new Date(row.UpdatedAt),
      });
    }

    return SUPPORTED_LANGUAGE_CODES.map(
      (code) =>
        byCode.get(code) ?? {
          clinicId,
          languageCode: code,
          isEnabled: true,
          isDefault: code === DEFAULT_LANGUAGE_CODE,
          updatedBy: null,
          updatedAt: new Date(),
        },
    );
  }

  async upsertLanguageSettings(
    clinicId: string,
    updates: Array<{ languageCode: SupportedLanguageCode; isEnabled: boolean }>,
    updatedBy: string,
  ): Promise<ClinicLanguageSetting[]> {
    await withSqlTransaction(async (tx) => {
      for (const item of updates) {
        const isDefault = item.languageCode === DEFAULT_LANGUAGE_CODE ? 1 : 0;
        const isEnabled = item.languageCode === DEFAULT_LANGUAGE_CODE ? 1 : item.isEnabled ? 1 : 0;
        await tx
          .request()
          .input("ClinicId", sql.UniqueIdentifier, clinicId)
          .input("LanguageCode", sql.NVarChar(8), item.languageCode)
          .input("IsEnabled", sql.Bit, isEnabled)
          .input("IsDefault", sql.Bit, isDefault)
          .input("UpdatedBy", sql.UniqueIdentifier, updatedBy)
          .query(`
            MERGE dbo.ClinicLanguageSettings AS target
            USING (SELECT @ClinicId AS ClinicId, @LanguageCode AS LanguageCode) AS src
            ON target.ClinicId = src.ClinicId AND target.LanguageCode = src.LanguageCode
            WHEN MATCHED THEN
              UPDATE SET IsEnabled = @IsEnabled, IsDefault = @IsDefault, UpdatedBy = @UpdatedBy, UpdatedAt = SYSUTCDATETIME()
            WHEN NOT MATCHED THEN
              INSERT (ClinicId, LanguageCode, IsEnabled, IsDefault, UpdatedBy, UpdatedAt)
              VALUES (@ClinicId, @LanguageCode, @IsEnabled, @IsDefault, @UpdatedBy, SYSUTCDATETIME());
          `);
      }
    });

    return this.getLanguageSettings(clinicId);
  }

  async listTranslations(
    clinicId: string,
    languageCode?: SupportedLanguageCode,
  ): Promise<TranslationEntryRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    let where = "WHERE tv.ClinicId = @ClinicId";
    if (languageCode) {
      req.input("LanguageCode", sql.NVarChar(8), languageCode);
      where += " AND tv.LanguageCode = @LanguageCode";
    }

    const res = await req.query(`
      SELECT
        tv.Id, tv.ClinicId, tk.KeyName, tk.Category, tk.Description,
        tk.IsClinicalTerm, tk.IsRequired, tv.LanguageCode, tv.TranslatedText,
        tv.NeedsMedicalReview, tv.IsActive, tv.Version, tv.UpdatedBy, tv.UpdatedAt
      FROM dbo.TranslationValues tv
      INNER JOIN dbo.TranslationKeys tk ON tk.Id = tv.TranslationKeyId
      ${where}
      ORDER BY tk.Category, tk.KeyName, tv.LanguageCode
    `);

    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      keyName: r.KeyName,
      category: r.Category as TranslationCategory,
      description: r.Description,
      isClinicalTerm: Boolean(r.IsClinicalTerm),
      isRequired: Boolean(r.IsRequired),
      languageCode: r.LanguageCode as SupportedLanguageCode,
      translatedText: r.TranslatedText,
      needsMedicalReview: Boolean(r.NeedsMedicalReview),
      isActive: Boolean(r.IsActive),
      version: Number(r.Version),
      updatedBy: r.UpdatedBy ?? null,
      updatedAt: new Date(r.UpdatedAt),
    }));
  }

  async createTranslation(input: {
    clinicId: string;
    keyName: string;
    category: TranslationCategory;
    description: string;
    isClinicalTerm: boolean;
    isRequired: boolean;
    languageCode: SupportedLanguageCode;
    translatedText: string;
    needsMedicalReview: boolean;
    changeReason?: string;
    changedBy: string;
  }): Promise<TranslationEntryRecord> {
    return withSqlTransaction(async (tx) => {
      const keyRes = await tx
        .request()
        .input("KeyName", sql.NVarChar(120), input.keyName)
        .input("Category", sql.NVarChar(40), input.category)
        .input("Description", sql.NVarChar(300), input.description)
        .input("IsClinicalTerm", sql.Bit, input.isClinicalTerm ? 1 : 0)
        .input("IsRequired", sql.Bit, input.isRequired ? 1 : 0)
        .query(`
          IF NOT EXISTS (SELECT 1 FROM dbo.TranslationKeys WHERE KeyName = @KeyName)
          BEGIN
            INSERT INTO dbo.TranslationKeys (KeyName, Category, Description, IsClinicalTerm, IsRequired)
            VALUES (@KeyName, @Category, @Description, @IsClinicalTerm, @IsRequired);
          END;
          SELECT Id FROM dbo.TranslationKeys WHERE KeyName = @KeyName;
        `);
      const keyId = keyRes.recordset[0].Id as string;

      const valRes = await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("TranslationKeyId", sql.UniqueIdentifier, keyId)
        .input("LanguageCode", sql.NVarChar(8), input.languageCode)
        .input("TranslatedText", sql.NVarChar(1000), input.translatedText)
        .input("NeedsMedicalReview", sql.Bit, input.needsMedicalReview ? 1 : 0)
        .input("UpdatedBy", sql.UniqueIdentifier, input.changedBy)
        .query(`
          INSERT INTO dbo.TranslationValues
            (ClinicId, TranslationKeyId, LanguageCode, TranslatedText, NeedsMedicalReview, IsActive, Version, UpdatedBy)
          OUTPUT INSERTED.*
          VALUES (@ClinicId, @TranslationKeyId, @LanguageCode, @TranslatedText, @NeedsMedicalReview, 1, 1, @UpdatedBy);
        `);
      const val = valRes.recordset[0];

      await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("TranslationValueId", sql.UniqueIdentifier, val.Id)
        .input("TranslationKeyId", sql.UniqueIdentifier, keyId)
        .input("LanguageCode", sql.NVarChar(8), input.languageCode)
        .input("PreviousText", sql.NVarChar(1000), null)
        .input("NewText", sql.NVarChar(1000), input.translatedText)
        .input("PreviousVersion", sql.Int, 0)
        .input("NewVersion", sql.Int, 1)
        .input("ChangeReason", sql.NVarChar(300), input.changeReason ?? "Initial creation")
        .input("ChangedBy", sql.UniqueIdentifier, input.changedBy)
        .query(`
          INSERT INTO dbo.TranslationRevisionHistory
            (ClinicId, TranslationValueId, TranslationKeyId, LanguageCode, PreviousText, NewText, PreviousVersion, NewVersion, ChangeReason, ChangedBy)
          VALUES
            (@ClinicId, @TranslationValueId, @TranslationKeyId, @LanguageCode, @PreviousText, @NewText, @PreviousVersion, @NewVersion, @ChangeReason, @ChangedBy);
        `);

      return {
        id: val.Id,
        clinicId: val.ClinicId,
        keyName: input.keyName,
        category: input.category,
        description: input.description,
        isClinicalTerm: input.isClinicalTerm,
        isRequired: input.isRequired,
        languageCode: val.LanguageCode as SupportedLanguageCode,
        translatedText: val.TranslatedText,
        needsMedicalReview: Boolean(val.NeedsMedicalReview),
        isActive: Boolean(val.IsActive),
        version: Number(val.Version),
        updatedBy: val.UpdatedBy ?? null,
        updatedAt: new Date(val.UpdatedAt),
      };
    });
  }

  async updateTranslation(input: {
    clinicId: string;
    translationId: string;
    translatedText: string;
    needsMedicalReview?: boolean;
    isActive?: boolean;
    changeReason?: string;
    changedBy: string;
  }): Promise<TranslationEntryRecord | null> {
    return withSqlTransaction(async (tx) => {
      const existingRes = await tx
        .request()
        .input("Id", sql.UniqueIdentifier, input.translationId)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .query(`
          SELECT tv.*, tk.KeyName, tk.Category, tk.Description, tk.IsClinicalTerm, tk.IsRequired
          FROM dbo.TranslationValues tv
          INNER JOIN dbo.TranslationKeys tk ON tk.Id = tv.TranslationKeyId
          WHERE tv.Id = @Id AND tv.ClinicId = @ClinicId
        `);
      const existing = existingRes.recordset[0];
      if (!existing) return null;

      const nextVersion = Number(existing.Version) + 1;
      const nextReview =
        input.needsMedicalReview !== undefined
          ? input.needsMedicalReview
          : Boolean(existing.NeedsMedicalReview);
      const nextActive =
        input.isActive !== undefined ? input.isActive : Boolean(existing.IsActive);

      const updRes = await tx
        .request()
        .input("Id", sql.UniqueIdentifier, input.translationId)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("TranslatedText", sql.NVarChar(1000), input.translatedText)
        .input("NeedsMedicalReview", sql.Bit, nextReview ? 1 : 0)
        .input("IsActive", sql.Bit, nextActive ? 1 : 0)
        .input("Version", sql.Int, nextVersion)
        .input("UpdatedBy", sql.UniqueIdentifier, input.changedBy)
        .query(`
          UPDATE dbo.TranslationValues
          SET TranslatedText = @TranslatedText,
              NeedsMedicalReview = @NeedsMedicalReview,
              IsActive = @IsActive,
              Version = @Version,
              UpdatedBy = @UpdatedBy,
              UpdatedAt = SYSUTCDATETIME()
          OUTPUT INSERTED.UpdatedAt
          WHERE Id = @Id AND ClinicId = @ClinicId
        `);

      await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("TranslationValueId", sql.UniqueIdentifier, input.translationId)
        .input("TranslationKeyId", sql.UniqueIdentifier, existing.TranslationKeyId)
        .input("LanguageCode", sql.NVarChar(8), existing.LanguageCode)
        .input("PreviousText", sql.NVarChar(1000), existing.TranslatedText)
        .input("NewText", sql.NVarChar(1000), input.translatedText)
        .input("PreviousVersion", sql.Int, Number(existing.Version))
        .input("NewVersion", sql.Int, nextVersion)
        .input("ChangeReason", sql.NVarChar(300), input.changeReason ?? "Translation updated")
        .input("ChangedBy", sql.UniqueIdentifier, input.changedBy)
        .query(`
          INSERT INTO dbo.TranslationRevisionHistory
            (ClinicId, TranslationValueId, TranslationKeyId, LanguageCode, PreviousText, NewText, PreviousVersion, NewVersion, ChangeReason, ChangedBy)
          VALUES
            (@ClinicId, @TranslationValueId, @TranslationKeyId, @LanguageCode, @PreviousText, @NewText, @PreviousVersion, @NewVersion, @ChangeReason, @ChangedBy);
        `);

      return {
        id: existing.Id,
        clinicId: existing.ClinicId,
        keyName: existing.KeyName,
        category: existing.Category as TranslationCategory,
        description: existing.Description,
        isClinicalTerm: Boolean(existing.IsClinicalTerm),
        isRequired: Boolean(existing.IsRequired),
        languageCode: existing.LanguageCode as SupportedLanguageCode,
        translatedText: input.translatedText,
        needsMedicalReview: nextReview,
        isActive: nextActive,
        version: nextVersion,
        updatedBy: input.changedBy,
        updatedAt: new Date(updRes.recordset[0].UpdatedAt),
      };
    });
  }

  async listRevisions(
    clinicId: string,
    translationValueId?: string,
  ): Promise<TranslationRevisionRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    let where = "WHERE rh.ClinicId = @ClinicId";
    if (translationValueId) {
      req.input("TranslationValueId", sql.UniqueIdentifier, translationValueId);
      where += " AND rh.TranslationValueId = @TranslationValueId";
    }

    const res = await req.query(`
      SELECT TOP 100
        rh.Id, rh.ClinicId, rh.TranslationValueId, tk.KeyName, rh.LanguageCode,
        rh.PreviousText, rh.NewText, rh.PreviousVersion, rh.NewVersion,
        rh.ChangeReason, rh.ChangedBy, rh.ChangedAt
      FROM dbo.TranslationRevisionHistory rh
      INNER JOIN dbo.TranslationKeys tk ON tk.Id = rh.TranslationKeyId
      ${where}
      ORDER BY rh.ChangedAt DESC
    `);

    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      translationValueId: r.TranslationValueId,
      keyName: r.KeyName,
      languageCode: r.LanguageCode as SupportedLanguageCode,
      previousText: r.PreviousText ?? null,
      newText: r.NewText,
      previousVersion: Number(r.PreviousVersion),
      newVersion: Number(r.NewVersion),
      changeReason: r.ChangeReason ?? null,
      changedBy: r.ChangedBy,
      changedAt: new Date(r.ChangedAt),
    }));
  }
}

export class SqlServerPrescriptionTemplateRepository
  implements PrescriptionTemplateRepository
{
  private async loadItems(
    pool: sql.ConnectionPool,
    templateIds: string[],
  ): Promise<Map<string, PrescriptionTemplateItem[]>> {
    const map = new Map<string, PrescriptionTemplateItem[]>();
    if (templateIds.length === 0) return map;

    const req = pool.request();
    const params = templateIds.map((id, i) => {
      const name = `T${i}`;
      req.input(name, sql.UniqueIdentifier, id);
      return `@${name}`;
    });

    const res = await req.query(`
      SELECT *
      FROM dbo.PrescriptionTemplateItems
      WHERE TemplateId IN (${params.join(",")})
      ORDER BY SortOrder ASC, MedicineNameSnapshot ASC
    `);

    for (const r of res.recordset) {
      const list = map.get(r.TemplateId) ?? [];
      list.push({
        id: r.Id,
        medicineId: r.MedicineId ?? null,
        medicineNameSnapshot: r.MedicineNameSnapshot,
        strengthSnapshot: r.StrengthSnapshot ?? null,
        dosageFormSnapshot: r.DosageFormSnapshot,
        dose: r.Dose,
        frequency: r.Frequency,
        duration: r.Duration,
        quantity: Number(r.Quantity),
        mealTiming: r.MealTiming,
        specialInstructions: r.SpecialInstructions ?? null,
        sortOrder: Number(r.SortOrder),
      });
      map.set(r.TemplateId, list);
    }

    return map;
  }

  async listTemplates(
    clinicId: string,
    filter?: {
      activeOnly?: boolean;
      languageCode?: SupportedLanguageCode;
      actorId?: string;
      includeAllDoctors?: boolean;
    },
  ): Promise<PrescriptionTemplateRecord[]> {
    const pool = await getSqlPool();
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, clinicId);
    const clauses = ["ClinicId = @ClinicId"];

    if (filter?.activeOnly) clauses.push("IsActive = 1");
    if (filter?.languageCode) {
      req.input("LanguageCode", sql.NVarChar(8), filter.languageCode);
      clauses.push("LanguageCode = @LanguageCode");
    }
    if (!filter?.includeAllDoctors && filter?.actorId) {
      req.input("ActorId", sql.UniqueIdentifier, filter.actorId);
      clauses.push("(Scope = N'CLINIC' OR OwnerDoctorId = @ActorId)");
    }

    const res = await req.query(`
      SELECT *
      FROM dbo.PrescriptionTemplates
      WHERE ${clauses.join(" AND ")}
      ORDER BY Scope ASC, TemplateName ASC
    `);

    const itemsMap = await this.loadItems(
      pool,
      res.recordset.map((r) => r.Id as string),
    );

    return res.recordset.map((r) => ({
      id: r.Id,
      clinicId: r.ClinicId,
      templateName: r.TemplateName,
      category: r.Category as TemplateCategory,
      description: r.Description ?? null,
      languageCode: r.LanguageCode as SupportedLanguageCode,
      scope: r.Scope as TemplateScope,
      ownerDoctorId: r.OwnerDoctorId ?? null,
      defaultClinicalInstructions: r.DefaultClinicalInstructions ?? null,
      defaultFollowUpInstructions: r.DefaultFollowUpInstructions ?? null,
      version: Number(r.Version),
      isActive: Boolean(r.IsActive),
      createdBy: r.CreatedBy,
      updatedBy: r.UpdatedBy,
      createdAt: new Date(r.CreatedAt),
      updatedAt: new Date(r.UpdatedAt),
      items: itemsMap.get(r.Id) ?? [],
    }));
  }

  async findTemplateById(
    clinicId: string,
    templateId: string,
  ): Promise<PrescriptionTemplateRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, templateId)
      .query(`
        SELECT * FROM dbo.PrescriptionTemplates
        WHERE Id = @Id AND ClinicId = @ClinicId
      `);
    const r = res.recordset[0];
    if (!r) return null;
    const itemsMap = await this.loadItems(pool, [r.Id]);
    return {
      id: r.Id,
      clinicId: r.ClinicId,
      templateName: r.TemplateName,
      category: r.Category as TemplateCategory,
      description: r.Description ?? null,
      languageCode: r.LanguageCode as SupportedLanguageCode,
      scope: r.Scope as TemplateScope,
      ownerDoctorId: r.OwnerDoctorId ?? null,
      defaultClinicalInstructions: r.DefaultClinicalInstructions ?? null,
      defaultFollowUpInstructions: r.DefaultFollowUpInstructions ?? null,
      version: Number(r.Version),
      isActive: Boolean(r.IsActive),
      createdBy: r.CreatedBy,
      updatedBy: r.UpdatedBy,
      createdAt: new Date(r.CreatedAt),
      updatedAt: new Date(r.UpdatedAt),
      items: itemsMap.get(r.Id) ?? [],
    };
  }

  async createTemplate(input: {
    clinicId: string;
    templateName: string;
    category: TemplateCategory;
    description: string | null;
    languageCode: SupportedLanguageCode;
    scope: TemplateScope;
    ownerDoctorId: string | null;
    defaultClinicalInstructions: string | null;
    defaultFollowUpInstructions: string | null;
    items: PrescriptionTemplateItem[];
    createdBy: string;
  }): Promise<PrescriptionTemplateRecord> {
    return withSqlTransaction(async (tx) => {
      const res = await tx
        .request()
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("TemplateName", sql.NVarChar(160), input.templateName)
        .input("Category", sql.NVarChar(32), input.category)
        .input("Description", sql.NVarChar(500), input.description)
        .input("LanguageCode", sql.NVarChar(8), input.languageCode)
        .input("Scope", sql.NVarChar(16), input.scope)
        .input("OwnerDoctorId", sql.UniqueIdentifier, input.ownerDoctorId)
        .input(
          "DefaultClinicalInstructions",
          sql.NVarChar(2000),
          input.defaultClinicalInstructions,
        )
        .input(
          "DefaultFollowUpInstructions",
          sql.NVarChar(500),
          input.defaultFollowUpInstructions,
        )
        .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
        .input("UpdatedBy", sql.UniqueIdentifier, input.createdBy)
        .query(`
          INSERT INTO dbo.PrescriptionTemplates
            (ClinicId, TemplateName, Category, Description, LanguageCode, Scope, OwnerDoctorId,
             DefaultClinicalInstructions, DefaultFollowUpInstructions, Version, IsActive, CreatedBy, UpdatedBy)
          OUTPUT INSERTED.*
          VALUES
            (@ClinicId, @TemplateName, @Category, @Description, @LanguageCode, @Scope, @OwnerDoctorId,
             @DefaultClinicalInstructions, @DefaultFollowUpInstructions, 1, 1, @CreatedBy, @UpdatedBy);
        `);
      const r = res.recordset[0];

      for (const [idx, item] of input.items.entries()) {
        await tx
          .request()
          .input("TemplateId", sql.UniqueIdentifier, r.Id)
          .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
          .input("MedicineId", sql.UniqueIdentifier, item.medicineId ?? null)
          .input("MedicineNameSnapshot", sql.NVarChar(160), item.medicineNameSnapshot)
          .input("StrengthSnapshot", sql.NVarChar(80), item.strengthSnapshot ?? null)
          .input("DosageFormSnapshot", sql.NVarChar(40), item.dosageFormSnapshot)
          .input("Dose", sql.NVarChar(80), item.dose)
          .input("Frequency", sql.NVarChar(80), item.frequency)
          .input("Duration", sql.NVarChar(80), item.duration)
          .input("Quantity", sql.Decimal(10, 2), item.quantity)
          .input("MealTiming", sql.NVarChar(40), item.mealTiming)
          .input("SpecialInstructions", sql.NVarChar(300), item.specialInstructions ?? null)
          .input("SortOrder", sql.Int, item.sortOrder ?? idx)
          .query(`
            INSERT INTO dbo.PrescriptionTemplateItems
              (TemplateId, ClinicId, MedicineId, MedicineNameSnapshot, StrengthSnapshot, DosageFormSnapshot,
               Dose, Frequency, Duration, Quantity, MealTiming, SpecialInstructions, SortOrder)
            VALUES
              (@TemplateId, @ClinicId, @MedicineId, @MedicineNameSnapshot, @StrengthSnapshot, @DosageFormSnapshot,
               @Dose, @Frequency, @Duration, @Quantity, @MealTiming, @SpecialInstructions, @SortOrder);
          `);
      }

      return {
        id: r.Id,
        clinicId: r.ClinicId,
        templateName: r.TemplateName,
        category: r.Category as TemplateCategory,
        description: r.Description ?? null,
        languageCode: r.LanguageCode as SupportedLanguageCode,
        scope: r.Scope as TemplateScope,
        ownerDoctorId: r.OwnerDoctorId ?? null,
        defaultClinicalInstructions: r.DefaultClinicalInstructions ?? null,
        defaultFollowUpInstructions: r.DefaultFollowUpInstructions ?? null,
        version: Number(r.Version),
        isActive: Boolean(r.IsActive),
        createdBy: r.CreatedBy,
        updatedBy: r.UpdatedBy,
        createdAt: new Date(r.CreatedAt),
        updatedAt: new Date(r.UpdatedAt),
        items: input.items,
      };
    });
  }

  async updateTemplate(
    clinicId: string,
    templateId: string,
    patch: {
      templateName?: string;
      category?: TemplateCategory;
      description?: string | null;
      languageCode?: SupportedLanguageCode;
      scope?: TemplateScope;
      defaultClinicalInstructions?: string | null;
      defaultFollowUpInstructions?: string | null;
      isActive?: boolean;
      items?: PrescriptionTemplateItem[];
      updatedBy: string;
    },
  ): Promise<PrescriptionTemplateRecord | null> {
    await withSqlTransaction(async (tx) => {
      const existing = await tx
        .request()
        .input("Id", sql.UniqueIdentifier, templateId)
        .input("ClinicId", sql.UniqueIdentifier, clinicId)
        .query(`SELECT * FROM dbo.PrescriptionTemplates WHERE Id = @Id AND ClinicId = @ClinicId`);
      const row = existing.recordset[0];
      if (!row) return null;

      await tx
        .request()
        .input("Id", sql.UniqueIdentifier, templateId)
        .input("ClinicId", sql.UniqueIdentifier, clinicId)
        .input("TemplateName", sql.NVarChar(160), patch.templateName ?? row.TemplateName)
        .input("Category", sql.NVarChar(32), patch.category ?? row.Category)
        .input(
          "Description",
          sql.NVarChar(500),
          patch.description !== undefined ? patch.description : row.Description,
        )
        .input("LanguageCode", sql.NVarChar(8), patch.languageCode ?? row.LanguageCode)
        .input("Scope", sql.NVarChar(16), patch.scope ?? row.Scope)
        .input(
          "DefaultClinicalInstructions",
          sql.NVarChar(2000),
          patch.defaultClinicalInstructions !== undefined
            ? patch.defaultClinicalInstructions
            : row.DefaultClinicalInstructions,
        )
        .input(
          "DefaultFollowUpInstructions",
          sql.NVarChar(500),
          patch.defaultFollowUpInstructions !== undefined
            ? patch.defaultFollowUpInstructions
            : row.DefaultFollowUpInstructions,
        )
        .input(
          "IsActive",
          sql.Bit,
          patch.isActive !== undefined ? (patch.isActive ? 1 : 0) : row.IsActive ? 1 : 0,
        )
        .input("Version", sql.Int, Number(row.Version) + 1)
        .input("UpdatedBy", sql.UniqueIdentifier, patch.updatedBy)
        .query(`
          UPDATE dbo.PrescriptionTemplates
          SET TemplateName = @TemplateName,
              Category = @Category,
              Description = @Description,
              LanguageCode = @LanguageCode,
              Scope = @Scope,
              DefaultClinicalInstructions = @DefaultClinicalInstructions,
              DefaultFollowUpInstructions = @DefaultFollowUpInstructions,
              IsActive = @IsActive,
              Version = @Version,
              UpdatedBy = @UpdatedBy,
              UpdatedAt = SYSUTCDATETIME()
          WHERE Id = @Id AND ClinicId = @ClinicId
        `);

      if (patch.items) {
        await tx
          .request()
          .input("TemplateId", sql.UniqueIdentifier, templateId)
          .query(`DELETE FROM dbo.PrescriptionTemplateItems WHERE TemplateId = @TemplateId`);

        for (const [idx, item] of patch.items.entries()) {
          await tx
            .request()
            .input("TemplateId", sql.UniqueIdentifier, templateId)
            .input("ClinicId", sql.UniqueIdentifier, clinicId)
            .input("MedicineId", sql.UniqueIdentifier, item.medicineId ?? null)
            .input("MedicineNameSnapshot", sql.NVarChar(160), item.medicineNameSnapshot)
            .input("StrengthSnapshot", sql.NVarChar(80), item.strengthSnapshot ?? null)
            .input("DosageFormSnapshot", sql.NVarChar(40), item.dosageFormSnapshot)
            .input("Dose", sql.NVarChar(80), item.dose)
            .input("Frequency", sql.NVarChar(80), item.frequency)
            .input("Duration", sql.NVarChar(80), item.duration)
            .input("Quantity", sql.Decimal(10, 2), item.quantity)
            .input("MealTiming", sql.NVarChar(40), item.mealTiming)
            .input("SpecialInstructions", sql.NVarChar(300), item.specialInstructions ?? null)
            .input("SortOrder", sql.Int, item.sortOrder ?? idx)
            .query(`
              INSERT INTO dbo.PrescriptionTemplateItems
                (TemplateId, ClinicId, MedicineId, MedicineNameSnapshot, StrengthSnapshot, DosageFormSnapshot,
                 Dose, Frequency, Duration, Quantity, MealTiming, SpecialInstructions, SortOrder)
              VALUES
                (@TemplateId, @ClinicId, @MedicineId, @MedicineNameSnapshot, @StrengthSnapshot, @DosageFormSnapshot,
                 @Dose, @Frequency, @Duration, @Quantity, @MealTiming, @SpecialInstructions, @SortOrder);
            `);
        }
      }
      return true;
    });

    return this.findTemplateById(clinicId, templateId);
  }

  async deactivateTemplate(
    clinicId: string,
    templateId: string,
    updatedBy: string,
  ): Promise<boolean> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("Id", sql.UniqueIdentifier, templateId)
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("UpdatedBy", sql.UniqueIdentifier, updatedBy)
      .query(`
        UPDATE dbo.PrescriptionTemplates
        SET IsActive = 0, UpdatedBy = @UpdatedBy, UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @Id AND ClinicId = @ClinicId
      `);
    return (res.rowsAffected[0] ?? 0) > 0;
  }
}

export class SqlServerClinicPrescriptionSettingsRepository
  implements ClinicPrescriptionSettingsRepository
{
  async getSettings(clinicId: string): Promise<ClinicPrescriptionSettings | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .query(`SELECT * FROM dbo.ClinicPrescriptionSettings WHERE ClinicId = @ClinicId`);
    const r = res.recordset[0];
    if (!r) return null;
    return {
      clinicId: r.ClinicId,
      clinicDisplayName: r.ClinicDisplayName,
      clinicAddress: r.ClinicAddress ?? null,
      clinicPhone: r.ClinicPhone ?? null,
      clinicEmail: r.ClinicEmail ?? null,
      clinicRegistrationDetails: r.ClinicRegistrationDetails ?? null,
      logoStorageKey: r.LogoStorageKey ?? null,
      logoMimeType: r.LogoMimeType ?? null,
      logoWidth: r.LogoWidth ?? null,
      logoHeight: r.LogoHeight ?? null,
      headerText: r.HeaderText ?? null,
      footerText: r.FooterText ?? null,
      doctorDisplayName: r.DoctorDisplayName ?? null,
      doctorQualifications: r.DoctorQualifications ?? null,
      doctorRegistrationNumber: r.DoctorRegistrationNumber ?? null,
      signatureStorageKey: r.SignatureStorageKey ?? null,
      printConfig: parseJson<PrescriptionPrintConfig>(
        r.PrintConfigJson,
        DEFAULT_PRINT_CONFIG,
      ),
      updatedBy: r.UpdatedBy ?? null,
      updatedAt: new Date(r.UpdatedAt),
    };
  }

  async upsertSettings(
    settings: ClinicPrescriptionSettings,
  ): Promise<ClinicPrescriptionSettings> {
    const pool = await getSqlPool();
    await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, settings.clinicId)
      .input("ClinicDisplayName", sql.NVarChar(160), settings.clinicDisplayName)
      .input("ClinicAddress", sql.NVarChar(500), settings.clinicAddress)
      .input("ClinicPhone", sql.NVarChar(40), settings.clinicPhone)
      .input("ClinicEmail", sql.NVarChar(160), settings.clinicEmail)
      .input(
        "ClinicRegistrationDetails",
        sql.NVarChar(200),
        settings.clinicRegistrationDetails,
      )
      .input("LogoStorageKey", sql.NVarChar(300), settings.logoStorageKey)
      .input("LogoMimeType", sql.NVarChar(64), settings.logoMimeType)
      .input("LogoWidth", sql.Int, settings.logoWidth)
      .input("LogoHeight", sql.Int, settings.logoHeight)
      .input("HeaderText", sql.NVarChar(500), settings.headerText)
      .input("FooterText", sql.NVarChar(500), settings.footerText)
      .input("DoctorDisplayName", sql.NVarChar(160), settings.doctorDisplayName)
      .input("DoctorQualifications", sql.NVarChar(200), settings.doctorQualifications)
      .input(
        "DoctorRegistrationNumber",
        sql.NVarChar(100),
        settings.doctorRegistrationNumber,
      )
      .input("SignatureStorageKey", sql.NVarChar(300), settings.signatureStorageKey)
      .input("PrintConfigJson", sql.NVarChar(2000), JSON.stringify(settings.printConfig))
      .input("UpdatedBy", sql.UniqueIdentifier, settings.updatedBy)
      .query(`
        MERGE dbo.ClinicPrescriptionSettings AS target
        USING (SELECT @ClinicId AS ClinicId) AS src
        ON target.ClinicId = src.ClinicId
        WHEN MATCHED THEN
          UPDATE SET
            ClinicDisplayName = @ClinicDisplayName,
            ClinicAddress = @ClinicAddress,
            ClinicPhone = @ClinicPhone,
            ClinicEmail = @ClinicEmail,
            ClinicRegistrationDetails = @ClinicRegistrationDetails,
            LogoStorageKey = COALESCE(@LogoStorageKey, target.LogoStorageKey),
            LogoMimeType = COALESCE(@LogoMimeType, target.LogoMimeType),
            LogoWidth = COALESCE(@LogoWidth, target.LogoWidth),
            LogoHeight = COALESCE(@LogoHeight, target.LogoHeight),
            HeaderText = @HeaderText,
            FooterText = @FooterText,
            DoctorDisplayName = @DoctorDisplayName,
            DoctorQualifications = @DoctorQualifications,
            DoctorRegistrationNumber = @DoctorRegistrationNumber,
            SignatureStorageKey = COALESCE(@SignatureStorageKey, target.SignatureStorageKey),
            PrintConfigJson = @PrintConfigJson,
            UpdatedBy = @UpdatedBy,
            UpdatedAt = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (
            ClinicId, ClinicDisplayName, ClinicAddress, ClinicPhone, ClinicEmail,
            ClinicRegistrationDetails, LogoStorageKey, LogoMimeType, LogoWidth, LogoHeight,
            HeaderText, FooterText, DoctorDisplayName, DoctorQualifications,
            DoctorRegistrationNumber, SignatureStorageKey, PrintConfigJson, UpdatedBy
          )
          VALUES (
            @ClinicId, @ClinicDisplayName, @ClinicAddress, @ClinicPhone, @ClinicEmail,
            @ClinicRegistrationDetails, @LogoStorageKey, @LogoMimeType, @LogoWidth, @LogoHeight,
            @HeaderText, @FooterText, @DoctorDisplayName, @DoctorQualifications,
            @DoctorRegistrationNumber, @SignatureStorageKey, @PrintConfigJson, @UpdatedBy
          );
      `);
    return settings;
  }
}

export class SqlServerPrescriptionSnapshotRepository
  implements PrescriptionSnapshotRepository
{
  async findByPrescriptionId(
    clinicId: string,
    prescriptionId: string,
  ): Promise<PrescriptionLocalizationSnapshot | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PrescriptionId", sql.UniqueIdentifier, prescriptionId)
      .query(`
        SELECT * FROM dbo.PrescriptionLocalizationSnapshots
        WHERE ClinicId = @ClinicId AND PrescriptionId = @PrescriptionId
      `);
    const r = res.recordset[0];
    if (!r) return null;
    return {
      id: r.Id,
      clinicId: r.ClinicId,
      prescriptionId: r.PrescriptionId,
      languageCode: r.LanguageCode as SupportedLanguageCode,
      translations: parseJson(r.TranslationsJson, {}),
      patientSnapshot: parseJson(r.PatientSnapshotJson, {
        patientId: "",
        fullName: "",
        identifier: "",
        ageYears: null,
        gender: null,
      }),
      doctorSnapshot: parseJson(r.DoctorSnapshotJson, {
        doctorId: "",
        displayName: "",
        qualifications: null,
        registrationNumber: null,
      }),
      clinicBrandingSnapshot: parseJson(r.ClinicBrandingSnapshotJson, {
        clinicDisplayName: "Clinic",
        clinicAddress: null,
        clinicPhone: null,
        clinicEmail: null,
        clinicRegistrationDetails: null,
        headerText: null,
        footerText: null,
        logoStorageKey: null,
        signatureStorageKey: null,
        printConfig: DEFAULT_PRINT_CONFIG,
      }),
      clinicalSnapshot: parseJson(r.ClinicalSnapshotJson, {
        diagnosisReference: null,
        generalInstructions: null,
        followUpDate: null,
        tokenNumber: null,
        vitalsSummary: null,
      }),
      templateId: r.TemplateId ?? null,
      templateVersion: r.TemplateVersion ?? null,
      missingTranslationKeys: parseJson(r.MissingTranslationKeysJson, []),
      snapshotCreatedAt: new Date(r.SnapshotCreatedAt),
      createdBy: r.CreatedBy,
    };
  }

  async createSnapshot(
    snapshot: PrescriptionLocalizationSnapshot,
  ): Promise<PrescriptionLocalizationSnapshot> {
    const pool = await getSqlPool();
    await pool
      .request()
      .input("Id", sql.UniqueIdentifier, snapshot.id)
      .input("ClinicId", sql.UniqueIdentifier, snapshot.clinicId)
      .input("PrescriptionId", sql.UniqueIdentifier, snapshot.prescriptionId)
      .input("LanguageCode", sql.NVarChar(8), snapshot.languageCode)
      .input("TranslationsJson", sql.NVarChar(sql.MAX), JSON.stringify(snapshot.translations))
      .input("PatientSnapshotJson", sql.NVarChar(sql.MAX), JSON.stringify(snapshot.patientSnapshot))
      .input("DoctorSnapshotJson", sql.NVarChar(sql.MAX), JSON.stringify(snapshot.doctorSnapshot))
      .input(
        "ClinicBrandingSnapshotJson",
        sql.NVarChar(sql.MAX),
        JSON.stringify(snapshot.clinicBrandingSnapshot),
      )
      .input(
        "ClinicalSnapshotJson",
        sql.NVarChar(sql.MAX),
        JSON.stringify(snapshot.clinicalSnapshot),
      )
      .input("TemplateId", sql.UniqueIdentifier, snapshot.templateId)
      .input("TemplateVersion", sql.Int, snapshot.templateVersion)
      .input(
        "MissingTranslationKeysJson",
        sql.NVarChar(sql.MAX),
        JSON.stringify(snapshot.missingTranslationKeys),
      )
      .input("CreatedBy", sql.UniqueIdentifier, snapshot.createdBy)
      .query(`
        INSERT INTO dbo.PrescriptionLocalizationSnapshots (
          Id, ClinicId, PrescriptionId, LanguageCode, TranslationsJson,
          PatientSnapshotJson, DoctorSnapshotJson, ClinicBrandingSnapshotJson,
          ClinicalSnapshotJson, TemplateId, TemplateVersion,
          MissingTranslationKeysJson, CreatedBy
        )
        VALUES (
          @Id, @ClinicId, @PrescriptionId, @LanguageCode, @TranslationsJson,
          @PatientSnapshotJson, @DoctorSnapshotJson, @ClinicBrandingSnapshotJson,
          @ClinicalSnapshotJson, @TemplateId, @TemplateVersion,
          @MissingTranslationKeysJson, @CreatedBy
        );
      `);
    return snapshot;
  }
}
