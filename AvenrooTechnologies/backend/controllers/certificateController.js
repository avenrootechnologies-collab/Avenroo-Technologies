import { createHash, randomBytes } from "node:crypto";
import {
  canAccessCertificateStore,
  findCertificate,
  issueCertificateBatch,
  revokeIssuedCertificate,
} from "../utils/certificateStore.js";

const issuer = "Avenroo Technologies";
const idPattern = /^AVT-INT-\d{4}-[0-9A-F]{24}$/;
const batchIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const indiaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const normalizeText = (value) => typeof value === "string"
  ? value.normalize("NFC").replace(/\s+/g, " ").trim()
  : "";
const nameKey = (value) => normalizeText(value).toLowerCase();
const cleanText = (text, limit) =>
  text.length <= limit && !/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/.test(text);

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(`${value}T`);
}

function verificationOrigin() {
  if (process.env.NODE_ENV === "production") return "https://avenroo.in";
  const origin = new URL(process.env.CERTIFICATE_VERIFICATION_ORIGIN || "http://localhost:5173");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
    || !["http:", "https:"].includes(origin.protocol)
    || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
    throw new Error("CERTIFICATE_VERIFICATION_ORIGIN must be an HTTP or HTTPS loopback origin.");
  }
  return origin.origin;
}

const publicRecord = ({ id, program, issueDate, startDate, endDate, duration, status }) =>
  ({ id, issuer, program, issueDate, startDate, endDate, duration, status });
const adminRecord = (certificate, origin) => ({
  ...publicRecord(certificate),
  recipientName: certificate.recipientName,
  verificationUrl: `${origin}/verify-certificate/${certificate.id}`,
});
const storeUnavailable = (res) => res.status(503).json({ message: "Certificate storage is unavailable. Try again shortly." });
const certificateMissing = (res) => res.status(404).json({ message: "Certificate not found." });

function validateBatch(rows) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 200) {
    return { message: "Provide between 1 and 200 certificates." };
  }
  const today = indiaDate.format(new Date());
  const records = [];
  const seen = new Set();
  for (const [index, row] of rows.entries()) {
    const recipientName = normalizeText(row?.recipientName);
    const program = normalizeText(row?.program);
    const duration = normalizeText(row?.duration);
    if (!recipientName || !program || !cleanText(recipientName, 150) || !cleanText(program, 160)
      || !cleanText(duration, 80) || (row?.duration != null && typeof row.duration !== "string")) {
      return { message: `Certificate ${index + 1} requires a recipient name and program within the supported lengths.` };
    }
    const { issueDate, startDate, endDate } = row;
    if (![issueDate, startDate, endDate].every(isIsoDate)
      || startDate > endDate || endDate > issueDate || issueDate > today) {
      return { message: `Certificate ${index + 1} requires valid dates in YYYY-MM-DD order: start date, end date, then issue date. The issue date must be today or earlier.` };
    }
    const identity = JSON.stringify([nameKey(recipientName), program.toLowerCase(), startDate, endDate]);
    if (seen.has(identity)) return { message: `Certificate ${index + 1} duplicates another recipient and internship in this batch.` };
    seen.add(identity);
    records.push({ recipientName, program, issueDate, startDate, endDate, duration });
  }
  return { records };
}

export const issueCertificates = async (req, res) => {
  if (!canAccessCertificateStore()) return storeUnavailable(res);
  const { batchId, certificates } = req.body || {};
  if (typeof batchId !== "string" || !batchIdPattern.test(batchId)) {
    return res.status(400).json({ message: "A valid certificate batch ID is required." });
  }
  const { records, message } = validateBatch(certificates);
  if (message) return res.status(400).json({ message });
  const origin = verificationOrigin();
  const saved = await issueCertificateBatch({
    batchId: batchId.toLowerCase(),
    batch: {
      fingerprint: createHash("sha256").update(JSON.stringify(records)).digest("hex"),
      requestIds: [batchId.toLowerCase()],
      issuedAt: new Date(),
      issuedBy: String(req.adminUser._id),
      certificates: records.map((record) => ({
        ...record,
        id: `AVT-INT-${record.issueDate.slice(0, 4)}-${randomBytes(12).toString("hex").toUpperCase()}`,
        status: "issued",
      })),
    },
  });
  if (!saved) return res.status(409).json({ message: "This batch ID was already used with different certificate details." });
  return res.json({ certificates: saved.certificates.map((certificate) => adminRecord(certificate, origin)) });
};

function certificateHandler(respond) {
  return async (req, res) => {
    const id = req.params.id.toUpperCase();
    if (!idPattern.test(id)) return certificateMissing(res);
    if (!canAccessCertificateStore()) return storeUnavailable(res);
    const certificate = await findCertificate(id);
    if (!certificate) return certificateMissing(res);
    return respond(req, res, certificate);
  };
}

export const getAdminCertificate = certificateHandler((_req, res, certificate) =>
  res.json({ certificate: adminRecord(certificate, verificationOrigin()) }));

export const revokeCertificate = certificateHandler(async (req, res, certificate) => {
  if (req.body?.status !== "revoked") return res.status(400).json({ message: "The only supported status change is revocation." });
  const origin = verificationOrigin();
  const revoked = await revokeIssuedCertificate(certificate.id, String(req.adminUser._id));
  return res.json({ certificate: adminRecord(revoked, origin) });
});

export const getPublicCertificate = certificateHandler((_req, res, certificate) =>
  res.json({ certificate: publicRecord(certificate) }));

export const verifyCertificateName = certificateHandler((req, res, certificate) => {
  if (certificate.status === "revoked") return res.status(410).json({ message: "This certificate has been revoked." });
  const name = normalizeText(req.body?.recipientName);
  if (!name || !cleanText(name, 150)) return res.status(400).json({ message: "Enter the recipient's full name shown on the certificate." });
  return res.json({ matches: name.toLowerCase() === nameKey(certificate.recipientName) });
});
