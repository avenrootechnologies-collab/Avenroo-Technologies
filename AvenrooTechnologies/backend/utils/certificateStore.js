import CertificateBatch from "../models/CertificateBatch.js";
import { isDatabaseReady } from "../config/db.js";
import { createLocalRegistry, localCertificateFile as localFile } from "./localRegistry.js";

const localRegistry = createLocalRegistry();
export const canAccessCertificateStore = () => Boolean(localFile()) || isDatabaseReady();
const duplicateIntern = { conflict: "One or more of these interns already have a certificate in this batch." };

export async function issueCertificateBatch({ batchId, batch }) {
  const file = localFile();
  if (file) {
    return localRegistry.update(file, (batches) => {
      const existing = batches.find(({ requestIds }) => requestIds.includes(batchId))
        || batches.find(({ fingerprint }) => fingerprint === batch.fingerprint);
      if (existing) {
        if (existing.fingerprint !== batch.fingerprint) return null;
        if (!existing.requestIds.includes(batchId)) existing.requestIds.push(batchId);
        return existing;
      }
      if (batch.rosterInternIds?.some((id) => batches.some((saved) => saved.rosterInternIds?.includes(id)))) {
        return duplicateIntern;
      }
      batches.push(batch);
      return batch;
    });
  }

  await CertificateBatch.init();
  const { requestIds, fingerprint, ...insertFields } = batch;
  const filter = { fingerprint };
  // One document is the atomic record for an entire batch.
  try {
    return await CertificateBatch.findOneAndUpdate(
      filter,
      { $setOnInsert: insertFields, $addToSet: { requestIds: batchId } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: false },
    ).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await CertificateBatch.findOne({ requestIds: batchId }).lean();
    if (existing) return existing.fingerprint === fingerprint ? existing : null;
    // Concurrent retries may collide on either the fingerprint or the roster IDs.
    if (!error.keyPattern?.fingerprint && !error.keyPattern?.rosterInternIds) throw error;
    try {
      const retry = await CertificateBatch.findOneAndUpdate(
        filter,
        { $addToSet: { requestIds: batchId } },
        { returnDocument: "after" },
      ).lean();
      return retry || (error.keyPattern?.rosterInternIds ? duplicateIntern : null);
    } catch (retryError) {
      if (retryError.code === 11000 && retryError.keyPattern?.requestIds) return null;
      throw retryError;
    }
  }
}

export async function findCertificate(id) {
  const file = localFile();
  if (file) {
    const batches = await localRegistry.read(file);
    return batches.find(({ certificates }) => certificates.some((item) => item.id === id))
      ?.certificates.find((item) => item.id === id);
  }
  const batch = await CertificateBatch.findOne({ "certificates.id": id })
    .select({ certificates: { $elemMatch: { id } } }).lean();
  return batch?.certificates[0];
}

export async function revokeIssuedCertificate(id, revokedBy) {
  const file = localFile();
  const revokedAt = new Date();
  if (file) {
    return localRegistry.update(file, (batches) => {
      const certificate = batches.find(({ certificates }) => certificates.some((item) => item.id === id))
        ?.certificates.find((item) => item.id === id);
      if (certificate?.status === "issued") Object.assign(certificate, { status: "revoked", revokedAt, revokedBy });
      return certificate;
    });
  }
  await CertificateBatch.updateOne(
    { certificates: { $elemMatch: { id, status: "issued" } } },
    { $set: {
      "certificates.$.status": "revoked",
      "certificates.$.revokedAt": revokedAt,
      "certificates.$.revokedBy": revokedBy,
    } },
  );
  return findCertificate(id);
}

export async function listCertificateBatchSummaries() {
  const file = localFile();
  if (file) {
    return (await localRegistry.read(file)).map(({ certificates, ...batch }) => ({
      ...batch,
      internCount: certificates.length,
      issuedCount: certificates.filter(({ status }) => status === "issued").length,
    }));
  }
  return CertificateBatch.aggregate([{ $project: {
    _id: 0,
    fingerprint: 1,
    issuedAt: 1,
    internshipBatchId: 1,
    rosterName: 1,
    rosterInternIds: 1,
    internCount: { $size: "$certificates" },
    issuedCount: { $size: { $filter: { input: "$certificates", cond: { $eq: ["$$this.status", "issued"] } } } },
  } }]);
}

export async function findLegacyCertificateBatch(fingerprint) {
  const file = localFile();
  if (file) return (await localRegistry.read(file)).find((batch) => !batch.internshipBatchId && batch.fingerprint === fingerprint);
  return CertificateBatch.findOne({ fingerprint, internshipBatchId: { $exists: false } }).lean();
}

export async function renameLegacyCertificateBatch(fingerprint, rosterName) {
  const file = localFile();
  if (file) {
    return localRegistry.update(file, (batches) => {
      const batch = batches.find((item) => !item.internshipBatchId && item.fingerprint === fingerprint);
      if (batch) batch.rosterName = rosterName;
      return batch;
    });
  }
  return CertificateBatch.findOneAndUpdate(
    { fingerprint, internshipBatchId: { $exists: false } },
    { $set: { rosterName } },
    { returnDocument: "after" },
  ).lean();
}

export async function listCertificatesForInternshipBatch(internshipBatchId) {
  const file = localFile();
  const batches = file
    ? (await localRegistry.read(file)).filter((batch) => batch.internshipBatchId === internshipBatchId)
    : await CertificateBatch.find({ internshipBatchId }).select({ certificates: 1 }).lean();
  return batches.flatMap(({ certificates }) => certificates);
}
