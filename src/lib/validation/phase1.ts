import { z } from "zod";

// Indian mobile numbers: optional +91/0 prefix followed by 10 digits starting with 6-9
export const indianPhoneSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s\-()]/g, ""))
  .refine(
    (val) => /^(?:\+91|91|0)?[6-9]\d{9}$/.test(val),
    "Enter a valid 10-digit Indian mobile number.",
  );

export const optionalIndianPhoneSchema = z
  .union([z.literal(""), indianPhoneSchema])
  .optional()
  .transform((v) => (v === "" ? undefined : v));

export const indianPincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit Indian pincode.");

export const optionalIndianPincodeSchema = z
  .union([z.literal(""), indianPincodeSchema])
  .optional()
  .transform((v) => (v === "" ? undefined : v));

export const passwordPolicySchema = z
  .string()
  .min(12, "Password must be at least 12 characters.")
  .refine((val) => Buffer.byteLength(val, "utf8") <= 72, "Password must not exceed 72 UTF-8 bytes.")
  .refine((val) => /[a-z]/.test(val), "Include at least one lowercase letter.")
  .refine((val) => /[A-Z]/.test(val), "Include at least one uppercase letter.")
  .refine((val) => /\d/.test(val), "Include at least one number.")
  .refine((val) => /[^a-zA-Z0-9]/.test(val), "Include at least one special character.");

export const clinicOnboardingSchema = z
  .object({
    clinicName: z.string().trim().min(2, "Clinic name is required.").max(160),
    address: z.string().trim().min(5, "Clinic address is required.").max(500),
    city: z.string().trim().min(2, "City is required.").max(100),
    state: z.string().trim().min(2, "State is required.").max(100),
    pincode: indianPincodeSchema,
    clinicPhone: indianPhoneSchema,
    clinicEmail: z.string().trim().toLowerCase().email("Enter a valid clinic email.").max(254),
    doctorName: z.string().trim().min(2, "Doctor name is required.").max(120),
    doctorEmail: z.string().trim().toLowerCase().email("Enter a valid doctor email.").max(254),
    doctorPhone: indianPhoneSchema,
    password: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const clinicProfileUpdateSchema = z.object({
  clinicName: z.string().trim().min(2).max(160),
  address: z.string().trim().min(5).max(500),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  country: z.string().trim().min(2).max(100).default("India"),
  pincode: indianPincodeSchema,
  phone: indianPhoneSchema,
  email: z.string().trim().toLowerCase().email().max(254),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required."),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "New password must differ from current password.",
    path: ["newPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: indianPhoneSchema,
  role: z.enum(["CLINIC_ADMIN", "DOCTOR", "RECEPTIONIST"]),
  password: passwordPolicySchema,
});

export const patientCreateSchema = z.object({
  fullName: z.string().trim().min(2, "Patient name is required.").max(160),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "UNKNOWN"]),
  dateOfBirth: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => !v || (!Number.isNaN(Date.parse(v)) && new Date(v) <= new Date()), {
      message: "Date of birth cannot be in the future.",
    }),
  age: z
    .union([z.coerce.number().int().min(0).max(130), z.literal("")])
    .optional()
    .transform((v) => (v === "" || v === undefined ? undefined : v)),
  phone: indianPhoneSchema,
  alternatePhone: optionalIndianPhoneSchema,
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: optionalIndianPincodeSchema,
  bloodGroup: z
    .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "UNKNOWN"])
    .optional(),
  emergencyContact: z.string().trim().max(160).optional(),
  generalMedicalHistory: z.string().trim().max(8000).optional(),
  additionalRemarks: z.string().trim().max(2000).optional(),
  ownerDoctorId: z.string().uuid().optional(),
});

export const patientUpdateSchema = patientCreateSchema.partial().extend({
  fullName: z.string().trim().min(2).max(160),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "UNKNOWN"]),
  phone: indianPhoneSchema,
});

export const patientSearchSchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z.enum(["active", "inactive", "all"]).optional().default("active"),
  doctorId: z.string().uuid().optional(),
  registeredFrom: z.string().trim().optional(),
  registeredTo: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const patientNoteCreateSchema = z.object({
  note: z.string().trim().min(1, "Note cannot be empty.").max(8000),
});

export const patientNoteUpdateSchema = z.object({
  note: z.string().trim().min(1, "Note cannot be empty.").max(8000),
});

export const licenseActivateSchema = z.object({
  activationKey: z.string().trim().min(8, "Enter a valid activation key.").max(128),
  deviceName: z.string().trim().min(2).max(160).default("Clinic Primary PC"),
});
