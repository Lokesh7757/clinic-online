import { AppError } from "@/lib/errors";
import type { SignedLicenseEnvelope } from "@/modules/licensing/license-verifier";

export interface ActivationRequest {
  clinicCode: string;
  activationKey: string;
  deviceIdentifier: string;
  deviceName: string;
}

export interface VerifyLicenseRequest {
  licenseId: string;
  clinicCode: string;
  deviceIdentifier: string;
}

export interface CloudLicensingClient {
  activate(request: ActivationRequest): Promise<SignedLicenseEnvelope>;
  verify(request: VerifyLicenseRequest): Promise<SignedLicenseEnvelope>;
}

/**
 * Production HTTPS client boundary for the separate Cloud Licensing Service.
 * Never sends patient data, notes, or medical attachments.
 */
export class HttpCloudLicensingClient implements CloudLicensingClient {
  constructor(private readonly baseUrl: string) {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
      throw new AppError("Cloud licensing service URL must use HTTPS.", "INSECURE_LICENSE_URL", 500);
    }
  }

  async activate(request: ActivationRequest): Promise<SignedLicenseEnvelope> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/v1/licenses/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!response.ok) {
      throw new AppError("License activation was rejected by the licensing service.", "LICENSE_ACTIVATION_FAILED", 502);
    }
    return (await response.json()) as SignedLicenseEnvelope;
  }

  async verify(request: VerifyLicenseRequest): Promise<SignedLicenseEnvelope> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, "")}/v1/licenses/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!response.ok) {
      throw new AppError("License verification could not be completed.", "LICENSE_VERIFICATION_FAILED", 502);
    }
    return (await response.json()) as SignedLicenseEnvelope;
  }
}

export class UnconfiguredCloudLicensingClient implements CloudLicensingClient {
  async activate(): Promise<SignedLicenseEnvelope> {
    throw new AppError(
      "Cloud licensing service is not configured. Set LICENSE_SERVICE_URL and LICENSE_PUBLIC_KEY_PEM after deploying the licensing service.",
      "LICENSING_SERVICE_NOT_CONFIGURED",
      503,
    );
  }

  async verify(): Promise<SignedLicenseEnvelope> {
    throw new AppError(
      "Cloud licensing service is not configured.",
      "LICENSING_SERVICE_NOT_CONFIGURED",
      503,
    );
  }
}
