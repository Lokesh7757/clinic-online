import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import {
  createVisitSchema,
  getClinicTodayDateKey,
  isAllowedVisitTransition,
} from "./sql-service";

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
    },
  };
});

import { createOpdVisit, getClinicDashboardSummary, updateOpdVisitStatus } from "./sql-service";
import { GET as GET_VISITS, POST as POST_VISITS } from "@/app/api/opd/visits/route";
import { GET as GET_DASHBOARD } from "@/app/api/dashboard/summary/route";

describe("OPD SQL Server service", () => {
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

  it("validates createVisit input and clinic local date format", () => {
    expect(getClinicTodayDateKey(new Date("2026-12-29T19:00:00.000Z"))).toBe("2026-12-30");
    expect(() => createVisitSchema.parse({ patientId: "abc" })).toThrow();
    expect(isAllowedVisitTransition("WAITING", "IN_CONSULTATION")).toBe(true);
    expect(isAllowedVisitTransition("COMPLETED", "WAITING")).toBe(false);
    expect(isAllowedVisitTransition("CANCELLED", "IN_CONSULTATION")).toBe(false);
  });

  it("allocates sequential daily tokens inside a SERIALIZABLE transaction", async () => {
    mockQuery
      .mockResolvedValueOnce({
        recordset: [
          {
            PatientId: "1",
            PatientNumber: "PAT-000001",
            FirstName: "Ramesh",
            LastName: "Pawar",
            Phone: "9876543210",
            Gender: "MALE",
            Allergies: "Penicillin",
            ArchivedAt: null,
          },
        ],
      })
      .mockResolvedValueOnce({ recordset: [] })
      .mockResolvedValueOnce({ recordset: [{ NextToken: 1 }] })
      .mockResolvedValueOnce({
        recordset: [
          {
            VisitId: "10",
            VisitAt: "2026-12-29T10:00:00.000Z",
            CreatedAt: "2026-12-29T10:00:00.000Z",
            UpdatedAt: "2026-12-29T10:00:00.000Z",
          },
        ],
      })
      .mockResolvedValueOnce({ recordset: [] });

    const visit = await createOpdVisit({ patientId: "1", reason: "Fever" }, "1");
    expect(visit.tokenNumber).toBe(1);
    expect(visit.patientNumber).toBe("PAT-000001");
    expect(visit.status).toBe("WAITING");
    expect(mockTransactionCommit).toHaveBeenCalledTimes(1);
  });

  it("rejects creating a visit for an archived patient", async () => {
    mockQuery.mockResolvedValueOnce({
      recordset: [
        {
          PatientId: "2",
          PatientNumber: "PAT-000002",
          FirstName: "Archived",
          LastName: "Patient",
          Phone: null,
          Gender: "OTHER",
          Allergies: null,
          ArchivedAt: "2026-12-20T10:00:00.000Z",
        },
      ],
    });

    await expect(createOpdVisit({ patientId: "2" }, "1")).rejects.toMatchObject({
      status: 409,
      code: "PATIENT_ARCHIVED",
    });
    expect(mockTransactionRollback).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid status transitions", async () => {
    mockQuery.mockResolvedValueOnce({
      recordset: [{ Status: "COMPLETED", TokenNumber: 4 }],
    });

    await expect(updateOpdVisitStatus("10", { status: "WAITING" }, "1")).rejects.toMatchObject({
      status: 409,
      code: "INVALID_STATUS_TRANSITION",
    });
  });

  it("returns live Clinic Desk dashboard summary", async () => {
    mockQuery
      .mockResolvedValueOnce({ recordset: [{ TotalActive: "20", NewToday: "2" }] })
      .mockResolvedValueOnce({
        recordset: [{ TotalToday: "5", Waiting: "2", InConsultation: "1", Completed: "2" }],
      })
      .mockResolvedValueOnce({ recordset: [] });

    const summary = await getClinicDashboardSummary();
    expect(summary.totalActivePatients).toBe(20);
    expect(summary.todaysVisits).toBe(5);
    expect(summary.waitingCount).toBe(2);
  });

  it("rejects unauthenticated OPD and dashboard requests with 401", async () => {
    mockRequireUser.mockRejectedValue(new AppError("Authentication required.", "UNAUTHENTICATED", 401));
    expect((await GET_VISITS(new Request("http://localhost:3000/api/opd/visits"))).status).toBe(401);
    expect(
      (
        await POST_VISITS(
          new Request("http://localhost:3000/api/opd/visits", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ patientId: "1" }),
          }),
        )
      ).status,
    ).toBe(401);
    expect((await GET_DASHBOARD()).status).toBe(401);
  });
});
