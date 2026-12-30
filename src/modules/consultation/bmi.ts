export function calculateBmi(
  heightCm: number | null | undefined,
  weightKg: number | null | undefined,
): { bmi: number | null; category: string | null } {
  if (
    typeof heightCm !== "number" ||
    typeof weightKg !== "number" ||
    !Number.isFinite(heightCm) ||
    !Number.isFinite(weightKg) ||
    heightCm < 20 ||
    heightCm > 280 ||
    weightKg < 0.2 ||
    weightKg > 500
  ) {
    return { bmi: null, category: null };
  }

  const heightMeters = heightCm / 100;
  const raw = weightKg / (heightMeters * heightMeters);
  const bmi = Math.round(raw * 10) / 10;

  let category = "Normal";
  if (bmi < 18.5) category = "Underweight";
  else if (bmi >= 30) category = "Obese";
  else if (bmi >= 25) category = "Overweight";

  return { bmi, category };
}
