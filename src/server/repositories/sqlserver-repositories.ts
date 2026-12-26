import { getSqlPool, sql, withSqlTransaction } from "@/lib/db/sqlserver";
import type {
  AuditLogRecord,
  ClinicRecord,
  PaginatedResult,
  PatientAttachmentRecord,
  PatientNoteRecord,
  PatientNoteRevisionRecord,
  PatientRecord,
  UserRecord,
  UserWithPasswordRecord,
} from "@/types/phase1";
import type {
  AuditLogRepository,
  AuthRepository,
  ClinicRepository,
  CreateAttachmentInput,
  CreateAuditLogInput,
  CreateClinicInput,
  CreatePatientInput,
  CreateUserInput,
  OnboardingRepository,
  PatientAttachmentRepository,
  PatientNoteRepository,
  PatientRepository,
  PatientSearchFilter,
  UpdatePatientInput,
} from "@/server/repositories/interfaces";

function formatPatientNumber(clinicCode: string, seq: number): string {
  const cleanCode = clinicCode.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 8) || "CLN";
  return `${cleanCode}-${String(seq).padStart(6, "0")}`;
}

function mapClinic(row: Record<string, unknown>): ClinicRecord {
  return {
    id: String(row.Id),
    clinicName: String(row.ClinicName),
    clinicCode: String(row.ClinicCode),
    address: String(row.Address),
    city: String(row.City),
    state: String(row.State),
    country: String(row.Country),
    pincode: String(row.Pincode),
    phone: String(row.Phone),
    email: String(row.Email),
    logoPath: row.LogoPath ? String(row.LogoPath) : null,
    status: row.Status as ClinicRecord["status"],
    createdAt: new Date(row.CreatedAt as string | Date),
    updatedAt: new Date(row.UpdatedAt as string | Date),
  };
}

function mapUser(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.Id),
    clinicId: String(row.ClinicId),
    role: row.RoleName as UserRecord["role"],
    fullName: String(row.FullName),
    email: String(row.Email),
    phone: String(row.Phone),
    status: row.Status as UserRecord["status"],
    lastLoginAt: row.LastLoginAt ? new Date(row.LastLoginAt as string | Date) : null,
    failedAttempts: Number(row.FailedAttempts ?? 0),
    lockedUntil: row.LockedUntil ? new Date(row.LockedUntil as string | Date) : null,
    createdAt: new Date(row.CreatedAt as string | Date),
    updatedAt: new Date(row.UpdatedAt as string | Date),
  };
}

function mapUserWithPassword(row: Record<string, unknown>): UserWithPasswordRecord {
  return {
    ...mapUser(row),
    passwordHash: String(row.PasswordHash),
  };
}

function mapPatient(row: Record<string, unknown>): PatientRecord {
  return {
    id: String(row.Id),
    clinicId: String(row.ClinicId),
    patientNumber: String(row.PatientNumber),
    ownerDoctorId: String(row.OwnerDoctorId),
    ownerDoctorName: row.OwnerDoctorName ? String(row.OwnerDoctorName) : undefined,
    fullName: String(row.FullName),
    gender: row.Gender as PatientRecord["gender"],
    dateOfBirth: row.DateOfBirth ? new Date(row.DateOfBirth as string | Date).toISOString().slice(0, 10) : null,
    age: row.Age !== null && row.Age !== undefined ? Number(row.Age) : null,
    phone: String(row.Phone),
    alternatePhone: row.AlternatePhone ? String(row.AlternatePhone) : null,
    address: row.Address ? String(row.Address) : null,
    city: row.City ? String(row.City) : null,
    state: row.State ? String(row.State) : null,
    pincode: row.Pincode ? String(row.Pincode) : null,
    bloodGroup: (row.BloodGroup as PatientRecord["bloodGroup"]) ?? null,
    emergencyContact: row.EmergencyContact ? String(row.EmergencyContact) : null,
    generalMedicalHistory: row.GeneralMedicalHistory ? String(row.GeneralMedicalHistory) : null,
    additionalRemarks: row.AdditionalRemarks ? String(row.AdditionalRemarks) : null,
    isActive: Boolean(row.IsActive),
    createdBy: String(row.CreatedBy),
    createdAt: new Date(row.CreatedAt as string | Date),
    updatedAt: new Date(row.UpdatedAt as string | Date),
  };
}

