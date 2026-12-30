import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import {
  calculateAgeYears,
  duplicateCheckSchema,
  escapeCsvCell,
  formatPatientNumber,
  isValidBigIntId,
  isValidPastOrTodayDate,
  normalizePhone,
  patientCreateSchema,
  patientListQuerySchema,
} from "./schemas";

const {
  mockRequireUser,
  mockConnectSQLServer,
  mockQuery,
  mockTransactionBegin,
  mockTransactionCommit,
  mockTransactionRollback,
} = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockConnectSQLServer: vi.fn(),
  mockQuery: vi.fn(),
  mockTransactionBegin: vi.fn(),
  mockTransactionCommit: vi.fn(),
  mockTransactionRollback: vi.fn(),
}));

vi.mock("@/lib/require-user", () => ({
  requireUser: mockRequireUser,
  requirePermission: mockRequireUser,
}));

vi.mock("@/lib/sqlserver", () => ({
  connectSQLServer: mockConnectSQLServer,
}));

vi.mock("mssql/msnodesqlv8", () => {
  class MockRequest {
    input() {
      return this;
    }
    query(text: string) {
      return mockQuery(text);
    }
  }

  class MockTransaction {
    begin() {
      return mockTransactionBegin();
    }
    commit() {
      return mockTransactionCommit();
    }
    rollback() {
      return mockTransactionRollback();
    }
  }

  return {
    default: {
      Request: MockRequest,
      Transaction: MockTransaction,
      ISOLATION_LEVEL: { READ_COMMITTED: 2, SERIALIZABLE: 4 },
      NVarChar: () => ({}),
      BigInt: "BigInt",
      Int: "Int",
      Date: "Date",
      DateTime2: "DateTime2",
      Bit: "Bit",
      MAX: -1,
    },
  };
});

import {
  archivePatient,
  createPatient,
  exportPatientsCsv,
  findPossibleDuplicates,
  getPatientById,
  getPatientStats,
  listPatients,
  mapPatientSqlError,
  restorePatient,
  updatePatient,
} from "./service";
import { GET as GET_PATIENTS, POST as POST_PATIENTS } from "@/app/api/patients/route";
import { GET as GET_STATS } from "@/app/api/patients/stats/route";
import { GET as GET_EXPORT } from "@/app/api/patients/export/route";

