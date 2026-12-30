import sql from "mssql/msnodesqlv8";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { connectSQLServer } from "@/lib/sqlserver";
import { formatFullName, isValidBigIntId } from "@/modules/patients/schemas";

export type QueueDispensingStatus =
  | "PENDING"
  | "PARTIALLY_DISPENSED"
  | "FULLY_DISPENSED"
  | "CANCELLED";

export interface FefoBatchCandidate {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  availableQuantity: number;
  purchaseRatePaise: number;
  sellingPricePaise: number;
  isActive: boolean;
  supplierName?: string;
}

export interface FefoAllocationSuggestion {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  purchaseRatePaise: number;
  sellingPricePaise: number;
}

/**
 * Pure FEFO (First Expiry, First Out) allocator.
 * Excludes inactive, zero-stock, and expired batches.
 */
export function computeFefoAllocation(
  batches: FefoBatchCandidate[],
  requiredQuantity: number,
  todayDateIso: string = new Date().toISOString().slice(0, 10),
): {
  allocations: FefoAllocationSuggestion[];
  allocatedQuantity: number;
  shortfallQuantity: number;
} {
  if (requiredQuantity <= 0) {
    return { allocations: [], allocatedQuantity: 0, shortfallQuantity: 0 };
  }

  const eligible = batches
    .filter(
      (b) =>
        b.isActive &&
        b.availableQuantity > 0 &&
        b.expiryDate.slice(0, 10) >= todayDateIso.slice(0, 10),
    )
    .sort((a, b) => {
      const cmp = a.expiryDate.slice(0, 10).localeCompare(b.expiryDate.slice(0, 10));
      if (cmp !== 0) return cmp;
      return a.batchId.localeCompare(b.batchId);
    });

  let remaining = requiredQuantity;
  const allocations: FefoAllocationSuggestion[] = [];

  for (const batch of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, batch.availableQuantity);
    allocations.push({
      batchId: batch.batchId,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate.slice(0, 10),
      quantity: take,
      purchaseRatePaise: batch.purchaseRatePaise,
      sellingPricePaise: batch.sellingPricePaise,
    });
    remaining -= take;
  }

  const allocatedQuantity = requiredQuantity - remaining;
  return {
    allocations,
    allocatedQuantity,
    shortfallQuantity: remaining,
  };
}

export function derivePrescriptionDispensingStatus(
  prescriptionStatus: string,
  inHouseItems: Array<{ prescribedQuantity: number; dispensedQuantity: number }>,
): QueueDispensingStatus {
  if (prescriptionStatus === "CANCELLED") return "CANCELLED";
  if (inHouseItems.length === 0) return "FULLY_DISPENSED";
  const allFull = inHouseItems.every((i) => i.dispensedQuantity >= i.prescribedQuantity);
  if (allFull) return "FULLY_DISPENSED";
  const anyDispensed = inHouseItems.some((i) => i.dispensedQuantity > 0);
  return anyDispensed ? "PARTIALLY_DISPENSED" : "PENDING";
}

export function validateBatchAllocations(
  requestedQuantity: number,
  allocations: Array<{ batchId: string; quantity: number }>,
  batchMap: Map<string, FefoBatchCandidate>,
  todayDateIso: string = new Date().toISOString().slice(0, 10),
): void {
  if (requestedQuantity <= 0) {
    throw new AppError("Dispensed quantity must be greater than zero.", "INVALID_QTY", 400);
  }
  if (allocations.length === 0) {
    throw new AppError("Select at least one batch allocation.", "MISSING_BATCH", 400);
  }

  let totalAllocated = 0;
  const seenPerBatch = new Map<string, number>();

  for (const alloc of allocations) {
    if (alloc.quantity <= 0) {
      throw new AppError("Batch allocation quantity must be greater than zero.", "INVALID_BATCH_QTY", 400);
    }
    const batch = batchMap.get(alloc.batchId);
    if (!batch) {
      throw new AppError(`Batch ${alloc.batchId} not found for this medicine.`, "BATCH_NOT_FOUND", 404);
    }
    if (!batch.isActive) {
      throw new AppError(`Batch ${batch.batchNumber} is inactive and cannot be dispensed.`, "BATCH_INACTIVE", 409);
    }
    if (batch.expiryDate.slice(0, 10) < todayDateIso.slice(0, 10)) {
      throw new AppError(`Batch ${batch.batchNumber} is expired (${batch.expiryDate}).`, "BATCH_EXPIRED", 409);
    }
    const cumulativeForBatch = (seenPerBatch.get(alloc.batchId) ?? 0) + alloc.quantity;
    if (cumulativeForBatch > batch.availableQuantity) {
      throw new AppError(
        `Insufficient stock in batch ${batch.batchNumber}. Available: ${batch.availableQuantity}.`,
        "INSUFFICIENT_BATCH_STOCK",
        409,
      );
    }
    seenPerBatch.set(alloc.batchId, cumulativeForBatch);
    totalAllocated += alloc.quantity;
  }

  if (totalAllocated !== requestedQuantity) {
    throw new AppError(
      `Sum of batch allocations (${totalAllocated}) must equal dispensed quantity (${requestedQuantity}).`,
      "ALLOCATION_MISMATCH",
      400,
    );
  }
}

export const batchAllocationInputSchema = z.object({
  batchId: z.string().refine(isValidBigIntId, "Select a valid batch."),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
});

export const dispensingItemInputSchema = z.object({
  prescriptionItemId: z.string().refine(isValidBigIntId, "Select a valid prescription item."),
  quantityToDispense: z.coerce.number().int().min(1).max(1_000_000),
  allocations: z.array(batchAllocationInputSchema).min(1),
});

export const confirmDispensingSchema = z.object({
  prescriptionId: z.string().refine(isValidBigIntId, "Select a valid prescription."),
  idempotencyKey: z
    .string()
    .max(100)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null)),
  notes: z
    .string()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null)),
  items: z.array(dispensingItemInputSchema).min(1, "Select at least one medicine to dispense."),
});

export const returnItemInputSchema = z.object({
  dispensingItemId: z.string().refine(isValidBigIntId, "Invalid dispensing item."),
  batchId: z.string().refine(isValidBigIntId, "Invalid batch."),
  returnQuantity: z.coerce.number().int().min(1).max(1_000_000),
  disposition: z.enum(["RESTOCK", "QUARANTINE"]),
  reason: z
    .string()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : null)),
});

export const createReturnSchema = z.object({
  dispensingId: z.string().refine(isValidBigIntId, "Invalid dispensing record."),
  returnReason: z.string().trim().min(3, "Return reason is required.").max(500),
  items: z.array(returnItemInputSchema).min(1, "Add at least one medicine to return."),
});

export const approveReturnSchema = z.object({
  approve: z.boolean(),
});