function mapNote(row: Record<string, unknown>): PatientNoteRecord {
  return {
    id: String(row.Id),
    patientId: String(row.PatientId),
    clinicId: String(row.ClinicId),
    doctorId: String(row.DoctorId),
    doctorName: row.DoctorName ? String(row.DoctorName) : undefined,
    note: String(row.Note),
    isActive: Boolean(row.IsActive),
    createdAt: new Date(row.CreatedAt as string | Date),
    updatedAt: new Date(row.UpdatedAt as string | Date),
  };
}

function mapAttachment(row: Record<string, unknown>): PatientAttachmentRecord {
  return {
    id: String(row.Id),
    patientId: String(row.PatientId),
    clinicId: String(row.ClinicId),
    uploadedBy: String(row.UploadedBy),
    uploadedByName: row.UploadedByName ? String(row.UploadedByName) : undefined,
    fileName: String(row.FileName),
    originalFileName: String(row.OriginalFileName),
    storagePath: String(row.StoragePath),
    mimeType: String(row.MimeType),
    fileSize: Number(row.FileSize),
    fileHash: String(row.FileHash),
    attachmentType: row.AttachmentType as PatientAttachmentRecord["attachmentType"],
    isArchived: Boolean(row.IsArchived),
    archivedAt: row.ArchivedAt ? new Date(row.ArchivedAt as string | Date) : null,
    createdAt: new Date(row.CreatedAt as string | Date),
  };
}

function mapAudit(row: Record<string, unknown>): AuditLogRecord {
  return {
    id: Number(row.Id),
    clinicId: row.ClinicId ? String(row.ClinicId) : null,
    userId: row.UserId ? String(row.UserId) : null,
    action: String(row.Action),
    entityType: String(row.EntityType),
    entityId: row.EntityId ? String(row.EntityId) : null,
    description: String(row.Description),
    ipAddress: row.IpAddress ? String(row.IpAddress) : null,
    createdAt: new Date(row.CreatedAt as string | Date),
  };
}

export class SqlServerOnboardingRepository implements OnboardingRepository {
  async clinicEmailExists(email: string): Promise<boolean> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("Email", sql.NVarChar(254), email.toLowerCase())
      .query("SELECT TOP 1 1 AS Found FROM dbo.Clinics WHERE Email = @Email");
    return res.recordset.length > 0;
  }

  async userEmailExists(email: string): Promise<boolean> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("Email", sql.NVarChar(254), email.toLowerCase())
      .query("SELECT TOP 1 1 AS Found FROM dbo.Users WHERE Email = @Email");
    return res.recordset.length > 0;
  }

  async createPendingClinicAndAdmin(
    clinicInput: CreateClinicInput,
    adminInput: Omit<CreateUserInput, "clinicId">,
  ): Promise<{ clinic: ClinicRecord; user: UserRecord }> {
    return withSqlTransaction(async (tx) => {
      const clinicRes = await new sql.Request(tx)
        .input("ClinicName", sql.NVarChar(160), clinicInput.clinicName)
        .input("ClinicCode", sql.NVarChar(32), clinicInput.clinicCode)
        .input("Address", sql.NVarChar(500), clinicInput.address)
        .input("City", sql.NVarChar(100), clinicInput.city)
        .input("State", sql.NVarChar(100), clinicInput.state)
        .input("Country", sql.NVarChar(100), clinicInput.country)
        .input("Pincode", sql.NVarChar(12), clinicInput.pincode)
        .input("Phone", sql.NVarChar(20), clinicInput.phone)
        .input("Email", sql.NVarChar(254), clinicInput.email.toLowerCase())
        .input("Status", sql.NVarChar(24), clinicInput.status)
        .query(`
          INSERT INTO dbo.Clinics (ClinicName, ClinicCode, Address, City, State, Country, Pincode, Phone, Email, Status)
          OUTPUT INSERTED.*
          VALUES (@ClinicName, @ClinicCode, @Address, @City, @State, @Country, @Pincode, @Phone, @Email, @Status)
        `);
      const clinic = mapClinic(clinicRes.recordset[0]);

      const roleRes = await new sql.Request(tx)
        .input("RoleName", sql.NVarChar(40), adminInput.role)
        .query("SELECT Id FROM dbo.Roles WHERE Name = @RoleName");
      const roleId = roleRes.recordset[0]?.Id as number | undefined;
      if (!roleId) {
        throw new Error(`Role "${adminInput.role}" is not seeded in dbo.Roles.`);
      }

      const userRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, clinic.id)
        .input("RoleId", sql.Int, roleId)
        .input("FullName", sql.NVarChar(120), adminInput.fullName)
        .input("Email", sql.NVarChar(254), adminInput.email.toLowerCase())
        .input("Phone", sql.NVarChar(20), adminInput.phone)
        .input("PasswordHash", sql.NVarChar(255), adminInput.passwordHash)
        .input("Status", sql.NVarChar(24), adminInput.status)
        .query(`
          INSERT INTO dbo.Users (ClinicId, RoleId, FullName, Email, Phone, PasswordHash, Status)
          OUTPUT INSERTED.Id, INSERTED.ClinicId, INSERTED.FullName, INSERTED.Email, INSERTED.Phone,
                 INSERTED.Status, INSERTED.LastLoginAt, INSERTED.FailedAttempts, INSERTED.LockedUntil,
                 INSERTED.CreatedAt, INSERTED.UpdatedAt, @RoleName AS RoleName
          VALUES (@ClinicId, @RoleId, @FullName, @Email, @Phone, @PasswordHash, @Status)
        `);

      return { clinic, user: mapUser(userRes.recordset[0]) };
    });
  }
}