describe("patient schemas and helpers", () => {
  it("normalizes whitespace and mobile numbers while keeping optional fields optional", () => {
    const parsed = patientCreateSchema.parse({
      firstName: "  Rajesh   Kumar  ",
      lastName: "   ",
      phone: "+91 98765-43210",
      gender: "MALE",
      email: "  RAJESH@EXAMPLE.COM ",
    });

    expect(parsed.firstName).toBe("Rajesh Kumar");
    expect(parsed.lastName).toBeNull();
    expect(parsed.phone).toBe("+919876543210");
    expect(parsed.email).toBe("rajesh@example.com");
    expect(parsed.bloodGroup).toBeNull();
    expect(parsed.allergies).toBeNull();
    expect(parsed.notes).toBeNull();
  });

  it("rejects missing required first name, invalid email, and invalid phone", () => {
    expect(() => patientCreateSchema.parse({ firstName: "   " })).toThrow();
    expect(() => patientCreateSchema.parse({ firstName: "Amit", email: "not-an-email" })).toThrow();
    expect(normalizePhone("  +91 (98765) 43210 ")).toBe("+919876543210");
    expect(() => patientCreateSchema.parse({ firstName: "Amit", phone: "123" })).toThrow();
    expect(() => patientCreateSchema.parse({ firstName: "Amit", phone: "abc-defg" })).toThrow();
  });

  it("rejects impossible calendar dates and future dates of birth", () => {
    const fixedToday = new Date(Date.UTC(2026, 5, 15));
    expect(isValidPastOrTodayDate("2025-02-30", fixedToday)).toBe(false);
    expect(isValidPastOrTodayDate("2026-06-16", fixedToday)).toBe(false);
    expect(isValidPastOrTodayDate("2026-06-15", fixedToday)).toBe(true);
    expect(isValidPastOrTodayDate("1990-02-28", fixedToday)).toBe(true);
    expect(() => patientCreateSchema.parse({ firstName: "Asha", dateOfBirth: "2999-01-01" })).toThrow();
  });

  it("rejects invalid blood group values and accepts standard blood groups", () => {
    expect(patientCreateSchema.parse({ firstName: "Asha", bloodGroup: "AB+" }).bloodGroup).toBe("AB+");
    expect(patientCreateSchema.parse({ firstName: "Asha", bloodGroup: "" }).bloodGroup).toBeNull();
    expect(() => patientCreateSchema.parse({ firstName: "Asha", bloodGroup: "Z+" })).toThrow();
  });

  it("calculates age accurately from date of birth", () => {
    const fixedToday = new Date(2026, 5, 15);
    expect(calculateAgeYears("1996-06-15", fixedToday)).toBe(30);
    expect(calculateAgeYears("1996-06-16", fixedToday)).toBe(29);
    expect(calculateAgeYears(null, fixedToday)).toBeNull();
  });

  it("formats permanent patient numbers from sequence values", () => {
    expect(formatPatientNumber(1)).toBe("PAT-000001");
    expect(formatPatientNumber("42")).toBe("PAT-000042");
    expect(formatPatientNumber(1234567)).toBe("PAT-1234567");
    expect(() => formatPatientNumber("invalid")).toThrow(RangeError);
  });

  it("validates list search, filters, sorting, pagination, and bigint IDs", () => {
    const query = patientListQuerySchema.parse({
      search: "  PAT-00001  ",
      gender: "FEMALE",
      bloodGroup: "O+",
      registeredFrom: "2026-01-01",
      registeredTo: "2026-12-31",
      sortBy: "name",
      sortDir: "asc",
      page: "2",
      pageSize: "10",
    });
    expect(query).toEqual({
      search: "PAT-00001",
      status: "active",
      gender: "FEMALE",
      bloodGroup: "O+",
      registeredFrom: "2026-01-01",
      registeredTo: "2026-12-31",
      sortBy: "name",
      sortDir: "asc",
      page: 2,
      pageSize: 10,
    });
    expect(() => patientListQuerySchema.parse({ sortBy: "PatientId; DROP TABLE Patients" })).toThrow();
    expect(isValidBigIntId("1")).toBe(true);
    expect(isValidBigIntId("0")).toBe(false);
    expect(isValidBigIntId("abc")).toBe(false);
    expect(duplicateCheckSchema.parse({ firstName: "Meera", phone: "9876543210" }).phone).toBe("9876543210");
  });

  it("neutralizes spreadsheet formula injection in CSV export cells", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+919876543210")).toBe("'+919876543210");
    expect(escapeCsvCell("-100")).toBe("'-100");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell('Sharma, "Rajesh"')).toBe('"Sharma, ""Rajesh"""');
    expect(escapeCsvCell(null)).toBe("");
  });
});