function toDateOnly(value: Date | string | null | undefined): string {
  if (!value) return "";
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1]! : value;
  }
  const y = value.getUTCFullYear();
  const m = String(value.getUTCMonth() + 1).padStart(2, "0");
  const d = String(value.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toIso(value: Date | string | null | undefined): string {
  if (!value) return "";
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return value.toISOString();
}

function handleDispensingSqlError(error: unknown): never {
  if (error instanceof AppError) throw error;
  const err = error as { number?: number; message?: string };
  if (err?.number === 208 || err?.number === 207) {
    throw new AppError(
      "Dispensing tables are not installed yet. Run database/migrations/009_medicine_dispensing_management.sql on ClinicManagement.",
      "DISPENSING_SCHEMA_MISSING",
      503,
    );
  }
  if (err?.number === 2627 || err?.number === 2601) {
    throw new AppError("Duplicate dispensing or billing record prevented.", "DUPLICATE_RECORD", 409);
  }
  throw error;
}

export async function getDispensingDashboardAndQueue(params: {
  search?: string;
  status?: string;
  date?: string;
}) {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    const conditions: string[] = ["rx.Status IN ('FINALIZED', 'CANCELLED')"];

    const search = (params.search ?? "").trim().slice(0, 100);
    if (search) {
      req.input("search", sql.NVarChar(120), `%${search}%`);
      conditions.push(`(
        rx.PrescriptionNumber LIKE @search
        OR p.FirstName LIKE @search
        OR p.LastName LIKE @search
        OR p.PatientNumber LIKE @search
        OR p.Phone LIKE @search
        OR CONVERT(NVARCHAR(20), v.TokenNumber) LIKE @search
      )`);
    }
    if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
      req.input("rxDate", sql.Date, params.date);
      conditions.push("rx.PrescriptionDate = @rxDate");
    }

    const res = await req.query<{
      PrescriptionId: string;
      PrescriptionNumber: string | null;
      PrescriptionDate: Date | string;
      PrescriptionStatus: string;
      PatientId: string;
      PatientNumber: string;
      FirstName: string;
      LastName: string | null;
      Phone: string | null;
      TokenNumber: number | null;
      DoctorName: string | null;
      TotalMedicines: number;
      InHouseCount: number;
      PendingInHouseCount: number;
      DispensedInHouseCount: number;
    }>(`
      WITH RxItemAgg AS (
        SELECT
          pi.PrescriptionId,
          COUNT(1) AS TotalMedicines,
          SUM(CASE WHEN pi.PharmacyType = 'IN_HOUSE' AND pi.IsExternal = 0 THEN 1 ELSE 0 END) AS InHouseCount,
          SUM(CASE
            WHEN pi.PharmacyType = 'IN_HOUSE' AND pi.IsExternal = 0
                 AND COALESCE(d.DispensedQty, 0) < pi.Quantity
            THEN 1 ELSE 0 END) AS PendingInHouseCount,
          SUM(CASE
            WHEN pi.PharmacyType = 'IN_HOUSE' AND pi.IsExternal = 0
                 AND COALESCE(d.DispensedQty, 0) > 0
            THEN 1 ELSE 0 END) AS DispensedInHouseCount
        FROM dbo.PrescriptionItems pi
        LEFT JOIN (
          SELECT mdi.PrescriptionItemId, SUM(mdi.DispensedQuantity) AS DispensedQty
          FROM dbo.MedicineDispensingItems mdi
          INNER JOIN dbo.MedicineDispensings md ON md.DispensingId = mdi.DispensingId
          WHERE md.Status <> 'CANCELLED'
          GROUP BY mdi.PrescriptionItemId
        ) d ON d.PrescriptionItemId = pi.PrescriptionItemId
        GROUP BY pi.PrescriptionId
      )
      SELECT TOP (200)
        CONVERT(NVARCHAR(32), rx.PrescriptionId) AS PrescriptionId,
        rx.PrescriptionNumber,
        rx.PrescriptionDate,
        rx.Status AS PrescriptionStatus,
        CONVERT(NVARCHAR(32), p.PatientId) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        p.Phone,
        v.TokenNumber,
        u.Name AS DoctorName,
        COALESCE(a.TotalMedicines, 0) AS TotalMedicines,
        COALESCE(a.InHouseCount, 0) AS InHouseCount,
        COALESCE(a.PendingInHouseCount, 0) AS PendingInHouseCount,
        COALESCE(a.DispensedInHouseCount, 0) AS DispensedInHouseCount
      FROM dbo.Prescriptions rx
      INNER JOIN dbo.Patients p ON p.PatientId = rx.PatientId
      LEFT JOIN dbo.Visits v ON v.VisitId = rx.VisitId
      LEFT JOIN dbo.Users u ON u.UserId = rx.DoctorId
      LEFT JOIN RxItemAgg a ON a.PrescriptionId = rx.PrescriptionId
      WHERE ${conditions.join(" AND ")}
      ORDER BY rx.PrescriptionDate DESC, rx.PrescriptionId DESC;
    `);

    const allQueue = res.recordset.map((r) => {
      const inHouse = Number(r.InHouseCount);
      const pendingInHouse = Number(r.PendingInHouseCount);
      const dispensedInHouse = Number(r.DispensedInHouseCount);

      let dispensingStatus: QueueDispensingStatus = "PENDING";
      if (r.PrescriptionStatus === "CANCELLED") {
        dispensingStatus = "CANCELLED";
      } else if (inHouse === 0 || pendingInHouse === 0) {
        dispensingStatus = "FULLY_DISPENSED";
      } else if (dispensedInHouse > 0) {
        dispensingStatus = "PARTIALLY_DISPENSED";
      }

      return {
        prescriptionId: String(r.PrescriptionId),
        prescriptionNumber: r.PrescriptionNumber ?? `RX-${r.PrescriptionId}`,
        prescriptionDate: toDateOnly(r.PrescriptionDate),
        prescriptionStatus: r.PrescriptionStatus,
        patientId: String(r.PatientId),
        patientNumber: r.PatientNumber,
        patientName: formatFullName(r.FirstName, r.LastName),
        phone: r.Phone,
        tokenNumber: r.TokenNumber !== null ? Number(r.TokenNumber) : null,
        doctorName: r.DoctorName,
        totalMedicines: Number(r.TotalMedicines),
        inHouseCount: inHouse,
        pendingMedicines: pendingInHouse,
        dispensingStatus,
      };
    });

    const statsRes = await pool.request().query<{
      UnitsDispensedToday: number;
      LowStockCount: number;
      ExpiredBatchCount: number;
    }>(`
      SELECT
        COALESCE((
          SELECT SUM(mdi.DispensedQuantity)
          FROM dbo.MedicineDispensingItems mdi
          INNER JOIN dbo.MedicineDispensings md ON md.DispensingId = mdi.DispensingId
          WHERE md.Status <> 'CANCELLED'
            AND CONVERT(DATE, md.DispensedAt) = CONVERT(DATE, SYSUTCDATETIME())
        ), 0) AS UnitsDispensedToday,
        COALESCE((
          SELECT COUNT(1) FROM (
            SELECT m.MedicineId,
              COALESCE(SUM(CASE WHEN b.IsActive = 1 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN b.AvailableQuantity ELSE 0 END), 0) AS Avail,
              COALESCE(s.MinimumStockLevel, 10) AS MinLvl
            FROM dbo.Medicines m
            LEFT JOIN dbo.MedicineInventorySettings s ON s.MedicineId = m.MedicineId
            LEFT JOIN dbo.MedicineBatches b ON b.MedicineId = m.MedicineId
            WHERE m.Active = 1
            GROUP BY m.MedicineId, s.MinimumStockLevel
          ) x WHERE x.Avail <= x.MinLvl
        ), 0) AS LowStockCount,
        COALESCE((
          SELECT COUNT(1)
          FROM dbo.MedicineBatches
          WHERE IsActive = 1 AND AvailableQuantity > 0 AND ExpiryDate < CONVERT(DATE, SYSUTCDATETIME())
        ), 0) AS ExpiredBatchCount;
    `);

    const st = statsRes.recordset[0];
    const summary = {
      awaitingCount: allQueue.filter((q) => q.dispensingStatus === "PENDING").length,
      partialCount: allQueue.filter((q) => q.dispensingStatus === "PARTIALLY_DISPENSED").length,
      completedCount: allQueue.filter((q) => q.dispensingStatus === "FULLY_DISPENSED").length,
      unitsDispensedToday: Number(st?.UnitsDispensedToday ?? 0),
      lowStockCount: Number(st?.LowStockCount ?? 0),
      expiredBatchCount: Number(st?.ExpiredBatchCount ?? 0),
    };

    const queue = params.status
      ? allQueue.filter((q) => q.dispensingStatus === params.status)
      : allQueue;

    return { summary, queue };
  } catch (error) {
    handleDispensingSqlError(error);
  }
}

