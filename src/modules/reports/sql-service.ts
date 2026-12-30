import sql from "mssql/msnodesqlv8";
import { connectSQLServer } from "@/lib/sqlserver";
import type { ResolvedDateRange } from "@/modules/reports/date-range";

export async function getDashboardReport(range: ResolvedDateRange) {
  const pool = await connectSQLServer();

  const [patientsRes, visitsRes, consultsRes, revenueRes, outstandingRes] = await Promise.all([
    pool
      .request()
      .input("from", sql.Date, range.from)
      .input("to", sql.Date, range.to)
      .query<{ TotalPatients: number; NewPatients: number }>(`
        SELECT
          SUM(CASE WHEN ArchivedAt IS NULL THEN 1 ELSE 0 END) AS TotalPatients,
          SUM(CASE WHEN CONVERT(DATE, CreatedAt) BETWEEN @from AND @to THEN 1 ELSE 0 END) AS NewPatients
        FROM dbo.Patients;
      `),
    pool
      .request()
      .input("from", sql.Date, range.from)
      .input("to", sql.Date, range.to)
      .query<{ TotalVisits: number; CompletedVisits: number; WaitingVisits: number; CancelledVisits: number }>(`
        SELECT
          COUNT(*) AS TotalVisits,
          SUM(CASE WHEN Status = 'COMPLETED' THEN 1 ELSE 0 END) AS CompletedVisits,
          SUM(CASE WHEN Status = 'WAITING' THEN 1 ELSE 0 END) AS WaitingVisits,
          SUM(CASE WHEN Status = 'CANCELLED' THEN 1 ELSE 0 END) AS CancelledVisits
        FROM dbo.Visits
        WHERE VisitDateKey BETWEEN @from AND @to;
      `),
    pool
      .request()
      .input("from", sql.Date, range.from)
      .input("to", sql.Date, range.to)
      .query<{ CompletedConsultations: number; PendingConsultations: number }>(`
        SELECT
          SUM(CASE WHEN c.FinalizedAt IS NOT NULL THEN 1 ELSE 0 END) AS CompletedConsultations,
          SUM(CASE WHEN c.FinalizedAt IS NULL THEN 1 ELSE 0 END) AS PendingConsultations
        FROM dbo.Consultations c
        INNER JOIN dbo.Visits v ON v.VisitId = c.VisitId
        WHERE v.VisitDateKey BETWEEN @from AND @to;
      `),
    pool
      .request()
      .input("from", sql.Date, range.from)
      .input("to", sql.Date, range.to)
      .query<{ ReceivedRevenuePaise: string | number | null }>(`
        SELECT COALESCE(SUM(ip.AmountPaise), 0) AS ReceivedRevenuePaise
        FROM dbo.InvoicePayments ip
        INNER JOIN dbo.Invoices i ON i.InvoiceId = ip.InvoiceId
        WHERE i.VoidedAt IS NULL
          AND CONVERT(DATE, ip.PaidAt) BETWEEN @from AND @to;
      `),
    pool.request().query<{ OutstandingPaise: string | number | null }>(`
      SELECT COALESCE(SUM(CASE WHEN TotalPaise > PaidPaise THEN TotalPaise - PaidPaise ELSE 0 END), 0) AS OutstandingPaise
      FROM dbo.Invoices
      WHERE VoidedAt IS NULL;
    `),
  ]);

  return {
    range,
    totalPatients: Number(patientsRes.recordset[0]?.TotalPatients ?? 0),
    newPatients: Number(patientsRes.recordset[0]?.NewPatients ?? 0),
    totalVisits: Number(visitsRes.recordset[0]?.TotalVisits ?? 0),
    completedVisits: Number(visitsRes.recordset[0]?.CompletedVisits ?? 0),
    waitingVisits: Number(visitsRes.recordset[0]?.WaitingVisits ?? 0),
    cancelledVisits: Number(visitsRes.recordset[0]?.CancelledVisits ?? 0),
    completedConsultations: Number(consultsRes.recordset[0]?.CompletedConsultations ?? 0),
    pendingConsultations: Number(consultsRes.recordset[0]?.PendingConsultations ?? 0),
    receivedRevenuePaise: Number(revenueRes.recordset[0]?.ReceivedRevenuePaise ?? 0),
    outstandingPaise: Number(outstandingRes.recordset[0]?.OutstandingPaise ?? 0),
  };
}

