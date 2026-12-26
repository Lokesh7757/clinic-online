import type {
  AttachmentType,
  AuditLogRecord,
  BloodGroup,
  ClinicRecord,
  ClinicStatus,
  Gender,
  PaginatedResult,
  PatientAttachmentRecord,
  PatientNoteRecord,
  PatientNoteRevisionRecord,
  PatientRecord,
  UserRecord,
  UserRole,
  UserStatus,
  UserWithPasswordRecord,
} from "@/types/phase1";

export interface CreateClinicInput {
  clinicName: string;
  clinicCode: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  phone: string;
  email: string;
  status: ClinicStatus;
}

export interface CreateUserInput {
  clinicId: string;
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  status: UserStatus;
}

export interface CreatePatientInput {
  clinicId: string;
  ownerDoctorId: string;
  createdBy: string;
  fullName: string;
  gender: Gender;
  dateOfBirth?: string;
  age?: number;
  phone: string;
  alternatePhone?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  bloodGroup?: BloodGroup;
  emergencyContact?: string;
  generalMedicalHistory?: string;
  additionalRemarks?: string;
}

export interface UpdatePatientInput {
  fullName: string;
  gender: Gender;
  dateOfBirth?: string;
  age?: number;
  phone: string;
  alternatePhone?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  bloodGroup?: BloodGroup;
  emergencyContact?: string;
  generalMedicalHistory?: string;
  additionalRemarks?: string;
}

export interface PatientSearchFilter {
  clinicId: string;
  ownerDoctorId?: string;
  q?: string;
  status: "active" | "inactive" | "all";
  registeredFrom?: string;
  registeredTo?: string;
  page: number;
  pageSize: number;
}

export interface CreateAttachmentInput {
  patientId: string;
  clinicId: string;
  uploadedBy: string;
  fileName: string;
  originalFileName: string;
  storagePath: string;
  mimeType: string;
  fileSize: number;
  fileHash: string;
  attachmentType: AttachmentType;
}

export interface CreateAuditLogInput {
  clinicId: string | null;
  userId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  description: string;
  ipAddress?: string | null;
}

export interface OnboardingRepository {
  clinicEmailExists(email: string): Promise<boolean>;
  userEmailExists(email: string): Promise<boolean>;
  createPendingClinicAndAdmin(clinic: CreateClinicInput, admin: Omit<CreateUserInput, "clinicId">): Promise<{
    clinic: ClinicRecord;
    user: UserRecord;
  }>;
}

export interface ClinicRepository {
  findById(clinicId: string): Promise<ClinicRecord | null>;
  updateProfile(clinicId: string, data: Omit<CreateClinicInput, "clinicCode" | "status">): Promise<ClinicRecord | null>;
  listUsers(clinicId: string): Promise<UserRecord[]>;
  createUser(input: CreateUserInput): Promise<UserRecord>;
  updateUserStatus(clinicId: string, userId: string, status: UserStatus): Promise<UserRecord | null>;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserWithPasswordRecord | null>;
  findUserById(userId: string): Promise<UserWithPasswordRecord | null>;
  recordSuccessfulLogin(userId: string): Promise<void>;
  recordFailedLogin(userId: string, lockUntil: Date | null): Promise<void>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
  createPasswordResetToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
}

export interface PatientRepository {
  findPotentialDuplicates(clinicId: string, phone: string, fullName: string, ownerDoctorId?: string): Promise<PatientRecord[]>;
  createPatient(input: CreatePatientInput): Promise<PatientRecord>;
  findById(clinicId: string, patientId: string): Promise<PatientRecord | null>;
  searchPatients(filter: PatientSearchFilter): Promise<PaginatedResult<PatientRecord>>;
  updatePatient(clinicId: string, patientId: string, input: UpdatePatientInput): Promise<PatientRecord | null>;
  setPatientActive(clinicId: string, patientId: string, isActive: boolean): Promise<PatientRecord | null>;
}

export interface PatientNoteRepository {
  listByPatient(clinicId: string, patientId: string): Promise<PatientNoteRecord[]>;
  findById(clinicId: string, patientId: string, noteId: string): Promise<PatientNoteRecord | null>;
  create(clinicId: string, patientId: string, doctorId: string, note: string): Promise<PatientNoteRecord>;
  updateWithRevision(
    clinicId: string,
    patientId: string,
    noteId: string,
    editedBy: string,
    newNote: string,
  ): Promise<PatientNoteRecord | null>;
  listRevisions(clinicId: string, patientId: string, noteId: string): Promise<PatientNoteRevisionRecord[]>;
}

export interface PatientAttachmentRepository {
  listByPatient(clinicId: string, patientId: string, includeArchived?: boolean): Promise<PatientAttachmentRecord[]>;
  findById(clinicId: string, patientId: string, attachmentId: string): Promise<PatientAttachmentRecord | null>;
  create(input: CreateAttachmentInput): Promise<PatientAttachmentRecord>;
  archive(clinicId: string, patientId: string, attachmentId: string): Promise<PatientAttachmentRecord | null>;
}

export interface AuditLogRepository {
  write(input: CreateAuditLogInput): Promise<void>;
  listByClinic(clinicId: string, limit?: number): Promise<AuditLogRecord[]>;
}
