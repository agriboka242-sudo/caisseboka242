export function normalizePhone(value: string): string | null {
  const raw = value.trim();
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  if (raw.startsWith("+")) {
    // The international prefix is already explicit.
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("225")) {
    // Already in Côte d'Ivoire international format.
  } else if (digits.startsWith("0")) {
    digits = `225${digits.slice(1)}`;
  } else {
    digits = `225${digits}`;
  }

  if (!/^225\d{8,12}$/.test(digits) && !/^(\d{8,15})$/.test(digits)) return null;
  return `+${digits}`;
}