export async function getPatientReport(range: ResolvedDateRange) {
  const pool = await connectSQLServer();
  const [summaryRes, trendsRes] = await Promise.all([
    pool
      .request()
      .input("from", sql.Date, range.from)
      .input("to", sql.Date, range.to)
      .query<{ TotalRegistered: number; NewInPeriod: number; ReturningInPeriod: number }>(`
        SELECT
          (SELECT COUNT(*) FROM dbo.Patients WHERE ArchivedAt IS NULL) AS TotalRegistered,
          (SELECT COUNT(*) FROM dbo.Patients WHERE CONVERT(DATE, CreatedAt) BETWEEN @from AND @to) AS NewInPeriod,
          (SELECT COUNT(DISTINCT v.PatientId)
           FROM dbo.Visits v
           INNER JOIN dbo.Patients p ON p.PatientId = v.PatientId
           WHERE v.VisitDateKey BETWEEN @from AND @to
             AND CONVERT(DATE, p.CreatedAt) < @from) AS ReturningInPeriod;
      `),
    pool
      .request()
      .input("from", sql.Date, range.from)
      .input("to", sql.Date, range.to)
      .query<{ RegistrationDate: Date | string; Count: number }>(`
        SELECT CONVERT(DATE, CreatedAt) AS RegistrationDate, COUNT(*) AS Count
        FROM dbo.Patients
        WHERE CONVERT(DATE, CreatedAt) BETWEEN @from AND @to
        GROUP BY CONVERT(DATE, CreatedAt)
        ORDER BY RegistrationDate ASC;
      `),
  ]);

  return {
    range,
    summary: {
      totalRegistered: Number(summaryRes.recordset[0]?.TotalRegistered ?? 0),
      newInPeriod: Number(summaryRes.recordset[0]?.NewInPeriod ?? 0),
      returningInPeriod: Number(summaryRes.recordset[0]?.ReturningInPeriod ?? 0),
    },
    rows: trendsRes.recordset.map((r) => ({
      date: String(r.RegistrationDate).slice(0, 10),
      newPatients: Number(r.Count),
    })),
  };
}

export async function getOpdReport(range: ResolvedDateRange, status?: string | null) {
  const pool = await connectSQLServer();
  const req = pool
    .request()
    .input("from", sql.Date, range.from)
    .input("to", sql.Date, range.to);

  let statusFilter = "";
  if (status && ["WAITING", "IN_CONSULTATION", "COMPLETED", "CANCELLED"].includes(status)) {
    req.input("status", sql.NVarChar(30), status);
    statusFilter = "AND v.Status = @status";
  }

  const rowsRes = await req.query<{
    VisitDate: Date | string;
    Total: number;
    Waiting: number;
    InConsultation: number;
    Completed: number;
    Cancelled: number;
  }>(`
    SELECT
      v.VisitDateKey AS VisitDate,
      COUNT(*) AS Total,
      SUM(CASE WHEN v.Status = 'WAITING' THEN 1 ELSE 0 END) AS Waiting,
      SUM(CASE WHEN v.Status = 'IN_CONSULTATION' THEN 1 ELSE 0 END) AS InConsultation,
      SUM(CASE WHEN v.Status = 'COMPLETED' THEN 1 ELSE 0 END) AS Completed,
      SUM(CASE WHEN v.Status = 'CANCELLED' THEN 1 ELSE 0 END) AS Cancelled
    FROM dbo.Visits v
    WHERE v.VisitDateKey BETWEEN @from AND @to
      ${statusFilter}
    GROUP BY v.VisitDateKey
    ORDER BY v.VisitDateKey ASC;
  `);

  return {
    range,
    rows: rowsRes.recordset.map((r) => ({
      date: String(r.VisitDate).slice(0, 10),
      total: Number(r.Total),
      waiting: Number(r.Waiting),
      inConsultation: Number(r.InConsultation),
      completed: Number(r.Completed),
      cancelled: Number(r.Cancelled),
    })),
  };
}

