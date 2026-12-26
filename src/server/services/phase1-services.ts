import { randomBytes } from "node:crypto";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { AppError } from "@/lib/errors";
import {
  sanitizeDisplayFilename,
  validateAttachmentBuffer,
  type FileStorageProvider,
} from "@/lib/storage/file-storage";
import {
  changePasswordSchema,
  clinicOnboardingSchema,
  clinicProfileUpdateSchema,
  createUserSchema,
  patientCreateSchema,
  patientNoteCreateSchema,
  patientNoteUpdateSchema,
  patientSearchSchema,
  patientUpdateSchema,
} from "@/lib/validation/phase1";
import {
  assertCanAccessPatient,
  assertCanManageClinicSettings,
  shouldScopePatientQueryToOwner,
} from "@/server/policies/patient-policy";
import type {
  AuditLogRepository,
  AuthRepository,
  ClinicRepository,
  OnboardingRepository,
  PatientAttachmentRepository,
  PatientNoteRepository,
  PatientRepository,
} from "@/server/repositories/interfaces";
import type {
  AttachmentType,
  AuthenticatedActor,
  ClinicAdminPatientAccess,
  PatientAttachmentRecord,
  PatientRecord,
} from "@/types/phase1";

export interface ServiceDependencies {
  onboardingRepo: OnboardingRepository;
  clinicRepo: ClinicRepository;
  authRepo: AuthRepository;
  patientRepo: PatientRepository;
  noteRepo: PatientNoteRepository;
  attachmentRepo: PatientAttachmentRepository;
  auditRepo: AuditLogRepository;
  storage: FileStorageProvider;
  adminAccessPolicy: ClinicAdminPatientAccess;
  uploadMaxBytes: number;
  uploadAllowPdf: boolean;
}

