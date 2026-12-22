// Mirrors apply_credit in the database: a transfer is at least ₦100, unless credit covers everything.
export function splitCredit(balance: number, total: number) {
  let used = Math.max(0, Math.min(balance, total));
  if (total - used >= 1 && total - used <= 99) used = Math.max(0, total - 100);
  return { used, due: total - used };
}