export class SqlServerClinicRepository implements ClinicRepository {
  async findById(clinicId: string): Promise<ClinicRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("Id", sql.UniqueIdentifier, clinicId)
      .query("SELECT * FROM dbo.Clinics WHERE Id = @Id");
    return res.recordset[0] ? mapClinic(res.recordset[0]) : null;
  }

  async updateProfile(
    clinicId: string,
    data: Omit<CreateClinicInput, "clinicCode" | "status">,
  ): Promise<ClinicRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("Id", sql.UniqueIdentifier, clinicId)
      .input("ClinicName", sql.NVarChar(160), data.clinicName)
      .input("Address", sql.NVarChar(500), data.address)
      .input("City", sql.NVarChar(100), data.city)
      .input("State", sql.NVarChar(100), data.state)
      .input("Country", sql.NVarChar(100), data.country)
      .input("Pincode", sql.NVarChar(12), data.pincode)
      .input("Phone", sql.NVarChar(20), data.phone)
      .input("Email", sql.NVarChar(254), data.email.toLowerCase())
      .query(`
        UPDATE dbo.Clinics
        SET ClinicName = @ClinicName, Address = @Address, City = @City, State = @State,
            Country = @Country, Pincode = @Pincode, Phone = @Phone, Email = @Email,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE Id = @Id
      `);
    return res.recordset[0] ? mapClinic(res.recordset[0]) : null;
  }

  async listUsers(clinicId: string): Promise<UserRecord[]> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .query(`
        SELECT u.Id, u.ClinicId, u.FullName, u.Email, u.Phone, u.Status,
               u.LastLoginAt, u.FailedAttempts, u.LockedUntil, u.CreatedAt, u.UpdatedAt,
               r.Name AS RoleName
        FROM dbo.Users u
        INNER JOIN dbo.Roles r ON r.Id = u.RoleId
        WHERE u.ClinicId = @ClinicId
        ORDER BY u.CreatedAt DESC
      `);
    return res.recordset.map(mapUser);
  }

  async createUser(input: CreateUserInput): Promise<UserRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("RoleName", sql.NVarChar(40), input.role)
      .input("FullName", sql.NVarChar(120), input.fullName)
      .input("Email", sql.NVarChar(254), input.email.toLowerCase())
      .input("Phone", sql.NVarChar(20), input.phone)
      .input("PasswordHash", sql.NVarChar(255), input.passwordHash)
      .input("Status", sql.NVarChar(24), input.status)
      .query(`
        INSERT INTO dbo.Users (ClinicId, RoleId, FullName, Email, Phone, PasswordHash, Status)
        OUTPUT INSERTED.Id, INSERTED.ClinicId, INSERTED.FullName, INSERTED.Email, INSERTED.Phone,
               INSERTED.Status, INSERTED.LastLoginAt, INSERTED.FailedAttempts, INSERTED.LockedUntil,
               INSERTED.CreatedAt, INSERTED.UpdatedAt, @RoleName AS RoleName
        SELECT @ClinicId, r.Id, @FullName, @Email, @Phone, @PasswordHash, @Status
        FROM dbo.Roles r WHERE r.Name = @RoleName
      `);
    return mapUser(res.recordset[0]);
  }

  async updateUserStatus(clinicId: string, userId: string, status: UserRecord["status"]): Promise<UserRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("UserId", sql.UniqueIdentifier, userId)
      .input("Status", sql.NVarChar(24), status)
      .query(`
        UPDATE u
        SET u.Status = @Status, u.UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.Id, INSERTED.ClinicId, INSERTED.FullName, INSERTED.Email, INSERTED.Phone,
               INSERTED.Status, INSERTED.LastLoginAt, INSERTED.FailedAttempts, INSERTED.LockedUntil,
               INSERTED.CreatedAt, INSERTED.UpdatedAt, r.Name AS RoleName
        FROM dbo.Users u
        INNER JOIN dbo.Roles r ON r.Id = u.RoleId
        WHERE u.ClinicId = @ClinicId AND u.Id = @UserId
      `);
    return res.recordset[0] ? mapUser(res.recordset[0]) : null;
  }
}