function generateClinicCode(clinicName: string): string {
  const prefix = clinicName.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4) || "CLN";
  const suffix = randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}${suffix}`;
}

export async function registerClinicOnboarding(
  deps: Pick<ServiceDependencies, "onboardingRepo" | "auditRepo">,
  rawInput: unknown,
  ipAddress?: string | null,
) {
  const input = clinicOnboardingSchema.parse(rawInput);

  if (await deps.onboardingRepo.clinicEmailExists(input.clinicEmail)) {
    throw new AppError("A clinic with this email is already registered.", "DUPLICATE_CLINIC_EMAIL", 409);
  }
  if (await deps.onboardingRepo.userEmailExists(input.doctorEmail)) {
    throw new AppError("An account with this email already exists.", "DUPLICATE_USER_EMAIL", 409);
  }

  const passwordHash = await hashPassword(input.password);
  const clinicCode = generateClinicCode(input.clinicName);

  const { clinic, user } = await deps.onboardingRepo.createPendingClinicAndAdmin(
    {
      clinicName: input.clinicName,
      clinicCode,
      address: input.address,
      city: input.city,
      state: input.state,
      country: "India",
      pincode: input.pincode,
      phone: input.clinicPhone,
      email: input.clinicEmail,
      status: "PENDING",
    },
    {
      role: "CLINIC_ADMIN",
      fullName: input.doctorName,
      email: input.doctorEmail,
      phone: input.doctorPhone,
      passwordHash,
      status: "PENDING",
    },
  );

  await deps.auditRepo.write({
    clinicId: clinic.id,
    userId: user.id,
    action: "CLINIC_REGISTERED",
    entityType: "Clinic",
    entityId: clinic.id,
    description: `Clinic registration submitted for ${clinic.clinicCode} (PENDING approval).`,
    ipAddress,
  });

  return { clinic, user };
}

export async function changeUserPassword(
  deps: Pick<ServiceDependencies, "authRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  rawInput: unknown,
  ipAddress?: string | null,
) {
  const input = changePasswordSchema.parse(rawInput);
  const user = await deps.authRepo.findUserById(actor.id);
  if (!user || user.clinicId !== actor.clinicId) {
    throw new AppError("User account not found.", "USER_NOT_FOUND", 404);
  }

  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError("Current password is incorrect.", "INVALID_CURRENT_PASSWORD", 400);
  }

  const newHash = await hashPassword(input.newPassword);
  await deps.authRepo.updatePasswordHash(actor.id, newHash);
  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "PASSWORD_CHANGED",
    entityType: "User",
    entityId: actor.id,
    description: "User changed account password.",
    ipAddress,
  });
}

export async function updateClinicProfile(
  deps: Pick<ServiceDependencies, "clinicRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  rawInput: unknown,
  ipAddress?: string | null,
) {
  assertCanManageClinicSettings(actor);
  const input = clinicProfileUpdateSchema.parse(rawInput);
  const updated = await deps.clinicRepo.updateProfile(actor.clinicId, input);
  if (!updated) throw new AppError("Clinic not found.", "CLINIC_NOT_FOUND", 404);

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "CLINIC_PROFILE_UPDATED",
    entityType: "Clinic",
    entityId: actor.clinicId,
    description: "Updated clinic profile details.",
    ipAddress,
  });
  return updated;
}

export async function createClinicUser(
  deps: Pick<ServiceDependencies, "clinicRepo" | "onboardingRepo" | "auditRepo">,
  actor: AuthenticatedActor,
  rawInput: unknown,
  ipAddress?: string | null,
) {
  assertCanManageClinicSettings(actor);
  const input = createUserSchema.parse(rawInput);

  if (await deps.onboardingRepo.userEmailExists(input.email)) {
    throw new AppError("An account with this email already exists.", "DUPLICATE_USER_EMAIL", 409);
  }

  const passwordHash = await hashPassword(input.password);
  const user = await deps.clinicRepo.createUser({
    clinicId: actor.clinicId,
    role: input.role,
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
    passwordHash,
    status: "ACTIVE",
  });

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "USER_CREATED",
    entityType: "User",
    entityId: user.id,
    description: `Created clinic user with role ${user.role}.`,
    ipAddress,
  });
  return user;
}

export async function registerPatient(
  deps: Pick<ServiceDependencies, "patientRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  rawInput: unknown,
  options: { confirmDuplicate?: boolean; ipAddress?: string | null } = {},
): Promise<{ patient?: PatientRecord; duplicateWarning?: PatientRecord[] }> {
  if (actor.status !== "ACTIVE" || (actor.role !== "DOCTOR" && actor.role !== "CLINIC_ADMIN")) {
    throw new AppError("Not authorized to register patients.", "FORBIDDEN", 403);
  }
  const input = patientCreateSchema.parse(rawInput);

  const ownerDoctorId =
    actor.role === "CLINIC_ADMIN" && input.ownerDoctorId ? input.ownerDoctorId : actor.id;

  const ownerScope = shouldScopePatientQueryToOwner(actor, deps.adminAccessPolicy) ? actor.id : undefined;
  const duplicates = await deps.patientRepo.findPotentialDuplicates(
    actor.clinicId,
    input.phone,
    input.fullName,
    ownerScope,
  );
  if (duplicates.length > 0 && !options.confirmDuplicate) {
    return { duplicateWarning: duplicates };
  }

  const patient = await deps.patientRepo.createPatient({
    clinicId: actor.clinicId,
    ownerDoctorId,
    createdBy: actor.id,
    fullName: input.fullName,
    gender: input.gender,
    dateOfBirth: input.dateOfBirth,
    age: input.age,
    phone: input.phone,
    alternatePhone: input.alternatePhone,
    address: input.address,
    city: input.city,
    state: input.state,
    pincode: input.pincode,
    bloodGroup: input.bloodGroup,
    emergencyContact: input.emergencyContact,
    generalMedicalHistory: input.generalMedicalHistory,
    additionalRemarks: input.additionalRemarks,
  });

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "PATIENT_CREATED",
    entityType: "Patient",
    entityId: patient.id,
    description: `Registered patient ${patient.patientNumber}.`,
    ipAddress: options.ipAddress,
  });

  return { patient };
}

export async function listPatients(
  deps: Pick<ServiceDependencies, "patientRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  rawQuery: unknown,
) {
  if (actor.status !== "ACTIVE") {
    throw new AppError("Account is not active.", "FORBIDDEN", 403);
  }
  const query = patientSearchSchema.parse(rawQuery);
  const mustScopeToOwner = shouldScopePatientQueryToOwner(actor, deps.adminAccessPolicy);
  const ownerDoctorId = mustScopeToOwner ? actor.id : query.doctorId;

  return deps.patientRepo.searchPatients({
    clinicId: actor.clinicId,
    ownerDoctorId,
    q: query.q,
    status: query.status,
    registeredFrom: query.registeredFrom,
    registeredTo: query.registeredTo,
    page: query.page,
    pageSize: query.pageSize,
  });
}

export async function getAuthorizedPatient(
  deps: Pick<ServiceDependencies, "patientRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  patientId: string,
  action: "view_demographics" | "view_clinical" | "update" | "deactivate" | "manage_notes" | "manage_attachments",
) {
  const patient = await deps.patientRepo.findById(actor.clinicId, patientId);
  if (!patient) {
    throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);
  }
  assertCanAccessPatient(actor, patient, action, deps.adminAccessPolicy);
  return patient;
}

export async function updateAuthorizedPatient(
  deps: Pick<ServiceDependencies, "patientRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  patientId: string,
  rawInput: unknown,
  ipAddress?: string | null,
) {
  await getAuthorizedPatient(deps, actor, patientId, "update");
  const input = patientUpdateSchema.parse(rawInput);
  const updated = await deps.patientRepo.updatePatient(actor.clinicId, patientId, input);
  if (!updated) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "PATIENT_UPDATED",
    entityType: "Patient",
    entityId: patientId,
    description: `Updated patient record ${updated.patientNumber}.`,
    ipAddress,
  });
  return updated;
}

export async function setAuthorizedPatientActive(
  deps: Pick<ServiceDependencies, "patientRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  patientId: string,
  isActive: boolean,
  ipAddress?: string | null,
) {
  const existing = await getAuthorizedPatient(deps, actor, patientId, "deactivate");
  const updated = await deps.patientRepo.setPatientActive(actor.clinicId, patientId, isActive);
  if (!updated) throw new AppError("Patient not found.", "PATIENT_NOT_FOUND", 404);

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: isActive ? "PATIENT_REACTIVATED" : "PATIENT_DEACTIVATED",
    entityType: "Patient",
    entityId: patientId,
    description: `${isActive ? "Reactivated" : "Deactivated"} patient ${existing.patientNumber}.`,
    ipAddress,
  });
  return updated;
}

export async function addPatientNote(
  deps: Pick<ServiceDependencies, "patientRepo" | "noteRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  patientId: string,
  rawInput: unknown,
  ipAddress?: string | null,
) {
  await getAuthorizedPatient(deps, actor, patientId, "manage_notes");
  const input = patientNoteCreateSchema.parse(rawInput);
  const note = await deps.noteRepo.create(actor.clinicId, patientId, actor.id, input.note);

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "PATIENT_NOTE_CREATED",
    entityType: "PatientNote",
    entityId: note.id,
    description: "Added clinical remark/note to patient record.",
    ipAddress,
  });
  return note;
}

export async function editPatientNote(
  deps: Pick<ServiceDependencies, "patientRepo" | "noteRepo" | "auditRepo" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  patientId: string,
  noteId: string,
  rawInput: unknown,
  ipAddress?: string | null,
) {
  await getAuthorizedPatient(deps, actor, patientId, "manage_notes");
  const input = patientNoteUpdateSchema.parse(rawInput);
  const updated = await deps.noteRepo.updateWithRevision(
    actor.clinicId,
    patientId,
    noteId,
    actor.id,
    input.note,
  );
  if (!updated) throw new AppError("Patient note not found.", "NOTE_NOT_FOUND", 404);

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "PATIENT_NOTE_AMENDED",
    entityType: "PatientNote",
    entityId: noteId,
    description: "Amended patient note; previous text archived in revision history.",
    ipAddress,
  });
  return updated;
}

export async function uploadPatientAttachment(
  deps: Pick<
    ServiceDependencies,
    "patientRepo" | "attachmentRepo" | "auditRepo" | "storage" | "adminAccessPolicy" | "uploadMaxBytes" | "uploadAllowPdf"
  >,
  actor: AuthenticatedActor,
  patientId: string,
  fileBuffer: Buffer,
  originalFileName: string,
  declaredMimeType: string,
  attachmentType: AttachmentType = "PRESCRIPTION_IMAGE",
  ipAddress?: string | null,
): Promise<PatientAttachmentRecord> {
  await getAuthorizedPatient(deps, actor, patientId, "manage_attachments");

  const validated = validateAttachmentBuffer(fileBuffer, declaredMimeType, {
    maxBytes: deps.uploadMaxBytes,
    allowPdf: deps.uploadAllowPdf,
  });

  const stored = await deps.storage.save(
    actor.clinicId,
    patientId,
    fileBuffer,
    validated.extension,
    validated.mimeType,
  );

  try {
    const record = await deps.attachmentRepo.create({
      patientId,
      clinicId: actor.clinicId,
      uploadedBy: actor.id,
      fileName: stored.fileName,
      originalFileName: sanitizeDisplayFilename(originalFileName),
      storagePath: stored.storageKey,
      mimeType: validated.mimeType,
      fileSize: stored.fileSize,
      fileHash: validated.fileHash,
      attachmentType,
    });

    await deps.auditRepo.write({
      clinicId: actor.clinicId,
      userId: actor.id,
      action: "ATTACHMENT_UPLOADED",
      entityType: "PatientAttachment",
      entityId: record.id,
      description: `Uploaded ${attachmentType} attachment (${validated.mimeType}, ${stored.fileSize} bytes).`,
      ipAddress,
    });

    return record;
  } catch (error) {
    // Roll back filesystem write if DB metadata insert fails
    await deps.storage.remove(stored.storageKey).catch(() => {});
    throw error;
  }
}

export async function downloadPatientAttachment(
  deps: Pick<ServiceDependencies, "patientRepo" | "attachmentRepo" | "auditRepo" | "storage" | "adminAccessPolicy">,
  actor: AuthenticatedActor,
  patientId: string,
  attachmentId: string,
  ipAddress?: string | null,
): Promise<{ record: PatientAttachmentRecord; data: Buffer }> {
  await getAuthorizedPatient(deps, actor, patientId, "view_clinical");

  const record = await deps.attachmentRepo.findById(actor.clinicId, patientId, attachmentId);
  if (!record || record.isArchived) {
    throw new AppError("Attachment not found.", "ATTACHMENT_NOT_FOUND", 404);
  }

  const data = await deps.storage.read(record.storagePath);

  await deps.auditRepo.write({
    clinicId: actor.clinicId,
    userId: actor.id,
    action: "ATTACHMENT_VIEWED",
    entityType: "PatientAttachment",
    entityId: record.id,
    description: `Accessed attachment ${record.fileName}.`,
    ipAddress,
  });

  return { record, data };
}
