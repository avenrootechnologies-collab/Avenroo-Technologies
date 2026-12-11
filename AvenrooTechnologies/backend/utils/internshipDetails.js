export const batchIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const normalizeText = (value) => typeof value === "string"
  ? value.normalize("NFC").replace(/\s+/g, " ").trim()
  : "";

export const nameKey = (value) => normalizeText(value).toLowerCase();

export const cleanText = (text, limit) =>
  text.length <= limit && !/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/.test(text);

export function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(`${value}T`);
}

export function readInternshipDetails(entry) {
  const recipientName = normalizeText(entry?.recipientName);
  const program = normalizeText(entry?.program);
  const duration = normalizeText(entry?.duration);
  if (!recipientName || !program || !cleanText(recipientName, 150) || !cleanText(program, 160)
    || !cleanText(duration, 80) || (entry?.duration != null && typeof entry.duration !== "string")) {
    return { message: "Enter a name (up to 150 characters), program (up to 160), and optional duration (up to 80)." };
  }
  const { startDate, endDate } = entry;
  if (![startDate, endDate].every(isIsoDate) || startDate > endDate) {
    return { message: "Enter valid start and end dates in YYYY-MM-DD order." };
  }
  return { details: { recipientName, program, startDate, endDate, duration } };
}

export const internshipKey = ({ recipientName, program, startDate, endDate }) =>
  JSON.stringify([nameKey(recipientName), nameKey(program), startDate, endDate]);

export function verificationOrigin() {
  if (process.env.NODE_ENV === "production") return "https://avenroo.in";
  const origin = new URL(process.env.CERTIFICATE_VERIFICATION_ORIGIN || "http://localhost:5173");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
    || !["http:", "https:"].includes(origin.protocol)
    || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
    throw new Error("CERTIFICATE_VERIFICATION_ORIGIN must be an HTTP or HTTPS loopback origin.");
  }
  return origin.origin;
}