export class SqlServerAuthRepository implements AuthRepository {
  async findUserByEmail(email: string): Promise<UserWithPasswordRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("Email", sql.NVarChar(254), email.toLowerCase())
      .query(`
        SELECT u.*, r.Name AS RoleName
        FROM dbo.Users u
        INNER JOIN dbo.Roles r ON r.Id = u.RoleId
        WHERE u.Email = @Email
      `);
    return res.recordset[0] ? mapUserWithPassword(res.recordset[0]) : null;
  }

  async findUserById(userId: string): Promise<UserWithPasswordRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("Id", sql.UniqueIdentifier, userId)
      .query(`
        SELECT u.*, r.Name AS RoleName
        FROM dbo.Users u
        INNER JOIN dbo.Roles r ON r.Id = u.RoleId
        WHERE u.Id = @Id
      `);
    return res.recordset[0] ? mapUserWithPassword(res.recordset[0]) : null;
  }

  async recordSuccessfulLogin(userId: string): Promise<void> {
    const pool = await getSqlPool();
    await pool
      .request()
      .input("Id", sql.UniqueIdentifier, userId)
      .query(`
        UPDATE dbo.Users
        SET LastLoginAt = SYSUTCDATETIME(), FailedAttempts = 0, LockedUntil = NULL, UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @Id
      `);
  }

  async recordFailedLogin(userId: string, lockUntil: Date | null): Promise<void> {
    const pool = await getSqlPool();
    await pool
      .request()
      .input("Id", sql.UniqueIdentifier, userId)
      .input("LockedUntil", sql.DateTime2(3), lockUntil)
      .query(`
        UPDATE dbo.Users
        SET FailedAttempts = FailedAttempts + 1, LockedUntil = @LockedUntil, UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @Id
      `);
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    const pool = await getSqlPool();
    await pool
      .request()
      .input("Id", sql.UniqueIdentifier, userId)
      .input("PasswordHash", sql.NVarChar(255), passwordHash)
      .query(`
        UPDATE dbo.Users
        SET PasswordHash = @PasswordHash, UpdatedAt = SYSUTCDATETIME()
        WHERE Id = @Id
      `);
  }

  async createPasswordResetToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const pool = await getSqlPool();
    await pool
      .request()
      .input("UserId", sql.UniqueIdentifier, userId)
      .input("TokenHash", sql.Char(64), tokenHash)
      .input("ExpiresAt", sql.DateTime2(3), expiresAt)
      .query(`
        INSERT INTO dbo.PasswordResetTokens (UserId, TokenHash, ExpiresAt)
        VALUES (@UserId, @TokenHash, @ExpiresAt)
      `);
  }
}

export class SqlServerPatientRepository implements PatientRepository {
  async findPotentialDuplicates(
    clinicId: string,
    phone: string,
    fullName: string,
    ownerDoctorId?: string,
  ): Promise<PatientRecord[]> {
    const pool = await getSqlPool();
    const req = pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Phone", sql.NVarChar(20), phone)
      .input("FullName", sql.NVarChar(160), fullName);
    let ownerClause = "";
    if (ownerDoctorId) {
      req.input("OwnerDoctorId", sql.UniqueIdentifier, ownerDoctorId);
      ownerClause = "AND p.OwnerDoctorId = @OwnerDoctorId";
    }
    const res = await req.query(`
      SELECT TOP 10 p.*, u.FullName AS OwnerDoctorName
      FROM dbo.Patients p
      LEFT JOIN dbo.Users u ON u.Id = p.OwnerDoctorId
      WHERE p.ClinicId = @ClinicId
        ${ownerClause}
        AND (p.Phone = @Phone OR LOWER(p.FullName) = LOWER(@FullName))
      ORDER BY p.CreatedAt DESC
    `);
    return res.recordset.map(mapPatient);
  }

