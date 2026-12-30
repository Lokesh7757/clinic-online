export type UserRole = "CLINIC_ADMIN" | "DOCTOR" | "RECEPTIONIST";
export type ClinicStatus = "PENDING" | "APPROVED" | "ACTIVE" | "SUSPENDED" | "REJECTED";
export type UserStatus = "PENDING" | "ACTIVE" | "DISABLED" | "LOCKED";
export type LicenseStatus = "PENDING" | "ACTIVE" | "EXPIRED" | "SUSPENDED" | "REVOKED";
export type Gender = "MALE" | "FEMALE" | "OTHER" | "UNKNOWN";
export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-" | "UNKNOWN";
export type AttachmentType = "PRESCRIPTION_IMAGE" | "LAB_REPORT" | "OTHER";
export type ClinicAdminPatientAccess = "full" | "read_demographics" | "none";

export interface AuthenticatedActor {
  id: string;
  clinicId: string;
  role: UserRole;
  status: UserStatus;
  email: string;
  fullName: string;
}

export interface ClinicRecord {
  id: string;
  clinicName: string;
  clinicCode: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  phone: string;
  email: string;
  logoPath: string | null;
  status: ClinicStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserRecord {
  id: string;
  clinicId: string;
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  status: UserStatus;
  lastLoginAt: Date | null;
  failedAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserWithPasswordRecord extends UserRecord {
  passwordHash: string;
}

export interface PatientRecord {
  id: string;
  clinicId: string;
  patientNumber: string;
  ownerDoctorId: string;
  ownerDoctorName?: string;
  fullName: string;
  gender: Gender;
  dateOfBirth: string | null;
  age: number | null;
  phone: string;
  alternatePhone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  bloodGroup: BloodGroup | null;
  emergencyContact: string | null;
  generalMedicalHistory: string | null;
  additionalRemarks: string | null;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PatientNoteRecord {
  id: string;
  patientId: string;
  clinicId: string;
  doctorId: string;
  doctorName?: string;
  note: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PatientNoteRevisionRecord {
  id: string;
  noteId: string;
  patientId: string;
  clinicId: string;
  editedBy: string;
  previousNote: string;
  editedAt: Date;
}

export interface PatientAttachmentRecord {
  id: string;
  patientId: string;
  clinicId: string;
  uploadedBy: string;
  uploadedByName?: string;
  fileName: string;
  originalFileName: string;
  storagePath: string;
  mimeType: string;
  fileSize: number;
  fileHash: string;
  attachmentType: AttachmentType;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
}

export interface AuditLogRecord {
  id: number;
  clinicId: string | null;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  description: string;
  ipAddress: string | null;
  createdAt: Date;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
