/** Normalizes PH mobile input ("+63 917 123 4567", "0917-123-4567", "9171234567") to 09XXXXXXXXX, or null. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("63")) d = "0" + d.slice(2);
  else if (d.length === 10 && d.startsWith("9")) d = "0" + d;
  return /^09\d{9}$/.test(d) ? d : null;
}

/** "0917 123 4567" */
export function formatPhone(p: string): string {
  return `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}`;
}

/** Accepts a Messenger/Facebook username or URL and returns the bare username, "" for empty, or null if invalid. */
export function normalizeMessenger(input: string): string | null {
  const s = input.trim();
  if (!s) return "";
  const m = /(?:m\.me|facebook\.com|fb\.com|messenger\.com\/t)\/([A-Za-z0-9.]+)/i.exec(s);
  const user = (m ? m[1] : s.replace(/^@/, "")).replace(/\.+$/, "");
  return /^[A-Za-z0-9.]{5,50}$/.test(user) ? user : null;
}