export async function getPrescriptionDispensingDetail(prescriptionId: string) {
  if (!isValidBigIntId(prescriptionId)) {
    throw new AppError("Invalid prescription ID.", "INVALID_ID", 400);
  }

  try {
    const pool = await connectSQLServer();
    const headerRes = await pool
      .request()
      .input("rxId", sql.BigInt, prescriptionId)
      .query<{
        PrescriptionId: string;
        PrescriptionNumber: string | null;
        PrescriptionDate: Date | string;
        Status: string;
        DiagnosisSnapshot: string | null;
        GeneralAdvice: string | null;
        FollowUpDate: Date | string | null;
        PatientId: string;
        PatientNumber: string;
        FirstName: string;
        LastName: string | null;
        Age: number | null;
        Gender: string | null;
        Phone: string | null;
        VisitId: string | null;
        VisitDateKey: Date | string | null;
        TokenNumber: number | null;
        DoctorName: string | null;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), rx.PrescriptionId) AS PrescriptionId,
          rx.PrescriptionNumber,
          rx.PrescriptionDate,
          rx.Status,
          rx.DiagnosisSnapshot,
          rx.GeneralAdvice,
          rx.FollowUpDate,
          CONVERT(NVARCHAR(32), p.PatientId) AS PatientId,
          p.PatientNumber,
          p.FirstName,
          p.LastName,
          p.Age,
          p.Gender,
          p.Phone,
          CONVERT(NVARCHAR(32), rx.VisitId) AS VisitId,
          v.VisitDateKey,
          v.TokenNumber,
          u.Name AS DoctorName
        FROM dbo.Prescriptions rx
        INNER JOIN dbo.Patients p ON p.PatientId = rx.PatientId
        LEFT JOIN dbo.Visits v ON v.VisitId = rx.VisitId
        LEFT JOIN dbo.Users u ON u.UserId = rx.DoctorId
        WHERE rx.PrescriptionId = @rxId;
      `);

    const header = headerRes.recordset[0];
    if (!header) {
      throw new AppError("Prescription not found.", "NOT_FOUND", 404);
    }
    if (header.Status === "DRAFT") {
      throw new AppError(
        "Draft prescriptions cannot be dispensed. Finalize the prescription first.",
        "PRESCRIPTION_NOT_FINALIZED",
        409,
      );
    }

    const itemsRes = await pool
      .request()
      .input("rxId", sql.BigInt, prescriptionId)
      .query<{
        PrescriptionItemId: string;
        MedicineId: string | null;
        MedicineNameSnapshot: string;
        GenericNameSnapshot: string | null;
        StrengthSnapshot: string | null;
        Dosage: string | null;
        FrequencySnapshot: string | null;
        Frequency: string | null;
        Duration: string | null;
        RouteSnapshot: string | null;
        FoodInstructionSnapshot: string | null;
        Quantity: number;
        PharmacyType: string;
        IsExternal: boolean;
        PreviouslyDispensedQty: number;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), pi.PrescriptionItemId) AS PrescriptionItemId,
          CONVERT(NVARCHAR(32), pi.MedicineId) AS MedicineId,
          pi.MedicineNameSnapshot,
          pi.GenericNameSnapshot,
          pi.StrengthSnapshot,
          pi.Dosage,
          pi.FrequencySnapshot,
          pi.Frequency,
          pi.Duration,
          pi.RouteSnapshot,
          pi.FoodInstructionSnapshot,
          pi.Quantity,
          pi.PharmacyType,
          pi.IsExternal,
          COALESCE((
            SELECT SUM(mdi.DispensedQuantity)
            FROM dbo.MedicineDispensingItems mdi
            INNER JOIN dbo.MedicineDispensings md ON md.DispensingId = mdi.DispensingId
            WHERE mdi.PrescriptionItemId = pi.PrescriptionItemId
              AND md.Status <> 'CANCELLED'
          ), 0) AS PreviouslyDispensedQty
        FROM dbo.PrescriptionItems pi
        WHERE pi.PrescriptionId = @rxId
        ORDER BY pi.DisplayOrder ASC, pi.PrescriptionItemId ASC;
      `);

    const medicineIds = Array.from(
      new Set(
        itemsRes.recordset
          .filter((i) => i.MedicineId && i.PharmacyType === "IN_HOUSE" && !i.IsExternal)
          .map((i) => i.MedicineId!),
      ),
    );

    const batchesByMed = new Map<string, FefoBatchCandidate[]>();
    if (medicineIds.length > 0) {
      const bReq = pool.request();
      const paramsList = medicineIds.map((id, idx) => {
        bReq.input(`m${idx}`, sql.BigInt, id);
        return `@m${idx}`;
      });
      const bRes = await bReq.query<{
        BatchId: string;
        MedicineId: string;
        BatchNumber: string;
        ExpiryDate: Date | string;
        AvailableQuantity: number;
        PurchaseRatePaise: string | number;
        SellingPricePaise: string | number;
        IsActive: boolean;
        SupplierName: string;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), b.BatchId) AS BatchId,
          CONVERT(NVARCHAR(32), b.MedicineId) AS MedicineId,
          b.BatchNumber,
          b.ExpiryDate,
          b.AvailableQuantity,
          b.PurchaseRatePaise,
          b.SellingPricePaise,
          b.IsActive,
          s.SupplierName
        FROM dbo.MedicineBatches b
        INNER JOIN dbo.Suppliers s ON s.SupplierId = b.SupplierId
        WHERE b.MedicineId IN (${paramsList.join(",")})
          AND b.IsActive = 1
          AND b.AvailableQuantity > 0
          AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME())
        ORDER BY b.ExpiryDate ASC, b.BatchId ASC;
      `);

      for (const b of bRes.recordset) {
        const medKey = String(b.MedicineId);
        const list = batchesByMed.get(medKey) ?? [];
        list.push({
          batchId: String(b.BatchId),
          batchNumber: b.BatchNumber,
          expiryDate: toDateOnly(b.ExpiryDate),
          availableQuantity: Number(b.AvailableQuantity),
          purchaseRatePaise: Number(b.PurchaseRatePaise),
          sellingPricePaise: Number(b.SellingPricePaise),
          isActive: Boolean(b.IsActive),
          supplierName: b.SupplierName,
        });
        batchesByMed.set(medKey, list);
      }
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const items = itemsRes.recordset.map((item) => {
      const isExternal = item.PharmacyType === "EXTERNAL" || Boolean(item.IsExternal);
      const prescribed = Number(item.Quantity);
      const prevDisp = Number(item.PreviouslyDispensedQty);
      const remaining = Math.max(0, prescribed - prevDisp);
      const eligibleBatches =
        !isExternal && item.MedicineId ? batchesByMed.get(String(item.MedicineId)) ?? [] : [];
      const fefo =
        !isExternal && remaining > 0
          ? computeFefoAllocation(eligibleBatches, remaining, todayIso)
          : { allocations: [], allocatedQuantity: 0, shortfallQuantity: 0 };

      let status: "EXTERNAL" | "PENDING" | "PARTIAL" | "COMPLETED" = "PENDING";
      if (isExternal) status = "EXTERNAL";
      else if (remaining === 0) status = "COMPLETED";
      else if (prevDisp > 0) status = "PARTIAL";

      return {
        prescriptionItemId: String(item.PrescriptionItemId),
        medicineId: item.MedicineId ? String(item.MedicineId) : null,
        medicineName: item.MedicineNameSnapshot,
        genericName: item.GenericNameSnapshot,
        strength: item.StrengthSnapshot,
        dosage: item.Dosage,
        frequency: item.FrequencySnapshot ?? item.Frequency,
        duration: item.Duration,
        route: item.RouteSnapshot,
        foodInstructions: item.FoodInstructionSnapshot,
        prescribedQuantity: prescribed,
        previouslyDispensedQuantity: prevDisp,
        remainingQuantity: remaining,
        pharmacyType: isExternal ? "EXTERNAL" : "IN_HOUSE",
        dispensingStatus: status,
        eligibleBatches,
        suggestedFefo: fefo,
      };
    });

    return {
      prescription: {
        prescriptionId: String(header.PrescriptionId),
        prescriptionNumber: header.PrescriptionNumber ?? `RX-${header.PrescriptionId}`,
        prescriptionDate: toDateOnly(header.PrescriptionDate),
        status: header.Status,
        diagnosis: header.DiagnosisSnapshot,
        generalAdvice: header.GeneralAdvice,
        followUpDate: header.FollowUpDate ? toDateOnly(header.FollowUpDate) : null,
        doctorName: header.DoctorName,
      },
      patient: {
        patientId: String(header.PatientId),
        patientNumber: header.PatientNumber,
        patientName: formatFullName(header.FirstName, header.LastName),
        age: header.Age !== null ? Number(header.Age) : null,
        gender: header.Gender,
        phone: header.Phone,
        visitId: header.VisitId ? String(header.VisitId) : null,
        visitDate: header.VisitDateKey ? toDateOnly(header.VisitDateKey) : null,
        tokenNumber: header.TokenNumber !== null ? Number(header.TokenNumber) : null,
      },
      items,
    };
  } catch (error) {
    handleDispensingSqlError(error);
  }
}

export async function confirmDispensing(rawInput: unknown, actorUserId?: string) {
  const input = confirmDispensingSchema.parse(rawInput);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;
  const todayIso = new Date().toISOString().slice(0, 10);

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      // Idempotency check
      if (input.idempotencyKey) {
        const dupRes = await new sql.Request(transaction)
          .input("key", sql.NVarChar(100), input.idempotencyKey)
          .query<{ DispensingId: string; DispensingNumber: string; TotalAmountPaise: string | number }>(`
            SELECT CONVERT(NVARCHAR(32), DispensingId) AS DispensingId, DispensingNumber, TotalAmountPaise
            FROM dbo.MedicineDispensings WITH (UPDLOCK, HOLDLOCK)
            WHERE IdempotencyKey = @key;
          `);
        if (dupRes.recordset[0]) {
          await transaction.commit();
          return {
            dispensingId: String(dupRes.recordset[0].DispensingId),
            dispensingNumber: dupRes.recordset[0].DispensingNumber,
            totalAmountPaise: Number(dupRes.recordset[0].TotalAmountPaise),
            duplicateIgnored: true,
          };
        }
      }

      // Lock prescription header
      const rxRes = await new sql.Request(transaction)
        .input("rxId", sql.BigInt, input.prescriptionId)
        .query<{
          PrescriptionId: string;
          PatientId: string;
          VisitId: string | null;
          Status: string;
          PrescriptionNumber: string | null;
        }>(`
          SELECT
            CONVERT(NVARCHAR(32), PrescriptionId) AS PrescriptionId,
            CONVERT(NVARCHAR(32), PatientId) AS PatientId,
            CONVERT(NVARCHAR(32), VisitId) AS VisitId,
            Status,
            PrescriptionNumber
          FROM dbo.Prescriptions WITH (UPDLOCK, HOLDLOCK)
          WHERE PrescriptionId = @rxId;
        `);
      const rx = rxRes.recordset[0];
      if (!rx) throw new AppError("Prescription not found.", "NOT_FOUND", 404);
      if (rx.Status !== "FINALIZED") {
        throw new AppError(
          `Cannot dispense a prescription with status ${rx.Status}.`,
          "PRESCRIPTION_NOT_ELIGIBLE",
          409,
        );
      }

      const seqRes = await new sql.Request(transaction).query<{ SeqVal: string | number }>(
        "SELECT NEXT VALUE FOR dbo.DispensingNumberSeq AS SeqVal;",
      );
      const dispNumber = `DISP-${new Date().getUTCFullYear()}-${String(Number(seqRes.recordset[0]?.SeqVal ?? 1)).padStart(5, "0")}`;

      const dispIns = await new sql.Request(transaction)
        .input("num", sql.NVarChar(32), dispNumber)
        .input("idemKey", sql.NVarChar(100), input.idempotencyKey)
        .input("rxId", sql.BigInt, input.prescriptionId)
        .input("patId", sql.BigInt, rx.PatientId)
        .input("visitId", sql.BigInt, rx.VisitId)
        .input("userId", sql.BigInt, userIdVal)
        .input("notes", sql.NVarChar(1000), input.notes)
        .query<{ DispensingId: string }>(`
          INSERT INTO dbo.MedicineDispensings (
            DispensingNumber, IdempotencyKey, PrescriptionId, PatientId, VisitId,
            Status, BillingStatus, DispensedByUserId, TotalAmountPaise, Notes
          )
          OUTPUT CONVERT(NVARCHAR(32), INSERTED.DispensingId) AS DispensingId
          VALUES (
            @num, @idemKey, @rxId, @patId, @visitId,
            'CONFIRMED', 'PENDING', @userId, 0, @notes
          );
        `);
      const dispensingId = String(dispIns.recordset[0]!.DispensingId);

      let grandTotalPaise = 0;
      const billedLines: Array<{
        dispensingItemId: string;
        description: string;
        quantity: number;
        unitPricePaise: number;
        lineTotalPaise: number;
      }> = [];

      for (const reqItem of input.items) {
        const rxItemRes = await new sql.Request(transaction)
          .input("itemId", sql.BigInt, reqItem.prescriptionItemId)
          .input("rxId", sql.BigInt, input.prescriptionId)
          .query<{
            PrescriptionItemId: string;
            MedicineId: string | null;
            MedicineNameSnapshot: string;
            StrengthSnapshot: string | null;
            Quantity: number;
            PharmacyType: string;
            IsExternal: boolean;
          }>(`
            SELECT
              CONVERT(NVARCHAR(32), PrescriptionItemId) AS PrescriptionItemId,
              CONVERT(NVARCHAR(32), MedicineId) AS MedicineId,
              MedicineNameSnapshot, StrengthSnapshot, Quantity, PharmacyType, IsExternal
            FROM dbo.PrescriptionItems WITH (UPDLOCK, HOLDLOCK)
            WHERE PrescriptionItemId = @itemId AND PrescriptionId = @rxId;
          `);
        const rxItem = rxItemRes.recordset[0];
        if (!rxItem) {
          throw new AppError("Prescription item not found.", "RX_ITEM_NOT_FOUND", 404);
        }
        if (rxItem.PharmacyType === "EXTERNAL" || rxItem.IsExternal) {
          throw new AppError(
            `${rxItem.MedicineNameSnapshot} is classified as EXTERNAL and cannot be dispensed from clinic stock.`,
            "EXTERNAL_MEDICINE_NOT_DISPENSABLE",
            409,
          );
        }
        if (!rxItem.MedicineId) {
          throw new AppError(
            `${rxItem.MedicineNameSnapshot} is not linked to a Medicine Master record.`,
            "MISSING_MEDICINE_LINK",
            409,
          );
        }

        const prevRes = await new sql.Request(transaction)
          .input("itemId", sql.BigInt, reqItem.prescriptionItemId)
          .query<{ PrevQty: number }>(`
            SELECT COALESCE(SUM(mdi.DispensedQuantity), 0) AS PrevQty
            FROM dbo.MedicineDispensingItems mdi WITH (UPDLOCK, HOLDLOCK)
            INNER JOIN dbo.MedicineDispensings md ON md.DispensingId = mdi.DispensingId
            WHERE mdi.PrescriptionItemId = @itemId AND md.Status <> 'CANCELLED';
          `);
        const prevDisp = Number(prevRes.recordset[0]?.PrevQty ?? 0);
        const remaining = Number(rxItem.Quantity) - prevDisp;
        if (reqItem.quantityToDispense > remaining) {
          throw new AppError(
            `Cannot dispense ${reqItem.quantityToDispense} of ${rxItem.MedicineNameSnapshot}. Remaining quantity is ${remaining}.`,
            "OVER_DISPENSING",
            409,
          );
        }

        // Lock requested batches
        const batchMap = new Map<string, FefoBatchCandidate>();
        for (const alloc of reqItem.allocations) {
          if (batchMap.has(alloc.batchId)) continue;
          const bRes = await new sql.Request(transaction)
            .input("batchId", sql.BigInt, alloc.batchId)
            .input("medId", sql.BigInt, rxItem.MedicineId)
            .query<{
              BatchId: string;
              BatchNumber: string;
              ExpiryDate: Date | string;
              AvailableQuantity: number;
              PurchaseRatePaise: string | number;
              SellingPricePaise: string | number;
              IsActive: boolean;
            }>(`
              SELECT
                CONVERT(NVARCHAR(32), BatchId) AS BatchId,
                BatchNumber, ExpiryDate, AvailableQuantity,
                PurchaseRatePaise, SellingPricePaise, IsActive
              FROM dbo.MedicineBatches WITH (UPDLOCK, HOLDLOCK)
              WHERE BatchId = @batchId AND MedicineId = @medId;
            `);
          const b = bRes.recordset[0];
          if (b) {
            batchMap.set(String(b.BatchId), {
              batchId: String(b.BatchId),
              batchNumber: b.BatchNumber,
              expiryDate: toDateOnly(b.ExpiryDate),
              availableQuantity: Number(b.AvailableQuantity),
              purchaseRatePaise: Number(b.PurchaseRatePaise),
              sellingPricePaise: Number(b.SellingPricePaise),
              isActive: Boolean(b.IsActive),
            });
          }
        }

        validateBatchAllocations(reqItem.quantityToDispense, reqItem.allocations, batchMap, todayIso);

        let lineTotalPaise = 0;
        for (const alloc of reqItem.allocations) {
          const b = batchMap.get(alloc.batchId)!;
          lineTotalPaise += alloc.quantity * b.sellingPricePaise;
        }
        const weightedUnitPricePaise = Math.round(lineTotalPaise / reqItem.quantityToDispense);

        const itemIns = await new sql.Request(transaction)
          .input("dispId", sql.BigInt, dispensingId)
          .input("rxItemId", sql.BigInt, reqItem.prescriptionItemId)
          .input("medId", sql.BigInt, rxItem.MedicineId)
          .input("name", sql.NVarChar(200), rxItem.MedicineNameSnapshot)
          .input("strength", sql.NVarChar(60), rxItem.StrengthSnapshot)
          .input("rxQty", sql.Int, Number(rxItem.Quantity))
          .input("prevQty", sql.Int, prevDisp)
          .input("dispQty", sql.Int, reqItem.quantityToDispense)
          .input("unitPrice", sql.BigInt, weightedUnitPricePaise)
          .input("lineTotal", sql.BigInt, lineTotalPaise)
          .query<{ DispensingItemId: string }>(`
            INSERT INTO dbo.MedicineDispensingItems (
              DispensingId, PrescriptionItemId, MedicineId, MedicineNameSnapshot, StrengthSnapshot,
              PrescribedQuantity, PreviouslyDispensedQuantity, DispensedQuantity, SellingPricePaise, LineTotalPaise
            )
            OUTPUT CONVERT(NVARCHAR(32), INSERTED.DispensingItemId) AS DispensingItemId
            VALUES (
              @dispId, @rxItemId, @medId, @name, @strength,
              @rxQty, @prevQty, @dispQty, @unitPrice, @lineTotal
            );
          `);
        const dispensingItemId = String(itemIns.recordset[0]!.DispensingItemId);

        for (const alloc of reqItem.allocations) {
          const b = batchMap.get(alloc.batchId)!;
          const nextQty = b.availableQuantity - alloc.quantity;
          if (nextQty < 0) {
            throw new AppError(`Negative stock prevented for batch ${b.batchNumber}.`, "NEGATIVE_STOCK", 409);
          }

          await new sql.Request(transaction)
            .input("dispItemId", sql.BigInt, dispensingItemId)
            .input("batchId", sql.BigInt, alloc.batchId)
            .input("batchNum", sql.NVarChar(80), b.batchNumber)
            .input("expDate", sql.Date, b.expiryDate)
            .input("qty", sql.Int, alloc.quantity)
            .input("buyPaise", sql.BigInt, b.purchaseRatePaise)
            .input("sellPaise", sql.BigInt, b.sellingPricePaise)
            .query(`
              INSERT INTO dbo.MedicineDispensingBatchAllocations (
                DispensingItemId, BatchId, BatchNumberSnapshot, ExpiryDateSnapshot,
                QuantityDispensed, PurchasePricePaise, SellingPricePaise
              )
              VALUES (
                @dispItemId, @batchId, @batchNum, @expDate,
                @qty, @buyPaise, @sellPaise
              );
            `);

          await new sql.Request(transaction)
            .input("batchId", sql.BigInt, alloc.batchId)
            .input("nextQty", sql.Int, nextQty)
            .query("UPDATE dbo.MedicineBatches SET AvailableQuantity = @nextQty, UpdatedAt = SYSUTCDATETIME() WHERE BatchId = @batchId;");

          b.availableQuantity = nextQty;

          await new sql.Request(transaction)
            .input("medId", sql.BigInt, rxItem.MedicineId)
            .input("batchId", sql.BigInt, alloc.batchId)
            .input("qtyOut", sql.Int, alloc.quantity)
            .input("balance", sql.Int, nextQty)
            .input("refId", sql.NVarChar(64), dispNumber)
            .input("reason", sql.NVarChar(500), `Dispensed for ${rx.PrescriptionNumber ?? `RX-${rx.PrescriptionId}`}`)
            .input("userId", sql.BigInt, userIdVal)
            .query(`
              INSERT INTO dbo.InventoryStockMovements (
                MedicineId, BatchId, MovementType, QuantityIn, QuantityOut,
                BalanceAfter, ReferenceType, ReferenceId, Reason, CreatedByUserId
              )
              VALUES (
                @medId, @batchId, 'DISPENSED', 0, @qtyOut,
                @balance, 'DISPENSING', @refId, @reason, @userId
              );
            `);
        }

        grandTotalPaise += lineTotalPaise;
        billedLines.push({
          dispensingItemId,
          description: `${rxItem.MedicineNameSnapshot}${rxItem.StrengthSnapshot ? ` ${rxItem.StrengthSnapshot}` : ""} (${dispNumber})`,
          quantity: reqItem.quantityToDispense,
          unitPricePaise: weightedUnitPricePaise,
          lineTotalPaise,
        });
      }

      // Billing integration (creates supplementary invoice with unique DispensingItemId guard; never alters paid invoices)
      let invoiceId: string | null = null;
      let invoiceNumber: string | null = null;
      let billingStatus: "BILLED" | "FOLLOW_UP_REQUIRED" = "FOLLOW_UP_REQUIRED";

      if (rx.VisitId && grandTotalPaise > 0) {
        const invSeq = await new sql.Request(transaction).query<{ SeqVal: string | number }>(
          "SELECT NEXT VALUE FOR dbo.InvoiceNumberSeq AS SeqVal;",
        );
        invoiceNumber = `INV-${new Date().getUTCFullYear()}-${String(Number(invSeq.recordset[0]?.SeqVal ?? 1)).padStart(5, "0")}`;

        const invIns = await new sql.Request(transaction)
          .input("invNum", sql.NVarChar(32), invoiceNumber)
          .input("patId", sql.BigInt, rx.PatientId)
          .input("visitId", sql.BigInt, rx.VisitId)
          .input("total", sql.BigInt, grandTotalPaise)
          .query<{ InvoiceId: string }>(`
            INSERT INTO dbo.Invoices (InvoiceNumber, PatientId, VisitId, TotalPaise, PaidPaise)
            OUTPUT CONVERT(NVARCHAR(32), INSERTED.InvoiceId) AS InvoiceId
            VALUES (@invNum, @patId, @visitId, @total, 0);
          `);
        invoiceId = String(invIns.recordset[0]!.InvoiceId);

        for (const bl of billedLines) {
          await new sql.Request(transaction)
            .input("invId", sql.BigInt, invoiceId)
            .input("desc", sql.NVarChar(250), bl.description.slice(0, 250))
            .input("qty", sql.Int, bl.quantity)
            .input("unitPrice", sql.BigInt, bl.unitPricePaise)
            .input("lineTotal", sql.BigInt, bl.lineTotalPaise)
            .input("dispItemId", sql.BigInt, bl.dispensingItemId)
            .query(`
              INSERT INTO dbo.InvoiceItems (InvoiceId, DescriptionSnapshot, Quantity, UnitPricePaise, LineTotalPaise, DispensingItemId)
              VALUES (@invId, @desc, @qty, @unitPrice, @lineTotal, @dispItemId);
            `);
        }
        billingStatus = "BILLED";
      }

      await new sql.Request(transaction)
        .input("dispId", sql.BigInt, dispensingId)
        .input("total", sql.BigInt, grandTotalPaise)
        .input("billStatus", sql.NVarChar(25), billingStatus)
        .input("invId", sql.BigInt, invoiceId)
        .query(`
          UPDATE dbo.MedicineDispensings
          SET TotalAmountPaise = @total, BillingStatus = @billStatus, InvoiceId = @invId, UpdatedAt = SYSUTCDATETIME()
          WHERE DispensingId = @dispId;
        `);

      await transaction.commit();
      return {
        dispensingId,
        dispensingNumber: dispNumber,
        totalAmountPaise: grandTotalPaise,
        billingStatus,
        invoiceId,
        invoiceNumber,
      };
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }
  } catch (error) {
    handleDispensingSqlError(error);
  }
}

export async function listDispensingHistory(params: { search?: string; patientId?: string; date?: string }) {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    const conditions: string[] = [];

    if (params.patientId && isValidBigIntId(params.patientId)) {
      req.input("patId", sql.BigInt, params.patientId);
      conditions.push("md.PatientId = @patId");
    }
    const search = (params.search ?? "").trim().slice(0, 100);
    if (search) {
      req.input("search", sql.NVarChar(120), `%${search}%`);
      conditions.push(`(
        md.DispensingNumber LIKE @search
        OR rx.PrescriptionNumber LIKE @search
        OR p.FirstName LIKE @search
        OR p.LastName LIKE @search
        OR p.PatientNumber LIKE @search
        OR p.Phone LIKE @search
      )`);
    }
    if (params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
      req.input("dispDate", sql.Date, params.date);
      conditions.push("CONVERT(DATE, md.DispensedAt) = @dispDate");
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const res = await req.query<{
      DispensingId: string;
      DispensingNumber: string;
      PrescriptionId: string;
      PrescriptionNumber: string | null;
      PatientId: string;
      PatientNumber: string;
      FirstName: string;
      LastName: string | null;
      DispensedAt: Date | string;
      Status: string;
      BillingStatus: string;
      InvoiceNumber: string | null;
      TotalAmountPaise: string | number;
      ItemCount: number;
      DispensedByName: string | null;
    }>(`
      SELECT TOP (200)
        CONVERT(NVARCHAR(32), md.DispensingId) AS DispensingId,
        md.DispensingNumber,
        CONVERT(NVARCHAR(32), md.PrescriptionId) AS PrescriptionId,
        rx.PrescriptionNumber,
        CONVERT(NVARCHAR(32), md.PatientId) AS PatientId,
        p.PatientNumber,
        p.FirstName,
        p.LastName,
        md.DispensedAt,
        md.Status,
        md.BillingStatus,
        inv.InvoiceNumber,
        md.TotalAmountPaise,
        (SELECT COUNT(1) FROM dbo.MedicineDispensingItems mdi WHERE mdi.DispensingId = md.DispensingId) AS ItemCount,
        u.Name AS DispensedByName
      FROM dbo.MedicineDispensings md
      INNER JOIN dbo.Prescriptions rx ON rx.PrescriptionId = md.PrescriptionId
      INNER JOIN dbo.Patients p ON p.PatientId = md.PatientId
      LEFT JOIN dbo.Invoices inv ON inv.InvoiceId = md.InvoiceId
      LEFT JOIN dbo.Users u ON u.UserId = md.DispensedByUserId
      ${where}
      ORDER BY md.DispensedAt DESC, md.DispensingId DESC;
    `);

    return res.recordset.map((r) => ({
      dispensingId: String(r.DispensingId),
      dispensingNumber: r.DispensingNumber,
      prescriptionId: String(r.PrescriptionId),
      prescriptionNumber: r.PrescriptionNumber ?? `RX-${r.PrescriptionId}`,
      patientId: String(r.PatientId),
      patientNumber: r.PatientNumber,
      patientName: formatFullName(r.FirstName, r.LastName),
      dispensedAt: toIso(r.DispensedAt),
      status: r.Status,
      billingStatus: r.BillingStatus,
      invoiceNumber: r.InvoiceNumber,
      totalAmountPaise: Number(r.TotalAmountPaise),
      itemCount: Number(r.ItemCount),
      dispensedByName: r.DispensedByName,
    }));
  } catch (error) {
    handleDispensingSqlError(error);
  }
}

export async function getDispensingRecord(dispensingId: string) {
  if (!isValidBigIntId(dispensingId)) {
    throw new AppError("Invalid dispensing ID.", "INVALID_ID", 400);
  }

  try {
    const pool = await connectSQLServer();
    const hRes = await pool
      .request()
      .input("id", sql.BigInt, dispensingId)
      .query<{
        DispensingId: string;
        DispensingNumber: string;
        PrescriptionId: string;
        PrescriptionNumber: string | null;
        PatientId: string;
        PatientNumber: string;
        FirstName: string;
        LastName: string | null;
        Phone: string | null;
        TokenNumber: number | null;
        DispensedAt: Date | string;
        Status: string;
        BillingStatus: string;
        InvoiceId: string | null;
        InvoiceNumber: string | null;
        InvoicePaidPaise: string | number | null;
        InvoiceTotalPaise: string | number | null;
        TotalAmountPaise: string | number;
        Notes: string | null;
        DispensedByName: string | null;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), md.DispensingId) AS DispensingId,
          md.DispensingNumber,
          CONVERT(NVARCHAR(32), md.PrescriptionId) AS PrescriptionId,
          rx.PrescriptionNumber,
          CONVERT(NVARCHAR(32), md.PatientId) AS PatientId,
          p.PatientNumber,
          p.FirstName,
          p.LastName,
          p.Phone,
          v.TokenNumber,
          md.DispensedAt,
          md.Status,
          md.BillingStatus,
          CONVERT(NVARCHAR(32), md.InvoiceId) AS InvoiceId,
          inv.InvoiceNumber,
          inv.PaidPaise AS InvoicePaidPaise,
          inv.TotalPaise AS InvoiceTotalPaise,
          md.TotalAmountPaise,
          md.Notes,
          u.Name AS DispensedByName
        FROM dbo.MedicineDispensings md
        INNER JOIN dbo.Prescriptions rx ON rx.PrescriptionId = md.PrescriptionId
        INNER JOIN dbo.Patients p ON p.PatientId = md.PatientId
        LEFT JOIN dbo.Visits v ON v.VisitId = md.VisitId
        LEFT JOIN dbo.Invoices inv ON inv.InvoiceId = md.InvoiceId
        LEFT JOIN dbo.Users u ON u.UserId = md.DispensedByUserId
        WHERE md.DispensingId = @id;
      `);

    const h = hRes.recordset[0];
    if (!h) throw new AppError("Dispensing record not found.", "NOT_FOUND", 404);

    const itemsRes = await pool
      .request()
      .input("id", sql.BigInt, dispensingId)
      .query<{
        DispensingItemId: string;
        MedicineId: string;
        MedicineNameSnapshot: string;
        StrengthSnapshot: string | null;
        PrescribedQuantity: number;
        PreviouslyDispensedQuantity: number;
        DispensedQuantity: number;
        SellingPricePaise: string | number;
        LineTotalPaise: string | number;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), DispensingItemId) AS DispensingItemId,
          CONVERT(NVARCHAR(32), MedicineId) AS MedicineId,
          MedicineNameSnapshot, StrengthSnapshot,
          PrescribedQuantity, PreviouslyDispensedQuantity, DispensedQuantity,
          SellingPricePaise, LineTotalPaise
        FROM dbo.MedicineDispensingItems
        WHERE DispensingId = @id
        ORDER BY DispensingItemId ASC;
      `);

    const allocRes = await pool
      .request()
      .input("id", sql.BigInt, dispensingId)
      .query<{
        AllocationId: string;
        DispensingItemId: string;
        BatchId: string;
        BatchNumberSnapshot: string;
        ExpiryDateSnapshot: Date | string;
        QuantityDispensed: number;
        PurchasePricePaise: string | number;
        SellingPricePaise: string | number;
        ReturnedQty: number;
      }>(`
        SELECT
          CONVERT(NVARCHAR(32), a.AllocationId) AS AllocationId,
          CONVERT(NVARCHAR(32), a.DispensingItemId) AS DispensingItemId,
          CONVERT(NVARCHAR(32), a.BatchId) AS BatchId,
          a.BatchNumberSnapshot,
          a.ExpiryDateSnapshot,
          a.QuantityDispensed,
          a.PurchasePricePaise,
          a.SellingPricePaise,
          COALESCE((
            SELECT SUM(ri.ReturnQuantity)
            FROM dbo.MedicineReturnItems ri
            INNER JOIN dbo.MedicineReturns mr ON mr.ReturnId = ri.ReturnId
            WHERE ri.DispensingItemId = a.DispensingItemId
              AND ri.BatchId = a.BatchId
              AND mr.Status <> 'REJECTED'
          ), 0) AS ReturnedQty
        FROM dbo.MedicineDispensingBatchAllocations a
        INNER JOIN dbo.MedicineDispensingItems mdi ON mdi.DispensingItemId = a.DispensingItemId
        WHERE mdi.DispensingId = @id
        ORDER BY a.AllocationId ASC;
      `);

    const allocByItem = new Map<string, Array<{
      allocationId: string;
      batchId: string;
      batchNumber: string;
      expiryDate: string;
      quantityDispensed: number;
      returnedQuantity: number;
      purchasePricePaise: number;
      sellingPricePaise: number;
    }>>();

    for (const a of allocRes.recordset) {
      const key = String(a.DispensingItemId);
      const list = allocByItem.get(key) ?? [];
      list.push({
        allocationId: String(a.AllocationId),
        batchId: String(a.BatchId),
        batchNumber: a.BatchNumberSnapshot,
        expiryDate: toDateOnly(a.ExpiryDateSnapshot),
        quantityDispensed: Number(a.QuantityDispensed),
        returnedQuantity: Number(a.ReturnedQty),
        purchasePricePaise: Number(a.PurchasePricePaise),
        sellingPricePaise: Number(a.SellingPricePaise),
      });
      allocByItem.set(key, list);
    }

    let paymentStatus = "PENDING";
    if (h.InvoiceTotalPaise !== null && h.InvoicePaidPaise !== null) {
      const invTotal = Number(h.InvoiceTotalPaise);
      const invPaid = Number(h.InvoicePaidPaise);
      if (invPaid >= invTotal && invTotal > 0) paymentStatus = "PAID";
      else if (invPaid > 0) paymentStatus = "PARTIAL";
      else paymentStatus = "UNPAID";
    }

    return {
      dispensingId: String(h.DispensingId),
      dispensingNumber: h.DispensingNumber,
      prescriptionId: String(h.PrescriptionId),
      prescriptionNumber: h.PrescriptionNumber ?? `RX-${h.PrescriptionId}`,
      patientId: String(h.PatientId),
      patientNumber: h.PatientNumber,
      patientName: formatFullName(h.FirstName, h.LastName),
      phone: h.Phone,
      tokenNumber: h.TokenNumber !== null ? Number(h.TokenNumber) : null,
      dispensedAt: toIso(h.DispensedAt),
      status: h.Status,
      billingStatus: h.BillingStatus,
      invoiceId: h.InvoiceId ? String(h.InvoiceId) : null,
      invoiceNumber: h.InvoiceNumber,
      paymentStatus,
      totalAmountPaise: Number(h.TotalAmountPaise),
      notes: h.Notes,
      dispensedByName: h.DispensedByName,
      items: itemsRes.recordset.map((item) => ({
        dispensingItemId: String(item.DispensingItemId),
        medicineId: String(item.MedicineId),
        medicineName: item.MedicineNameSnapshot,
        strength: item.StrengthSnapshot,
        prescribedQuantity: Number(item.PrescribedQuantity),
        previouslyDispensedQuantity: Number(item.PreviouslyDispensedQuantity),
        dispensedQuantity: Number(item.DispensedQuantity),
        sellingPricePaise: Number(item.SellingPricePaise),
        lineTotalPaise: Number(item.LineTotalPaise),
        allocations: allocByItem.get(String(item.DispensingItemId)) ?? [],
      })),
    };
  } catch (error) {
    handleDispensingSqlError(error);
  }
}

export async function listReturns() {
  try {
    const pool = await connectSQLServer();
    const res = await pool.request().query<{
      ReturnId: string;
      ReturnNumber: string;
      DispensingId: string;
      DispensingNumber: string;
      FirstName: string;
      LastName: string | null;
      ReturnDate: Date | string;
      ReturnReason: string;
      Status: string;
      TotalRefundPaise: string | number;
      ProcessedByName: string | null;
      ApprovedByName: string | null;
      ItemCount: number;
    }>(`
      SELECT TOP (200)
        CONVERT(NVARCHAR(32), mr.ReturnId) AS ReturnId,
        mr.ReturnNumber,
        CONVERT(NVARCHAR(32), mr.DispensingId) AS DispensingId,
        md.DispensingNumber,
        p.FirstName,
        p.LastName,
        mr.ReturnDate,
        mr.ReturnReason,
        mr.Status,
        mr.TotalRefundPaise,
        u1.Name AS ProcessedByName,
        u2.Name AS ApprovedByName,
        (SELECT COUNT(1) FROM dbo.MedicineReturnItems ri WHERE ri.ReturnId = mr.ReturnId) AS ItemCount
      FROM dbo.MedicineReturns mr
      INNER JOIN dbo.MedicineDispensings md ON md.DispensingId = mr.DispensingId
      INNER JOIN dbo.Patients p ON p.PatientId = mr.PatientId
      LEFT JOIN dbo.Users u1 ON u1.UserId = mr.ProcessedByUserId
      LEFT JOIN dbo.Users u2 ON u2.UserId = mr.ApprovedByUserId
      ORDER BY mr.ReturnDate DESC, mr.ReturnId DESC;
    `);
    return res.recordset.map((r) => ({
      returnId: String(r.ReturnId),
      returnNumber: r.ReturnNumber,
      dispensingId: String(r.DispensingId),
      dispensingNumber: r.DispensingNumber,
      patientName: formatFullName(r.FirstName, r.LastName),
      returnDate: toIso(r.ReturnDate),
      returnReason: r.ReturnReason,
      status: r.Status,
      totalRefundPaise: Number(r.TotalRefundPaise),
      processedByName: r.ProcessedByName,
      approvedByName: r.ApprovedByName,
      itemCount: Number(r.ItemCount),
    }));
  } catch (error) {
    handleDispensingSqlError(error);
  }
}

export async function createMedicineReturn(rawInput: unknown, actorUserId?: string) {
  const input = createReturnSchema.parse(rawInput);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const dispRes = await new sql.Request(transaction)
        .input("dispId", sql.BigInt, input.dispensingId)
        .query<{ PatientId: string; Status: string }>(`
          SELECT CONVERT(NVARCHAR(32), PatientId) AS PatientId, Status
          FROM dbo.MedicineDispensings WITH (UPDLOCK, HOLDLOCK)
          WHERE DispensingId = @dispId;
        `);
      const disp = dispRes.recordset[0];
      if (!disp) throw new AppError("Dispensing record not found.", "NOT_FOUND", 404);
      if (disp.Status === "CANCELLED") {
        throw new AppError("Cannot return medicines from a cancelled dispensing.", "INVALID_STATE", 409);
      }

      const seqRes = await new sql.Request(transaction).query<{ SeqVal: string | number }>(
        "SELECT NEXT VALUE FOR dbo.MedicineReturnNumberSeq AS SeqVal;",
      );
      const returnNumber = `RET-${new Date().getUTCFullYear()}-${String(Number(seqRes.recordset[0]?.SeqVal ?? 1)).padStart(5, "0")}`;

      const ins = await new sql.Request(transaction)
        .input("num", sql.NVarChar(32), returnNumber)
        .input("dispId", sql.BigInt, input.dispensingId)
        .input("patId", sql.BigInt, disp.PatientId)
        .input("reason", sql.NVarChar(500), input.returnReason)
        .input("userId", sql.BigInt, userIdVal)
        .query<{ ReturnId: string }>(`
          INSERT INTO dbo.MedicineReturns (ReturnNumber, DispensingId, PatientId, ReturnReason, Status, TotalRefundPaise, ProcessedByUserId)
          OUTPUT CONVERT(NVARCHAR(32), INSERTED.ReturnId) AS ReturnId
          VALUES (@num, @dispId, @patId, @reason, 'PENDING_APPROVAL', 0, @userId);
        `);
      const returnId = String(ins.recordset[0]!.ReturnId);

      let totalRefundPaise = 0;

      for (const item of input.items) {
        const allocRes = await new sql.Request(transaction)
          .input("dispItemId", sql.BigInt, item.dispensingItemId)
          .input("batchId", sql.BigInt, item.batchId)
          .input("dispId", sql.BigInt, input.dispensingId)
          .query<{ QuantityDispensed: number; SellingPricePaise: string | number; AlreadyReturned: number }>(`
            SELECT
              a.QuantityDispensed,
              a.SellingPricePaise,
              COALESCE((
                SELECT SUM(ri.ReturnQuantity)
                FROM dbo.MedicineReturnItems ri WITH (UPDLOCK, HOLDLOCK)
                INNER JOIN dbo.MedicineReturns mr ON mr.ReturnId = ri.ReturnId
                WHERE ri.DispensingItemId = a.DispensingItemId
                  AND ri.BatchId = a.BatchId
                  AND mr.Status <> 'REJECTED'
              ), 0) AS AlreadyReturned
            FROM dbo.MedicineDispensingBatchAllocations a
            INNER JOIN dbo.MedicineDispensingItems mdi ON mdi.DispensingItemId = a.DispensingItemId
            WHERE a.DispensingItemId = @dispItemId AND a.BatchId = @batchId AND mdi.DispensingId = @dispId;
          `);
        const alloc = allocRes.recordset[0];
        if (!alloc) {
          throw new AppError("Original batch allocation not found for this dispensing item.", "ALLOC_NOT_FOUND", 404);
        }
        const maxReturnable = Number(alloc.QuantityDispensed) - Number(alloc.AlreadyReturned);
        if (item.returnQuantity > maxReturnable) {
          throw new AppError(
            `Return quantity (${item.returnQuantity}) exceeds returnable quantity (${maxReturnable}).`,
            "OVER_RETURN",
            409,
          );
        }

        const refundPaise = item.returnQuantity * Number(alloc.SellingPricePaise);
        totalRefundPaise += refundPaise;

        await new sql.Request(transaction)
          .input("retId", sql.BigInt, returnId)
          .input("dispItemId", sql.BigInt, item.dispensingItemId)
          .input("batchId", sql.BigInt, item.batchId)
          .input("qty", sql.Int, item.returnQuantity)
          .input("disposition", sql.NVarChar(20), item.disposition)
          .input("refund", sql.BigInt, refundPaise)
          .input("reason", sql.NVarChar(500), item.reason)
          .query(`
            INSERT INTO dbo.MedicineReturnItems (ReturnId, DispensingItemId, BatchId, ReturnQuantity, Disposition, RefundAmountPaise, Reason)
            VALUES (@retId, @dispItemId, @batchId, @qty, @disposition, @refund, @reason);
          `);
      }

      await new sql.Request(transaction)
        .input("retId", sql.BigInt, returnId)
        .input("refund", sql.BigInt, totalRefundPaise)
        .query("UPDATE dbo.MedicineReturns SET TotalRefundPaise = @refund WHERE ReturnId = @retId;");

      await transaction.commit();
      return { returnId, returnNumber, status: "PENDING_APPROVAL", totalRefundPaise };
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }
  } catch (error) {
    handleDispensingSqlError(error);
  }
}

export async function approveMedicineReturn(returnId: string, approve: boolean, actorUserId?: string) {
  if (!isValidBigIntId(returnId)) throw new AppError("Invalid return ID.", "INVALID_ID", 400);
  const userIdVal = actorUserId && isValidBigIntId(actorUserId) ? actorUserId : null;
  const todayIso = new Date().toISOString().slice(0, 10);

  try {
    const pool = await connectSQLServer();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const rRes = await new sql.Request(transaction)
        .input("retId", sql.BigInt, returnId)
        .query<{ Status: string; DispensingId: string; ReturnNumber: string }>(`
          SELECT Status, CONVERT(NVARCHAR(32), DispensingId) AS DispensingId, ReturnNumber
          FROM dbo.MedicineReturns WITH (UPDLOCK, HOLDLOCK)
          WHERE ReturnId = @retId;
        `);
      const ret = rRes.recordset[0];
      if (!ret) throw new AppError("Return request not found.", "NOT_FOUND", 404);
      if (ret.Status !== "PENDING_APPROVAL") {
        throw new AppError("Return request has already been processed.", "ALREADY_PROCESSED", 409);
      }

      if (!approve) {
        await new sql.Request(transaction)
          .input("retId", sql.BigInt, returnId)
          .input("userId", sql.BigInt, userIdVal)
          .query(`
            UPDATE dbo.MedicineReturns
            SET Status = 'REJECTED', ApprovedByUserId = @userId, ApprovedAt = SYSUTCDATETIME()
            WHERE ReturnId = @retId;
          `);
        await transaction.commit();
        return { returnId, returnNumber: ret.ReturnNumber, status: "REJECTED" };
      }

      const itemsRes = await new sql.Request(transaction)
        .input("retId", sql.BigInt, returnId)
        .query<{
          DispensingItemId: string;
          MedicineId: string;
          BatchId: string;
          ReturnQuantity: number;
          Disposition: string;
          BatchNumber: string;
          ExpiryDate: Date | string;
          AvailableQuantity: number;
        }>(`
          SELECT
            CONVERT(NVARCHAR(32), ri.DispensingItemId) AS DispensingItemId,
            CONVERT(NVARCHAR(32), mdi.MedicineId) AS MedicineId,
            CONVERT(NVARCHAR(32), ri.BatchId) AS BatchId,
            ri.ReturnQuantity,
            ri.Disposition,
            b.BatchNumber,
            b.ExpiryDate,
            b.AvailableQuantity
          FROM dbo.MedicineReturnItems ri
          INNER JOIN dbo.MedicineDispensingItems mdi ON mdi.DispensingItemId = ri.DispensingItemId
          INNER JOIN dbo.MedicineBatches b WITH (UPDLOCK, HOLDLOCK) ON b.BatchId = ri.BatchId
          WHERE ri.ReturnId = @retId;
        `);

      for (const item of itemsRes.recordset) {
        if (item.Disposition === "RESTOCK") {
          const expIso = toDateOnly(item.ExpiryDate);
          if (expIso < todayIso) {
            throw new AppError(
              `Batch ${item.BatchNumber} is expired (${expIso}) and cannot be restocked.`,
              "EXPIRED_RESTOCK_BLOCKED",
              409,
            );
          }
          const nextQty = Number(item.AvailableQuantity) + Number(item.ReturnQuantity);
          await new sql.Request(transaction)
            .input("batchId", sql.BigInt, item.BatchId)
            .input("nextQty", sql.Int, nextQty)
            .query("UPDATE dbo.MedicineBatches SET AvailableQuantity = @nextQty, UpdatedAt = SYSUTCDATETIME() WHERE BatchId = @batchId;");

          await new sql.Request(transaction)
            .input("medId", sql.BigInt, item.MedicineId)
            .input("batchId", sql.BigInt, item.BatchId)
            .input("qtyIn", sql.Int, item.ReturnQuantity)
            .input("balance", sql.Int, nextQty)
            .input("refId", sql.NVarChar(64), ret.ReturnNumber)
            .input("userId", sql.BigInt, userIdVal)
            .query(`
              INSERT INTO dbo.InventoryStockMovements (
                MedicineId, BatchId, MovementType, QuantityIn, QuantityOut,
                BalanceAfter, ReferenceType, ReferenceId, Reason, CreatedByUserId
              )
              VALUES (
                @medId, @batchId, 'DISPENSING_REVERSAL', @qtyIn, 0,
                @balance, 'RETURN', @refId, N'Approved medicine return restock', @userId
              );
            `);
        }
      }

      await new sql.Request(transaction)
        .input("retId", sql.BigInt, returnId)
        .input("userId", sql.BigInt, userIdVal)
        .query(`
          UPDATE dbo.MedicineReturns
          SET Status = 'APPROVED', ApprovedByUserId = @userId, ApprovedAt = SYSUTCDATETIME()
          WHERE ReturnId = @retId;
        `);

      // Update original dispensing status (PARTIALLY_RETURNED / FULLY_RETURNED)
      const totalsRes = await new sql.Request(transaction)
        .input("dispId", sql.BigInt, ret.DispensingId)
        .query<{ TotalDisp: number; TotalRet: number }>(`
          SELECT
            COALESCE((SELECT SUM(DispensedQuantity) FROM dbo.MedicineDispensingItems WHERE DispensingId = @dispId), 0) AS TotalDisp,
            COALESCE((
              SELECT SUM(ri.ReturnQuantity)
              FROM dbo.MedicineReturnItems ri
              INNER JOIN dbo.MedicineReturns mr ON mr.ReturnId = ri.ReturnId
              INNER JOIN dbo.MedicineDispensingItems mdi ON mdi.DispensingItemId = ri.DispensingItemId
              WHERE mdi.DispensingId = @dispId AND mr.Status = 'APPROVED'
            ), 0) AS TotalRet;
        `);
      const t = totalsRes.recordset[0];
      const nextStatus =
        Number(t?.TotalRet ?? 0) >= Number(t?.TotalDisp ?? 0) && Number(t?.TotalDisp ?? 0) > 0
          ? "FULLY_RETURNED"
          : "PARTIALLY_RETURNED";

      await new sql.Request(transaction)
        .input("dispId", sql.BigInt, ret.DispensingId)
        .input("status", sql.NVarChar(25), nextStatus)
        .query("UPDATE dbo.MedicineDispensings SET Status = @status, UpdatedAt = SYSUTCDATETIME() WHERE DispensingId = @dispId;");

      await transaction.commit();
      return { returnId, returnNumber: ret.ReturnNumber, status: "APPROVED", dispensingStatus: nextStatus };
    } catch (txErr) {
      await transaction.rollback().catch(() => undefined);
      throw txErr;
    }
  } catch (error) {
    handleDispensingSqlError(error);
  }
}

export async function getAvailableBatches(medicineId?: string) {
  try {
    const pool = await connectSQLServer();
    const req = pool.request();
    let extra = "";
    if (medicineId && isValidBigIntId(medicineId)) {
      req.input("medId", sql.BigInt, medicineId);
      extra = "AND b.MedicineId = @medId";
    }
    const res = await req.query<{
      BatchId: string;
      MedicineId: string;
      MedicineName: string;
      BatchNumber: string;
      ExpiryDate: Date | string;
      AvailableQuantity: number;
      PurchaseRatePaise: string | number;
      SellingPricePaise: string | number;
      SupplierName: string;
    }>(`
      SELECT TOP (250)
        CONVERT(NVARCHAR(32), b.BatchId) AS BatchId,
        CONVERT(NVARCHAR(32), b.MedicineId) AS MedicineId,
        m.Name AS MedicineName,
        b.BatchNumber,
        b.ExpiryDate,
        b.AvailableQuantity,
        b.PurchaseRatePaise,
        b.SellingPricePaise,
        s.SupplierName
      FROM dbo.MedicineBatches b
      INNER JOIN dbo.Medicines m ON m.MedicineId = b.MedicineId
      INNER JOIN dbo.Suppliers s ON s.SupplierId = b.SupplierId
      WHERE b.IsActive = 1 AND b.AvailableQuantity > 0 AND b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) ${extra}
      ORDER BY b.ExpiryDate ASC, m.Name ASC;
    `);
    return res.recordset.map((r) => ({
      batchId: String(r.BatchId),
      medicineId: String(r.MedicineId),
      medicineName: r.MedicineName,
      batchNumber: r.BatchNumber,
      expiryDate: toDateOnly(r.ExpiryDate),
      availableQuantity: Number(r.AvailableQuantity),
      purchaseRatePaise: Number(r.PurchaseRatePaise),
      sellingPricePaise: Number(r.SellingPricePaise),
      supplierName: r.SupplierName,
    }));
  } catch (error) {
    handleDispensingSqlError(error);
  }
}