  async createPatient(input: CreatePatientInput): Promise<PatientRecord> {
    return withSqlTransaction(async (tx) => {
      const clinicRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .query("SELECT ClinicCode FROM dbo.Clinics WHERE Id = @ClinicId");
      const clinicCode = (clinicRes.recordset[0]?.ClinicCode as string) ?? "CLN";

      // Ensure counter row exists and increment atomically inside the transaction
      const counterRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .query(`
          MERGE dbo.PatientNumberCounters WITH (HOLDLOCK) AS target
          USING (SELECT @ClinicId AS ClinicId) AS source
          ON target.ClinicId = source.ClinicId
          WHEN MATCHED THEN
            UPDATE SET LastNumber = target.LastNumber + 1, UpdatedAt = SYSUTCDATETIME()
          WHEN NOT MATCHED THEN
            INSERT (ClinicId, LastNumber) VALUES (@ClinicId, 1)
          OUTPUT INSERTED.LastNumber;
        `);
      const seq = Number(counterRes.recordset[0].LastNumber);
      const patientNumber = formatPatientNumber(clinicCode, seq);

      const res = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
        .input("PatientNumber", sql.NVarChar(32), patientNumber)
        .input("OwnerDoctorId", sql.UniqueIdentifier, input.ownerDoctorId)
        .input("CreatedBy", sql.UniqueIdentifier, input.createdBy)
        .input("FullName", sql.NVarChar(160), input.fullName)
        .input("Gender", sql.NVarChar(20), input.gender)
        .input("DateOfBirth", sql.Date, input.dateOfBirth ? new Date(input.dateOfBirth) : null)
        .input("Age", sql.SmallInt, input.age ?? null)
        .input("Phone", sql.NVarChar(20), input.phone)
        .input("AlternatePhone", sql.NVarChar(20), input.alternatePhone ?? null)
        .input("Address", sql.NVarChar(500), input.address ?? null)
        .input("City", sql.NVarChar(100), input.city ?? null)
        .input("State", sql.NVarChar(100), input.state ?? null)
        .input("Pincode", sql.NVarChar(12), input.pincode ?? null)
        .input("BloodGroup", sql.NVarChar(10), input.bloodGroup ?? null)
        .input("EmergencyContact", sql.NVarChar(160), input.emergencyContact ?? null)
        .input("GeneralMedicalHistory", sql.NVarChar(sql.MAX), input.generalMedicalHistory ?? null)
        .input("AdditionalRemarks", sql.NVarChar(2000), input.additionalRemarks ?? null)
        .query(`
          INSERT INTO dbo.Patients (
            ClinicId, PatientNumber, OwnerDoctorId, CreatedBy, FullName, Gender, DateOfBirth, Age,
            Phone, AlternatePhone, Address, City, State, Pincode, BloodGroup,
            EmergencyContact, GeneralMedicalHistory, AdditionalRemarks
          )
          OUTPUT INSERTED.*
          VALUES (
            @ClinicId, @PatientNumber, @OwnerDoctorId, @CreatedBy, @FullName, @Gender, @DateOfBirth, @Age,
            @Phone, @AlternatePhone, @Address, @City, @State, @Pincode, @BloodGroup,
            @EmergencyContact, @GeneralMedicalHistory, @AdditionalRemarks
          )
        `);
      return mapPatient(res.recordset[0]);
    });
  }

