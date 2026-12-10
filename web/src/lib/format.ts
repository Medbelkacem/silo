/** Amounts are integer dinars, shown as `4 500 DA` with Latin digits in every locale. */
export function formatDA(amount: number): string {
  const n = Math.round(amount);
  const sign = n < 0 ? "-" : "";
  const digits = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
  return `${sign}${digits}\u00A0DA`;
}

/** Algerian mobile numbers: 05/06/07 + 8 digits. Normalized to 10 digits. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("213")) d = "0" + d.slice(3);
  if (d.length === 9 && /^[567]/.test(d)) d = "0" + d;
  return /^0[567]\d{8}$/.test(d) ? d : null;
}

export function formatPhone(p: string): string {
  return p.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4");
}