describe("patient SQL Server service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQuery.mockReset();
    mockConnectSQLServer.mockResolvedValue({
      request: () => ({
        input() {
          return this;
        },
        query: (text: string) => mockQuery(text),
      }),
    });
    mockTransactionBegin.mockResolvedValue(undefined);
    mockTransactionCommit.mockResolvedValue(undefined);
    mockTransactionRollback.mockResolvedValue(undefined);
  });

  it("creates unique patient numbers under concurrent registrations and logs audit events", async () => {
    let seq = 0;
    let insertSeq = 0;
    mockQuery.mockImplementation(async (text: string) => {
      if (text.includes("NEXT VALUE FOR dbo.PatientNumberSeq")) {
        seq += 1;
        return { recordset: [{ SeqVal: String(seq) }] };
      }
      if (text.includes("INSERT INTO dbo.Patients")) {
        insertSeq += 1;
        const current = insertSeq;
        return {
          recordset: [
            {
              PatientId: String(current),
              PatientNumber: formatPatientNumber(current),
              FirstName: `Patient${current}`,
              LastName: null,
              DateOfBirth: null,
              Gender: "UNKNOWN",
              Phone: null,
              Email: null,
              Address: null,
              BloodGroup: null,
              EmergencyContact: null,
              Allergies: null,
              Notes: null,
              ArchivedAt: null,
              CreatedAt: "2026-12-29T10:00:00.000Z",
              UpdatedAt: "2026-12-29T10:00:00.000Z",
            },
          ],
        };
      }
      return { recordset: [] };
    });

    const [p1, p2] = await Promise.all([
      createPatient({ firstName: "Patient1" }, "1"),
      createPatient({ firstName: "Patient2" }, "1"),
    ]);

    expect(p1.patientNumber).not.toBe(p2.patientNumber);
    expect([p1.patientNumber, p2.patientNumber]).toEqual(["PAT-000001", "PAT-000002"]);
    expect(mockTransactionCommit).toHaveBeenCalledTimes(2);
    const auditCalls = mockQuery.mock.calls.filter(([text]) => String(text).includes("INSERT INTO dbo.AuditLogs"));
    expect(auditCalls).toHaveLength(2);
  });

  it("detects possible duplicate patients by phone, name, and DOB with match reasons", async () => {
    mockQuery.mockResolvedValueOnce({
      recordset: [
        {
          PatientId: "12",
          PatientNumber: "PAT-000012",
          FirstName: "Suresh",
          LastName: "Patil",
          Phone: "9876543210",
          Gender: "MALE",
          DateOfBirth: "1985-04-10",
          ArchivedAt: null,
        },
      ],
    });

    const candidates = await findPossibleDuplicates({
      firstName: "Suresh",
      lastName: "Patil",
      phone: "98765 43210",
      dateOfBirth: "1985-04-10",
    });
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.matchReasons).toContain("Same mobile number");
    expect(candidates[0]?.matchReasons).toContain("Same name");
    expect(candidates[0]?.matchReasons).toContain("Same name & DOB");
  });

  it("lists patients with filters, allow-listed sorting, and archived exclusion", async () => {
    mockQuery
      .mockResolvedValueOnce({
        recordset: [
          {
            PatientId: "7",
            PatientNumber: "PAT-000007",
            FirstName: "Anita",
            LastName: "Desai",
            DateOfBirth: null,
            Gender: "FEMALE",
            Phone: "9123456789",
            Email: null,
            Address: null,
            BloodGroup: "O+",
            EmergencyContact: null,
            Allergies: null,
            Notes: null,
            ArchivedAt: null,
            CreatedAt: "2026-12-29T09:00:00.000Z",
            UpdatedAt: "2026-12-29T09:00:00.000Z",
          },
        ],
      })
      .mockResolvedValueOnce({ recordset: [{ Total: "25" }] });

    const res = await listPatients({
      search: "Anita",
      gender: "FEMALE",
      bloodGroup: "O+",
      sortBy: "name",
      sortDir: "asc",
      page: 1,
      pageSize: 20,
    });
    expect(res.total).toBe(25);
    expect(res.totalPages).toBe(2);
    expect(res.items[0]?.fullName).toBe("Anita Desai");
    const sqlText = String(mockQuery.mock.calls[0]?.[0]);
    expect(sqlText).toContain("p.ArchivedAt IS NULL");
    expect(sqlText).toContain("p.Gender = @gender");
    expect(sqlText).toContain("p.BloodGroup = @bloodGroup");
    expect(sqlText).toContain("ORDER BY p.FirstName ASC");
  });

  it("returns dashboard statistics including returning patients today", async () => {
    mockQuery
      .mockResolvedValueOnce({
        recordset: [
          {
            TotalActive: "42",
            TotalArchived: "5",
            RegisteredToday: "3",
            RegisteredThisMonth: "14",
            HasVisits: 1,
          },
        ],
      })
      .mockResolvedValueOnce({
        recordset: [{ ReturningToday: "2" }],
      });

    const stats = await getPatientStats();
    expect(stats).toEqual({
      totalActive: 42,
      totalArchived: 5,
      registeredToday: 3,
      registeredThisMonth: 14,
      returningPatientsToday: 2,
    });
  });

  it("exports formula-safe CSV excluding archived patients by default", async () => {
    mockQuery.mockResolvedValueOnce({
      recordset: [
        {
          PatientId: "1",
          PatientNumber: "PAT-000001",
          FirstName: "=EVIL",
          LastName: "Name",
          DateOfBirth: null,
          Gender: "MALE",
          Phone: "+919876543210",
          Email: null,
          Address: null,
          BloodGroup: "A+",
          EmergencyContact: null,
          Allergies: "SECRET ALLERGY",
          Notes: "SECRET NOTE",
          ArchivedAt: null,
          CreatedAt: "2026-12-29T09:00:00.000Z",
          UpdatedAt: "2026-12-29T09:00:00.000Z",
        },
      ],
    });

    const { csv, filename } = await exportPatientsCsv({});
    expect(filename).toMatch(/^patients-active-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(String(mockQuery.mock.calls[0]?.[0])).toContain("p.ArchivedAt IS NULL");
    expect(csv).toContain("'=EVIL Name");
    expect(csv).toContain("'+919876543210");
    expect(csv).not.toContain("SECRET ALLERGY");
    expect(csv).not.toContain("SECRET NOTE");
  });

  it("retrieves patient profile with visit history, audit timeline, and 404 when missing", async () => {
    mockQuery
      .mockResolvedValueOnce({
        recordset: [
          {
            PatientId: "9",
            PatientNumber: "PAT-000009",
            FirstName: "Priya",
            LastName: "Kulkarni",
            DateOfBirth: "1992-03-11",
            Gender: "FEMALE",
            Phone: "9876500000",
            Email: null,
            Address: null,
            BloodGroup: "B+",
            EmergencyContact: "9876500001",
            Allergies: "Penicillin",
            Notes: "Mild asthma",
            ArchivedAt: null,
            CreatedAt: "2026-12-29T09:00:00.000Z",
            UpdatedAt: "2026-12-29T09:00:00.000Z",
          },
        ],
      })
      .mockResolvedValueOnce({
        recordset: [{ HasVisits: 1, HasConsultations: 1, HasPrescriptions: 0, HasInvoices: 0, HasAuditLogs: 1 }],
      })
      .mockResolvedValueOnce({
        recordset: [
          {
            VisitId: "101",
            VisitDateKey: "2026-12-29",
            TokenNumber: 3,
            VisitAt: "2026-12-29T09:30:00.000Z",
            Status: "COMPLETED",
            Reason: "Fever",
          },
        ],
      })
      .mockResolvedValueOnce({ recordset: [] })
      .mockResolvedValueOnce({
        recordset: [
          {
            AuditLogId: "55",
            Action: "PATIENT_CREATE",
            Reference: "PAT-000009",
            CreatedAt: "2026-12-29T09:00:00.000Z",
          },
        ],
      });

    const detail = await getPatientById("9");
    expect(detail.patient.patientNumber).toBe("PAT-000009");
    expect(detail.patient.allergies).toBe("Penicillin");
    expect(detail.visits).toHaveLength(1);
    expect(detail.timeline).toHaveLength(2);
    expect(detail.historyAvailability.prescriptions).toBe(false);

    mockQuery.mockResolvedValueOnce({ recordset: [] });
    await expect(getPatientById("999")).rejects.toMatchObject({ status: 404, code: "PATIENT_NOT_FOUND" });
  });

  it("updates, archives, and restores with audit logs and rejects concurrent edits or repeated status transitions", async () => {
    const baseRow = {
      PatientId: "5",
      PatientNumber: "PAT-000005",
      FirstName: "Kiran",
      LastName: "Joshi",
      DateOfBirth: null,
      Gender: "MALE",
      Phone: "9000011111",
      Email: null,
      Address: null,
      BloodGroup: null,
      EmergencyContact: null,
      Allergies: null,
      Notes: null,
      ArchivedAt: null,
      CreatedAt: "2026-12-29T08:00:00.000Z",
      UpdatedAt: "2026-12-29T08:00:00.000Z",
    };

    mockQuery
      .mockResolvedValueOnce({ recordset: [baseRow] })
      .mockResolvedValueOnce({ recordset: [] })
      .mockResolvedValueOnce({ recordset: [{ ...baseRow, ArchivedAt: "2026-12-29T11:00:00.000Z" }] })
      .mockResolvedValueOnce({ recordset: [] })
      .mockResolvedValueOnce({ recordset: [baseRow] })
      .mockResolvedValueOnce({ recordset: [] });

    const updated = await updatePatient("5", { firstName: "Kiran", lastName: "Joshi" }, "1");
    expect(updated.patientNumber).toBe("PAT-000005");
    const archived = await archivePatient("5", "1");
    expect(archived.archivedAt).not.toBeNull();
    const restored = await restorePatient("5", "1");
    expect(restored.archivedAt).toBeNull();

    const auditQueries = mockQuery.mock.calls.filter(([text]) =>
      String(text).includes("INSERT INTO dbo.AuditLogs"),
    );
    expect(auditQueries).toHaveLength(3);

    // Concurrent edit conflict
    mockQuery.mockResolvedValueOnce({ recordset: [] }).mockResolvedValueOnce({ recordset: [{ Found: 1 }] });
    await expect(
      updatePatient("5", { firstName: "Kiran", expectedUpdatedAt: "2026-12-29T07:00:00.000Z" }, "1"),
    ).rejects.toMatchObject({ status: 409, code: "CONCURRENT_MODIFICATION" });

    // Repeated archive prevention
    mockQuery.mockResolvedValueOnce({ recordset: [] }).mockResolvedValueOnce({ recordset: [{ Found: 1 }] });
    await expect(archivePatient("5", "1")).rejects.toMatchObject({ status: 409, code: "ALREADY_ARCHIVED" });

    // Repeated restore prevention
    mockQuery.mockResolvedValueOnce({ recordset: [] }).mockResolvedValueOnce({ recordset: [{ Found: 1 }] });
    await expect(restorePatient("5", "1")).rejects.toMatchObject({ status: 409, code: "ALREADY_ACTIVE" });
  });

  it("maps SQL Server errors safely without exposing database details", () => {
    expect(() => mapPatientSqlError({ number: 2627, message: "SECRET SQL DETAIL" })).toThrow(AppError);
    expect(() => mapPatientSqlError({ number: 207, message: "Invalid column BloodGroup" })).toThrow(
      "Patient database schema is incomplete. Please apply migration 002.",
    );
  });

  it("rejects unauthorized API requests with 401 across list, create, stats, and export routes", async () => {
    mockRequireUser.mockRejectedValue(new AppError("Authentication required.", "UNAUTHENTICATED", 401));

    expect((await GET_PATIENTS(new Request("http://localhost:3000/api/patients"))).status).toBe(401);
    expect(
      (
        await POST_PATIENTS(
          new Request("http://localhost:3000/api/patients", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ firstName: "Test" }),
          }),
        )
      ).status,
    ).toBe(401);
    expect((await GET_STATS()).status).toBe(401);
    expect((await GET_EXPORT(new Request("http://localhost:3000/api/patients/export"))).status).toBe(401);
  });
});