  async findById(clinicId: string, patientId: string): Promise<PatientRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, patientId)
      .query(`
        SELECT p.*, u.FullName AS OwnerDoctorName
        FROM dbo.Patients p
        LEFT JOIN dbo.Users u ON u.Id = p.OwnerDoctorId
        WHERE p.ClinicId = @ClinicId AND p.Id = @Id
      `);
    return res.recordset[0] ? mapPatient(res.recordset[0]) : null;
  }

  async searchPatients(filter: PatientSearchFilter): Promise<PaginatedResult<PatientRecord>> {
    const pool = await getSqlPool();
    const where: string[] = ["p.ClinicId = @ClinicId"];
    const req = pool.request().input("ClinicId", sql.UniqueIdentifier, filter.clinicId);

    if (filter.ownerDoctorId) {
      where.push("p.OwnerDoctorId = @OwnerDoctorId");
      req.input("OwnerDoctorId", sql.UniqueIdentifier, filter.ownerDoctorId);
    }
    if (filter.status === "active") where.push("p.IsActive = 1");
    else if (filter.status === "inactive") where.push("p.IsActive = 0");

    if (filter.q && filter.q.trim().length > 0) {
      where.push("(p.PatientNumber LIKE @Search OR p.FullName LIKE @Search OR p.Phone LIKE @Search)");
      req.input("Search", sql.NVarChar(160), `%${filter.q.trim()}%`);
    }
    if (filter.registeredFrom) {
      where.push("p.CreatedAt >= @RegisteredFrom");
      req.input("RegisteredFrom", sql.DateTime2(3), new Date(filter.registeredFrom));
    }
    if (filter.registeredTo) {
      where.push("p.CreatedAt <= @RegisteredTo");
      req.input("RegisteredTo", sql.DateTime2(3), new Date(filter.registeredTo));
    }

    const offset = (filter.page - 1) * filter.pageSize;
    req.input("Offset", sql.Int, offset).input("PageSize", sql.Int, filter.pageSize);
    const whereSql = where.join(" AND ");

    const countRes = await req.query(`SELECT COUNT(*) AS Total FROM dbo.Patients p WHERE ${whereSql}`);
    const total = Number(countRes.recordset[0]?.Total ?? 0);

    const itemsRes = await req.query(`
      SELECT p.*, u.FullName AS OwnerDoctorName
      FROM dbo.Patients p
      LEFT JOIN dbo.Users u ON u.Id = p.OwnerDoctorId
      WHERE ${whereSql}
      ORDER BY p.CreatedAt DESC
      OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY
    `);

    return {
      items: itemsRes.recordset.map(mapPatient),
      total,
      page: filter.page,
      pageSize: filter.pageSize,
      totalPages: Math.max(1, Math.ceil(total / filter.pageSize)),
    };
  }

  async updatePatient(
    clinicId: string,
    patientId: string,
    input: UpdatePatientInput,
  ): Promise<PatientRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, patientId)
      .input("FullName", sql.NVarChar(160), input.fullName)
      .input("Gender", sql.NVarChar(20), input.gender)
      .input("DateOfBirth", sql.Date, input.dateOfBirth ? new Date(input.dateOfBirth) : null)
      .input("Age", sql.SmallInt, input.age ?? null)
      .input("Phone", sql.NVarChar(20), input.phone)
      .input("AlternatePhone", sql.NVarChar(20), input.alternatePhone ?? null)
      .input("Address", sql.NVarChar(500), input.address ?? null)
      .input("City", sql.NVarChar(100), input.city ?? null)
      .input("State", sql.NVarChar(100), input.state ?? null)
      .input("Pincode", sql.NVarChar(12), input.pincode ?? null)
      .input("BloodGroup", sql.NVarChar(10), input.bloodGroup ?? null)
      .input("EmergencyContact", sql.NVarChar(160), input.emergencyContact ?? null)
      .input("GeneralMedicalHistory", sql.NVarChar(sql.MAX), input.generalMedicalHistory ?? null)
      .input("AdditionalRemarks", sql.NVarChar(2000), input.additionalRemarks ?? null)
      .query(`
        UPDATE dbo.Patients
        SET FullName = @FullName, Gender = @Gender, DateOfBirth = @DateOfBirth, Age = @Age,
            Phone = @Phone, AlternatePhone = @AlternatePhone, Address = @Address, City = @City,
            State = @State, Pincode = @Pincode, BloodGroup = @BloodGroup,
            EmergencyContact = @EmergencyContact, GeneralMedicalHistory = @GeneralMedicalHistory,
            AdditionalRemarks = @AdditionalRemarks, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE ClinicId = @ClinicId AND Id = @Id
      `);
    return res.recordset[0] ? mapPatient(res.recordset[0]) : null;
  }

  async setPatientActive(clinicId: string, patientId: string, isActive: boolean): Promise<PatientRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Id", sql.UniqueIdentifier, patientId)
      .input("IsActive", sql.Bit, isActive ? 1 : 0)
      .query(`
        UPDATE dbo.Patients
        SET IsActive = @IsActive, UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE ClinicId = @ClinicId AND Id = @Id
      `);
    return res.recordset[0] ? mapPatient(res.recordset[0]) : null;
  }
}