export async function getConsultationReport(range: ResolvedDateRange) {
  const pool = await connectSQLServer();
  const [countsRes, diagnosisRes] = await Promise.all([
    pool
      .request()
      .input("from", sql.Date, range.from)
      .input("to", sql.Date, range.to)
      .query<{ Total: number; Finalized: number; Draft: number }>(`
        SELECT
          COUNT(*) AS Total,
          SUM(CASE WHEN c.FinalizedAt IS NOT NULL THEN 1 ELSE 0 END) AS Finalized,
          SUM(CASE WHEN c.FinalizedAt IS NULL THEN 1 ELSE 0 END) AS Draft
        FROM dbo.Consultations c
        INNER JOIN dbo.Visits v ON v.VisitId = c.VisitId
        WHERE v.VisitDateKey BETWEEN @from AND @to;
      `),
    pool
      .request()
      .input("from", sql.Date, range.from)
      .input("to", sql.Date, range.to)
      .query<{ Diagnosis: string; Count: number }>(`
        SELECT TOP (25)
          COALESCE(NULLIF(LTRIM(RTRIM(c.Diagnosis)), N''), N'Unspecified') AS Diagnosis,
          COUNT(*) AS Count
        FROM dbo.Consultations c
        INNER JOIN dbo.Visits v ON v.VisitId = c.VisitId
        WHERE v.VisitDateKey BETWEEN @from AND @to
        GROUP BY COALESCE(NULLIF(LTRIM(RTRIM(c.Diagnosis)), N''), N'Unspecified')
        ORDER BY Count DESC;
      `),
  ]);

  return {
    range,
    summary: {
      total: Number(countsRes.recordset[0]?.Total ?? 0),
      finalized: Number(countsRes.recordset[0]?.Finalized ?? 0),
      draft: Number(countsRes.recordset[0]?.Draft ?? 0),
    },
    rows: diagnosisRes.recordset.map((r) => ({
      diagnosis: r.Diagnosis,
      count: Number(r.Count),
    })),
  };
}

export async function getInventoryReport(expiryAlertDays = 30) {
  const pool = await connectSQLServer();
  const safeDays = Math.max(1, Math.min(365, Math.floor(expiryAlertDays)));

  const stockRes = await pool
    .request()
    .input("alertDays", sql.Int, safeDays)
    .query<{
      MedicineId: string;
      MedicineName: string;
      TotalStock: number;
      MinLevel: number;
      ExpiredBatches: number;
      NearExpiryBatches: number;
    }>(`
      SELECT
        CONVERT(NVARCHAR(32), m.MedicineId) AS MedicineId,
        m.Name AS MedicineName,
        COALESCE(SUM(CASE WHEN b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME()) THEN b.QuantityAvailable ELSE 0 END), 0) AS TotalStock,
        COALESCE(mis.MinimumStockLevel, 10) AS MinLevel,
        SUM(CASE WHEN b.ExpiryDate < CONVERT(DATE, SYSUTCDATETIME()) AND b.QuantityAvailable > 0 THEN 1 ELSE 0 END) AS ExpiredBatches,
        SUM(CASE WHEN b.ExpiryDate >= CONVERT(DATE, SYSUTCDATETIME())
                  AND b.ExpiryDate <= DATEADD(DAY, @alertDays, CONVERT(DATE, SYSUTCDATETIME()))
                  AND b.QuantityAvailable > 0 THEN 1 ELSE 0 END) AS NearExpiryBatches
      FROM dbo.Medicines m
      LEFT JOIN dbo.MedicineBatches b ON b.MedicineId = m.MedicineId
      LEFT JOIN dbo.MedicineInventorySettings mis ON mis.MedicineId = m.MedicineId
      GROUP BY m.MedicineId, m.Name, mis.MinimumStockLevel
      ORDER BY m.Name ASC;
    `);

  const rows = stockRes.recordset.map((r) => ({
    medicineId: String(r.MedicineId),
    medicineName: r.MedicineName,
    totalStock: Number(r.TotalStock ?? 0),
    minLevel: Number(r.MinLevel ?? 10),
    lowStock: Number(r.TotalStock ?? 0) <= Number(r.MinLevel ?? 10),
    expiredBatches: Number(r.ExpiredBatches ?? 0),
    nearExpiryBatches: Number(r.NearExpiryBatches ?? 0),
  }));

  return {
    summary: {
      totalMedicines: rows.length,
      lowStockCount: rows.filter((r) => r.lowStock).length,
      expiredBatchCount: rows.reduce((s, r) => s + r.expiredBatches, 0),
      nearExpiryBatchCount: rows.reduce((s, r) => s + r.nearExpiryBatches, 0),
    },
    rows,
  };
}

