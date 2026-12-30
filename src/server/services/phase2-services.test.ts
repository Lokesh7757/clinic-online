import { describe, expect, it, vi } from "vitest";
import {
  adjustStockService,
  createMedicineService,
  dispensePrescriptionService,
  recordPaymentService,
} from "@/server/services/phase2-services";
import type { AuthenticatedActor, PatientRecord } from "@/types/phase1";
import type {
  BillingRepository,
  InventoryRepository,
  MasterRepository,
  PrescriptionRepository,
} from "@/server/repositories/phase2-interfaces";
import type { AuditLogRepository, PatientRepository } from "@/server/repositories/interfaces";

const doctorA: AuthenticatedActor = {
  id: "11111111-1111-4111-8111-111111111111",
  clinicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "DOCTOR",
  status: "ACTIVE",
  email: "a@clinic.in",
  fullName: "Dr. A",
};

const doctorB: AuthenticatedActor = {
  id: "22222222-2222-4222-8222-222222222222",
  clinicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "DOCTOR",
  status: "ACTIVE",
  email: "b@clinic.in",
  fullName: "Dr. B",
};

const clinicAdmin: AuthenticatedActor = {
  id: "33333333-3333-4333-8333-333333333333",
  clinicId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  role: "CLINIC_ADMIN",
  status: "ACTIVE",
  email: "admin@clinic.in",
  fullName: "Admin",
};

const patientA: PatientRecord = {
  id: "44444444-4444-4444-8444-444444444444",
  clinicId: doctorA.clinicId,
  patientNumber: "CLN-000001",
  ownerDoctorId: doctorA.id,
  fullName: "Patient A",
  gender: "MALE",
  dateOfBirth: null,
  age: 35,
  phone: "9876543210",
  alternatePhone: null,
  address: null,
  city: null,
  state: null,
  pincode: null,
  bloodGroup: "O+",
  emergencyContact: null,
  generalMedicalHistory: null,
  additionalRemarks: null,
  isActive: true,
  createdBy: doctorA.id,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const auditRepo: AuditLogRepository = {
  write: vi.fn().mockResolvedValue(undefined),
  listByClinic: vi.fn().mockResolvedValue([]),
};

describe("Phase 2 service business rules & authorization", () => {
  it("blocks creating a new medicine under an inactive company", async () => {
    const masterRepo = {
      findCompanyById: vi.fn().mockResolvedValue({ id: "55555555-5555-4555-8555-555555555555", isActive: false }),
      createMedicine: vi.fn(),
    } as unknown as MasterRepository;

    await expect(
      createMedicineService({ masterRepo, auditRepo }, clinicAdmin, {
        companyId: "55555555-5555-4555-8555-555555555555",
        medicineName: "Paracetamol",
        dosageForm: "TABLET",
        lowStockThreshold: 10,
      }),
    ).rejects.toThrow(/Inactive companies/i);
  });

  it("denies stock adjustment by non-admin doctors", async () => {
    const inventoryRepo = { adjustStock: vi.fn() } as unknown as InventoryRepository;
    await expect(
      adjustStockService({ inventoryRepo, auditRepo }, doctorA, {
        batchId: "66666666-6666-4666-8666-666666666666",
        movementType: "ADJUSTMENT_OUT",
        quantity: 5,
        reason: "Damaged strip",
      }),
    ).rejects.toThrow(/administrator permission/i);
  });

  it("does not pass batch items for EXTERNAL prescription fulfillment", async () => {
    const rxId = "77777777-7777-4777-8777-777777777777";
    const prescriptionRepo = {
      findById: vi.fn().mockResolvedValue({
        id: rxId,
        clinicId: doctorA.clinicId,
        patientId: patientA.id,
        visitId: "88888888-8888-4888-8888-888888888888",
      }),
    } as unknown as PrescriptionRepository;
    const patientRepo = {
      findById: vi.fn().mockResolvedValue(patientA),
    } as unknown as PatientRepository;
    const dispenseInTransaction = vi.fn().mockResolvedValue({
      id: "disp-1",
      items: [],
    });
    const inventoryRepo = { dispenseInTransaction } as unknown as InventoryRepository;

    await dispensePrescriptionService(
      { prescriptionRepo, patientRepo, inventoryRepo, auditRepo, adminAccessPolicy: "full", clinicTimeZone: "Asia/Kolkata" },
      doctorA,
      {
        prescriptionId: rxId,
        fulfillmentType: "EXTERNAL",
        items: [],
      },
    );

    expect(dispenseInTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ fulfillmentType: "EXTERNAL", items: [] }),
    );
  });

  it("denies Doctor B from recording payment on Doctor A's patient invoice", async () => {
    const billingRepo = {
      findInvoiceById: vi.fn().mockResolvedValue({
        id: "99999999-9999-4999-8999-999999999999",
        invoiceNumber: "INV-000001",
        patientId: patientA.id,
      }),
      recordPayment: vi.fn(),
    } as unknown as BillingRepository;
    const patientRepo = {
      findById: vi.fn().mockResolvedValue(patientA),
    } as unknown as PatientRepository;

    await expect(
      recordPaymentService(
        { billingRepo, patientRepo, auditRepo, adminAccessPolicy: "full" },
        doctorB,
        {
          invoiceId: "99999999-9999-4999-8999-999999999999",
          amount: 100,
          paymentMethod: "CASH",
        },
      ),
    ).rejects.toThrow(/do not have permission/i);
  });
});