export class SqlServerPatientNoteRepository implements PatientNoteRepository {
  async listByPatient(clinicId: string, patientId: string): Promise<PatientNoteRecord[]> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .query(`
        SELECT n.*, u.FullName AS DoctorName
        FROM dbo.PatientNotes n
        LEFT JOIN dbo.Users u ON u.Id = n.DoctorId
        WHERE n.ClinicId = @ClinicId AND n.PatientId = @PatientId AND n.IsActive = 1
        ORDER BY n.CreatedAt DESC
      `);
    return res.recordset.map(mapNote);
  }

  async findById(clinicId: string, patientId: string, noteId: string): Promise<PatientNoteRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .input("NoteId", sql.UniqueIdentifier, noteId)
      .query(`
        SELECT n.*, u.FullName AS DoctorName
        FROM dbo.PatientNotes n
        LEFT JOIN dbo.Users u ON u.Id = n.DoctorId
        WHERE n.ClinicId = @ClinicId AND n.PatientId = @PatientId AND n.Id = @NoteId
      `);
    return res.recordset[0] ? mapNote(res.recordset[0]) : null;
  }

  async create(clinicId: string, patientId: string, doctorId: string, note: string): Promise<PatientNoteRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .input("DoctorId", sql.UniqueIdentifier, doctorId)
      .input("Note", sql.NVarChar(sql.MAX), note)
      .query(`
        INSERT INTO dbo.PatientNotes (ClinicId, PatientId, DoctorId, Note)
        OUTPUT INSERTED.*
        VALUES (@ClinicId, @PatientId, @DoctorId, @Note)
      `);
    return mapNote(res.recordset[0]);
  }

  async updateWithRevision(
    clinicId: string,
    patientId: string,
    noteId: string,
    editedBy: string,
    newNote: string,
  ): Promise<PatientNoteRecord | null> {
    return withSqlTransaction(async (tx) => {
      const existingRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, clinicId)
        .input("PatientId", sql.UniqueIdentifier, patientId)
        .input("NoteId", sql.UniqueIdentifier, noteId)
        .query(`
          SELECT Note FROM dbo.PatientNotes
          WHERE ClinicId = @ClinicId AND PatientId = @PatientId AND Id = @NoteId AND IsActive = 1
        `);
      const existing = existingRes.recordset[0];
      if (!existing) return null;

      await new sql.Request(tx)
        .input("NoteId", sql.UniqueIdentifier, noteId)
        .input("PatientId", sql.UniqueIdentifier, patientId)
        .input("ClinicId", sql.UniqueIdentifier, clinicId)
        .input("EditedBy", sql.UniqueIdentifier, editedBy)
        .input("PreviousNote", sql.NVarChar(sql.MAX), String(existing.Note))
        .query(`
          INSERT INTO dbo.PatientNoteRevisions (NoteId, PatientId, ClinicId, EditedBy, PreviousNote)
          VALUES (@NoteId, @PatientId, @ClinicId, @EditedBy, @PreviousNote)
        `);

      const updatedRes = await new sql.Request(tx)
        .input("ClinicId", sql.UniqueIdentifier, clinicId)
        .input("PatientId", sql.UniqueIdentifier, patientId)
        .input("NoteId", sql.UniqueIdentifier, noteId)
        .input("Note", sql.NVarChar(sql.MAX), newNote)
        .query(`
          UPDATE dbo.PatientNotes
          SET Note = @Note, UpdatedAt = SYSUTCDATETIME()
          OUTPUT INSERTED.*
          WHERE ClinicId = @ClinicId AND PatientId = @PatientId AND Id = @NoteId
        `);
      return updatedRes.recordset[0] ? mapNote(updatedRes.recordset[0]) : null;
    });
  }

  async listRevisions(clinicId: string, patientId: string, noteId: string): Promise<PatientNoteRevisionRecord[]> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .input("NoteId", sql.UniqueIdentifier, noteId)
      .query(`
        SELECT * FROM dbo.PatientNoteRevisions
        WHERE ClinicId = @ClinicId AND PatientId = @PatientId AND NoteId = @NoteId
        ORDER BY EditedAt DESC
      `);
    return res.recordset.map((row) => ({
      id: String(row.Id),
      noteId: String(row.NoteId),
      patientId: String(row.PatientId),
      clinicId: String(row.ClinicId),
      editedBy: String(row.EditedBy),
      previousNote: String(row.PreviousNote),
      editedAt: new Date(row.EditedAt as string | Date),
    }));
  }
}

