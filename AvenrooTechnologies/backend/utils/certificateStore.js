import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import CertificateBatch from "../models/CertificateBatch.js";
import { isDatabaseReady } from "../config/db.js";

let localWrite = Promise.resolve();

const localFile = () =>
  process.env.NODE_ENV !== "production" && process.env.LOCAL_CERTIFICATES_FILE;

export const canAccessCertificateStore = () => Boolean(localFile()) || isDatabaseReady();

async function readLocalBatches(file) {
  try {
    const batches = JSON.parse(await readFile(file, "utf8"));
    if (!Array.isArray(batches)) throw new Error("Invalid local certificate store.");
    return batches;
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function updateLocalBatches(file, update) {
  const result = localWrite.then(async () => {
    const batches = await readLocalBatches(file);
    const value = update(batches);
    if (!value) return value;
    await mkdir(path.dirname(file), { recursive: true });
    const tempFile = `${file}.${randomUUID()}.tmp`;
    try {
      await writeFile(tempFile, JSON.stringify(batches), { mode: 0o600, flag: "wx" });
      await rename(tempFile, file);
    } finally {
      await rm(tempFile, { force: true });
    }
    return value;
  });
  localWrite = result.catch(() => {});
  return result;
}

export async function issueCertificateBatch({ batchId, batch }) {
  const file = localFile();
  if (file) {
    return updateLocalBatches(file, (batches) => {
      const existing = batches.find(({ requestIds }) => requestIds.includes(batchId))
        || batches.find(({ fingerprint }) => fingerprint === batch.fingerprint);
      if (existing) {
        if (existing.fingerprint !== batch.fingerprint) return null;
        if (!existing.requestIds.includes(batchId)) existing.requestIds.push(batchId);
        return existing;
      }
      batches.push(batch);
      return batch;
    });
  }

  await CertificateBatch.init();
  // One document is the atomic record for an entire batch.
  try {
    return await CertificateBatch.findOneAndUpdate(
      { fingerprint: batch.fingerprint },
      { $setOnInsert: {
        certificates: batch.certificates,
        issuedAt: batch.issuedAt,
        issuedBy: batch.issuedBy,
      }, $addToSet: { requestIds: batchId } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: false },
    ).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    const existing = await CertificateBatch.findOne({ requestIds: batchId }).lean();
    if (existing) return existing.fingerprint === batch.fingerprint ? existing : null;
    // Concurrent upserts of the same fingerprint can race on insertion.
    if (!error.keyPattern?.fingerprint) throw error;
    try {
      return await CertificateBatch.findOneAndUpdate(
        { fingerprint: batch.fingerprint },
        { $addToSet: { requestIds: batchId } },
        { returnDocument: "after" },
      ).lean();
    } catch (retryError) {
      if (retryError.code === 11000 && retryError.keyPattern?.requestIds) return null;
      throw retryError;
    }
  }
}

export async function findCertificate(id) {
  const file = localFile();
  if (file) {
    const batches = await readLocalBatches(file);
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
    return updateLocalBatches(file, (batches) => {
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