export async function getFinancialReportSummary(
  range: ResolvedDateRange,
  paymentMethod?: string | null,
) {
  const pool = await connectSQLServer();
  const methodFilter =
    paymentMethod && ["CASH", "UPI", "CARD", "BANK_TRANSFER", "OTHER"].includes(paymentMethod)
      ? paymentMethod
      : null;

  const payReq = pool
    .request()
    .input("from", sql.Date, range.from)
    .input("to", sql.Date, range.to);
  if (methodFilter) payReq.input("method", sql.NVarChar(30), methodFilter);

  const [byMethodRes, dailyRes, outstandingRes] = await Promise.all([
    payReq.query<{ Method: string; TotalPaise: string | number; TxCount: number }>(`
      SELECT
        ip.Method,
        COALESCE(SUM(ip.AmountPaise), 0) AS TotalPaise,
        COUNT(*) AS TxCount
      FROM dbo.InvoicePayments ip
      INNER JOIN dbo.Invoices i ON i.InvoiceId = ip.InvoiceId
      WHERE i.VoidedAt IS NULL
        AND CONVERT(DATE, ip.PaidAt) BETWEEN @from AND @to
        ${methodFilter ? "AND ip.Method = @method" : ""}
      GROUP BY ip.Method
      ORDER BY TotalPaise DESC;
    `),
    pool
      .request()
      .input("from", sql.Date, range.from)
      .input("to", sql.Date, range.to)
      .query<{ PayDate: Date | string; CollectedPaise: string | number }>(`
        SELECT
          CONVERT(DATE, ip.PaidAt) AS PayDate,
          COALESCE(SUM(ip.AmountPaise), 0) AS CollectedPaise
        FROM dbo.InvoicePayments ip
        INNER JOIN dbo.Invoices i ON i.InvoiceId = ip.InvoiceId
        WHERE i.VoidedAt IS NULL
          AND CONVERT(DATE, ip.PaidAt) BETWEEN @from AND @to
        GROUP BY CONVERT(DATE, ip.PaidAt)
        ORDER BY PayDate ASC;
      `),
    pool.request().query<{ OutstandingPaise: string | number; VoidedCount: number }>(`
      SELECT
        COALESCE(SUM(CASE WHEN VoidedAt IS NULL AND TotalPaise > PaidPaise THEN TotalPaise - PaidPaise ELSE 0 END), 0) AS OutstandingPaise,
        SUM(CASE WHEN VoidedAt IS NOT NULL THEN 1 ELSE 0 END) AS VoidedCount
      FROM dbo.Invoices;
    `),
  ]);

  const totalCollectedPaise = byMethodRes.recordset.reduce(
    (s, r) => s + Number(r.TotalPaise ?? 0),
    0,
  );

  return {
    range,
    summary: {
      totalCollectedPaise,
      outstandingPaise: Number(outstandingRes.recordset[0]?.OutstandingPaise ?? 0),
      voidedInvoices: Number(outstandingRes.recordset[0]?.VoidedCount ?? 0),
    },
    byMethod: byMethodRes.recordset.map((r) => ({
      method: r.Method,
      totalPaise: Number(r.TotalPaise ?? 0),
      transactions: Number(r.TxCount ?? 0),
    })),
    rows: dailyRes.recordset.map((r) => ({
      date: String(r.PayDate).slice(0, 10),
      collectedPaise: Number(r.CollectedPaise ?? 0),
    })),
  };
}