export class SqlServerPatientAttachmentRepository implements PatientAttachmentRepository {
  async listByPatient(clinicId: string, patientId: string, includeArchived = false): Promise<PatientAttachmentRecord[]> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .input("IncludeArchived", sql.Bit, includeArchived ? 1 : 0)
      .query(`
        SELECT a.*, u.FullName AS UploadedByName
        FROM dbo.PatientAttachments a
        LEFT JOIN dbo.Users u ON u.Id = a.UploadedBy
        WHERE a.ClinicId = @ClinicId AND a.PatientId = @PatientId
          AND (@IncludeArchived = 1 OR a.IsArchived = 0)
        ORDER BY a.CreatedAt DESC
      `);
    return res.recordset.map(mapAttachment);
  }

  async findById(
    clinicId: string,
    patientId: string,
    attachmentId: string,
  ): Promise<PatientAttachmentRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .input("AttachmentId", sql.UniqueIdentifier, attachmentId)
      .query(`
        SELECT a.*, u.FullName AS UploadedByName
        FROM dbo.PatientAttachments a
        LEFT JOIN dbo.Users u ON u.Id = a.UploadedBy
        WHERE a.ClinicId = @ClinicId AND a.PatientId = @PatientId AND a.Id = @AttachmentId
      `);
    return res.recordset[0] ? mapAttachment(res.recordset[0]) : null;
  }

  async create(input: CreateAttachmentInput): Promise<PatientAttachmentRecord> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("PatientId", sql.UniqueIdentifier, input.patientId)
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("UploadedBy", sql.UniqueIdentifier, input.uploadedBy)
      .input("FileName", sql.NVarChar(255), input.fileName)
      .input("OriginalFileName", sql.NVarChar(255), input.originalFileName)
      .input("StoragePath", sql.NVarChar(500), input.storagePath)
      .input("MimeType", sql.NVarChar(100), input.mimeType)
      .input("FileSize", sql.BigInt, input.fileSize)
      .input("FileHash", sql.Char(64), input.fileHash)
      .input("AttachmentType", sql.NVarChar(40), input.attachmentType)
      .query(`
        INSERT INTO dbo.PatientAttachments (
          PatientId, ClinicId, UploadedBy, FileName, OriginalFileName, StoragePath,
          MimeType, FileSize, FileHash, AttachmentType
        )
        OUTPUT INSERTED.*
        VALUES (
          @PatientId, @ClinicId, @UploadedBy, @FileName, @OriginalFileName, @StoragePath,
          @MimeType, @FileSize, @FileHash, @AttachmentType
        )
      `);
    return mapAttachment(res.recordset[0]);
  }

  async archive(
    clinicId: string,
    patientId: string,
    attachmentId: string,
  ): Promise<PatientAttachmentRecord | null> {
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("PatientId", sql.UniqueIdentifier, patientId)
      .input("AttachmentId", sql.UniqueIdentifier, attachmentId)
      .query(`
        UPDATE dbo.PatientAttachments
        SET IsArchived = 1, ArchivedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE ClinicId = @ClinicId AND PatientId = @PatientId AND Id = @AttachmentId
      `);
    return res.recordset[0] ? mapAttachment(res.recordset[0]) : null;
  }
}

export class SqlServerAuditLogRepository implements AuditLogRepository {
  async write(input: CreateAuditLogInput): Promise<void> {
    const pool = await getSqlPool();
    await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, input.clinicId)
      .input("UserId", sql.UniqueIdentifier, input.userId)
      .input("Action", sql.NVarChar(64), input.action)
      .input("EntityType", sql.NVarChar(80), input.entityType)
      .input("EntityId", sql.NVarChar(100), input.entityId ?? null)
      .input("Description", sql.NVarChar(500), input.description.slice(0, 500))
      .input("IpAddress", sql.NVarChar(64), input.ipAddress ?? null)
      .query(`
        INSERT INTO dbo.AuditLogs (ClinicId, UserId, Action, EntityType, EntityId, Description, IpAddress)
        VALUES (@ClinicId, @UserId, @Action, @EntityType, @EntityId, @Description, @IpAddress)
      `);
  }

  async listByClinic(clinicId: string, limit = 100): Promise<AuditLogRecord[]> {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const pool = await getSqlPool();
    const res = await pool
      .request()
      .input("ClinicId", sql.UniqueIdentifier, clinicId)
      .input("Limit", sql.Int, safeLimit)
      .query(`
        SELECT TOP (@Limit) * FROM dbo.AuditLogs
        WHERE ClinicId = @ClinicId
        ORDER BY CreatedAt DESC
      `);
    return res.recordset.map(mapAudit);
  }
}
