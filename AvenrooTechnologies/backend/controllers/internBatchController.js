import { randomUUID } from "node:crypto";
import {
  canAccessCertificateStore,
  findLegacyCertificateBatch,
  listCertificateBatchSummaries,
  listCertificatesForInternshipBatch,
  renameLegacyCertificateBatch,
} from "../utils/certificateStore.js";
import {
  createInternshipBatch,
  findInternshipBatch,
  listInternshipBatches,
  renameInternshipBatch,
  replaceInternshipRoster,
} from "../utils/internshipStore.js";
import {
  batchIdPattern,
  cleanText,
  internshipKey,
  normalizeText,
  readInternshipDetails,
  verificationOrigin,
} from "../utils/internshipDetails.js";

const legacyPattern = /^legacy-([a-f0-9]{64})$/;
const maxInterns = 200;
const getName = (value) => {
  const name = normalizeText(value);
  return cleanText(name, 120) ? name : "";
};
const batchMissing = (res) => res.status(404).json({ message: "Internship batch not found." });
const internMissing = (res) => res.status(404).json({ message: "Intern not found in this batch." });
const invalidName = (res) => res.status(400).json({ message: "Enter a batch name of up to 120 characters." });

function legacySummary({ fingerprint, rosterName, issuedAt, internCount, issuedCount }) {
  return {
    id: `legacy-${fingerprint}`,
    name: rosterName || `Issued batch · ${new Date(issuedAt).toISOString().slice(0, 10)}`,
    createdAt: issuedAt,
    legacy: true,
    internCount,
    issuedCount,
  };
}

function certificateRow(certificate, origin) {
  const { id, internId, recipientName, program, startDate, endDate, duration, issueDate, status } = certificate;
  return {
    id: internId || id,
    recipientName,
    program,
    startDate,
    endDate,
    duration: duration || "",
    certificateId: id,
    certificateStatus: status,
    issueDate,
    verificationUrl: `${origin}/verify-certificate/${id}`,
  };
}

function legacyDetail(batch) {
  const origin = verificationOrigin();
  const interns = batch.certificates.map((certificate) => certificateRow(certificate, origin));
  return {
    ...legacySummary({
      ...batch,
      internCount: interns.length,
      issuedCount: interns.filter(({ certificateStatus }) => certificateStatus === "issued").length,
    }),
    interns,
  };
}

function managedDetail(batch, certificates = []) {
  const origin = verificationOrigin();
  const issued = new Map(certificates.map((certificate) => {
    const row = certificateRow(certificate, origin);
    return [row.id, row];
  }));
  const interns = batch.interns.map((intern) => {
    const row = issued.get(intern.id);
    issued.delete(intern.id);
    return row || {
      ...intern,
      certificateId: "",
      certificateStatus: "not_issued",
      issueDate: "",
      verificationUrl: "",
    };
  });
  // An issuance finishing as the draft is removed still belongs to this batch.
  interns.push(...issued.values());
  return {
    id: batch._id,
    name: batch.name,
    createdAt: batch.createdAt,
    legacy: false,
    internCount: interns.length,
    issuedCount: interns.filter(({ certificateStatus }) => certificateStatus === "issued").length,
    interns,
  };
}

export function requireInternBatchStorage(_req, res, next) {
  if (!canAccessCertificateStore()) return res.status(503).json({ message: "Internship batch storage is unavailable." });
  return next();
}

export async function listInternBatches(_req, res) {
  const [managed, issuances] = await Promise.all([listInternshipBatches(), listCertificateBatchSummaries()]);
  const summaries = new Map(managed.map(({ _id, name, createdAt, internIds }) =>
    [_id, { id: _id, name, createdAt, legacy: false, issuedCount: 0, interns: new Set(internIds) }]));
  const legacy = [];
  for (const issuance of issuances) {
    if (!issuance.internshipBatchId) {
      legacy.push(legacySummary(issuance));
      continue;
    }
    const summary = summaries.get(issuance.internshipBatchId);
    if (!summary) continue;
    summary.issuedCount += issuance.issuedCount;
    for (const id of issuance.rosterInternIds || []) summary.interns.add(id);
  }
  const batches = [...legacy, ...[...summaries.values()].map(({ interns, ...summary }) => ({
    ...summary, internCount: interns.size,
  }))].sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt) || left.id.localeCompare(right.id));
  return res.json({ batches });
}

