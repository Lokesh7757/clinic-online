import { errorResponse } from "@/lib/errors";
import { requireUser } from "@/lib/require-user";
import { getIpdDeps } from "@/modules/ipd/repositories/container";
import { calculateIpdStayDays } from "@/modules/ipd/services/ipd-rules";

export async function GET() {
  try {
    const actor = await requireUser();
    const doctorId = actor.role === "DOCTOR" ? actor.id : undefined;
    const deps = getIpdDeps();
    const [admissions, beds, charges] = await Promise.all([
      deps.ipdRepo.listAdmissions(actor.clinicId, { doctorId }),
      deps.ipdRepo.listBeds(actor.clinicId),
      deps.ipdRepo.listCharges(actor.clinicId),
    ]);

    const visibleAdmissionIds = new Set(admissions.map((a) => a.id));
    const scopedCharges = charges.filter((c) => visibleAdmissionIds.has(c.admissionId));

    const stayDurations = admissions.map((a) => ({
      admissionId: a.id,
      admissionNumber: a.admissionNumber,
      patientName: a.patientName ?? "",
      status: a.status,
      stayDays: calculateIpdStayDays(a.admittedAt, a.dischargedAt),
    }));

    return Response.json({
      admissions,
      discharges: admissions.filter((a) => a.status === "DISCHARGED"),
      bedOccupancy: {
        total: beds.length,
        available: beds.filter((b) => b.status === "AVAILABLE").length,
        occupied: beds.filter((b) => b.status === "OCCUPIED").length,
        maintenance: beds.filter((b) => b.status === "MAINTENANCE").length,
      },
      stayDurations,
      revenueTotal: scopedCharges.reduce((acc, c) => acc + c.lineTotal, 0),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
