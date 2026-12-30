export type PatientGender = "FEMALE" | "MALE" | "OTHER" | "UNKNOWN";

export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";

export type PatientStatusFilter = "active" | "archived" | "all";

export type PatientSortBy = "createdAt" | "name" | "patientNumber" | "updatedAt";

export type SortDirection = "asc" | "desc";

export interface PatientRecord {
  id: string;
  patientNumber: string;
  firstName: string;
  lastName: string | null;
  fullName: string;
  dateOfBirth: string | null;
  ageYears: number | null;
  gender: PatientGender;
  phone: string | null;
  email: string | null;
  address: string | null;
  bloodGroup: BloodGroup | null;
  emergencyContact: string | null;
  allergies: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientListResponse {
  items: PatientRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PatientStatsResponse {
  totalActive: number;
  totalArchived: number;
  registeredToday: number;
  registeredThisMonth: number;
  returningPatientsToday: number;
}

export interface DuplicateCandidate {
  id: string;
  patientNumber: string;
  fullName: string;
  phone: string | null;
  gender: PatientGender;
  dateOfBirth: string | null;
  ageYears: number | null;
  archivedAt: string | null;
  matchReasons: string[];
}

export interface PatientVisitSummary {
  id: string;
  visitDateKey: string;
  tokenNumber: number;
  visitAt: string;
  status: string;
  reason: string | null;
}

export interface PatientConsultationSummary {
  id: string;
  visitId: string;
  chiefComplaint: string | null;
  diagnosis: string | null;
  createdAt: string;
}

export type PatientTimelineEventType =
  | "PATIENT_CREATE"
  | "PATIENT_UPDATE"
  | "PATIENT_ARCHIVE"
  | "PATIENT_RESTORE"
  | "VISIT_CREATED"
  | "CONSULTATION_RECORDED";

export interface PatientTimelineEvent {
  id: string;
  type: PatientTimelineEventType;
  label: string;
  detail: string | null;
  occurredAt: string;
}

export interface PatientDetailResponse {
  patient: PatientRecord;
  visits: PatientVisitSummary[];
  consultations: PatientConsultationSummary[];
  timeline: PatientTimelineEvent[];
  historyAvailability: {
    visits: boolean;
    consultations: boolean;
    prescriptions: boolean;
    invoices: boolean;
    auditLogs: boolean;
  };
}