export async function getInternBatch(req, res) {
  const legacy = req.params.id.match(legacyPattern);
  if (legacy) {
    const batch = await findLegacyCertificateBatch(legacy[1]);
    return batch ? res.json({ batch: legacyDetail(batch) }) : batchMissing(res);
  }
  if (!batchIdPattern.test(req.params.id)) return batchMissing(res);
  const id = req.params.id.toLowerCase();
  const [batch, certificates] = await Promise.all([findInternshipBatch(id), listCertificatesForInternshipBatch(id)]);
  return batch ? res.json({ batch: managedDetail(batch, certificates) }) : batchMissing(res);
}

export async function addInternBatch(req, res) {
  const name = getName(req.body?.name);
  if (!name) return invalidName(res);
  const batch = await createInternshipBatch({
    _id: randomUUID(), name, interns: [], revision: 0, createdAt: new Date(),
  });
  return res.status(201).json({ batch: managedDetail(batch) });
}

export async function renameInternBatch(req, res) {
  const name = getName(req.body?.name);
  if (!name) return invalidName(res);
  const legacy = req.params.id.match(legacyPattern);
  if (legacy) {
    const batch = await renameLegacyCertificateBatch(legacy[1], name);
    return batch ? res.json({ batch: legacyDetail(batch) }) : batchMissing(res);
  }
  if (!batchIdPattern.test(req.params.id)) return batchMissing(res);
  const id = req.params.id.toLowerCase();
  const batch = await renameInternshipBatch(id, name);
  if (!batch) return batchMissing(res);
  const certificates = await listCertificatesForInternshipBatch(id);
  return res.json({ batch: managedDetail(batch, certificates) });
}

export function editInternRoster(operation) {
  return async (req, res) => {
    if (legacyPattern.test(req.params.id)) {
      return res.status(409).json({ message: "Intern details in an issued batch are fixed." });
    }
    if (!batchIdPattern.test(req.params.id)) return batchMissing(res);
    const id = req.params.id.toLowerCase();
    const [batch, certificates] = await Promise.all([findInternshipBatch(id), listCertificatesForInternshipBatch(id)]);
    if (!batch) return batchMissing(res);

    const internId = req.params.internId;
    const roster = managedDetail(batch, certificates).interns;
    const current = roster.find((intern) => intern.id === internId);
    if (operation !== "add") {
      if (!current) return internMissing(res);
      if (current.certificateId) {
        return res.status(409).json({ message: "This intern has a certificate on record. The issued details are fixed." });
      }
    }
    if (operation === "add" && roster.length >= maxInterns) {
      return res.status(400).json({ message: `A batch can contain up to ${maxInterns} interns.` });
    }
    let interns;
    if (operation === "remove") {
      interns = batch.interns.filter((intern) => intern.id !== internId);
    } else {
      const { details, message } = readInternshipDetails(req.body);
      if (message) return res.status(400).json({ message });
      const key = internshipKey(details);
      if (roster.some((intern) => intern.id !== internId && internshipKey(intern) === key)) {
        return res.status(409).json({ message: "An intern with the same name, program and dates is already in this batch." });
      }
      const intern = { id: internId || randomUUID(), ...details };
      interns = operation === "add"
        ? [...batch.interns, intern]
        : batch.interns.map((row) => row.id === internId ? intern : row);
    }
    const saved = await replaceInternshipRoster(id, batch.revision, interns);
    if (!saved) return res.status(409).json({ message: "This roster changed while you were editing it. Reload the batch and try again." });
    if (operation === "remove") return res.sendStatus(204);
    return res.status(operation === "add" ? 201 : 200).json({ batch: managedDetail(saved, certificates) });
  };
}
