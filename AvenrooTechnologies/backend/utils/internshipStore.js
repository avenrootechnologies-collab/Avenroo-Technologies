import InternshipBatch from "../models/InternshipBatch.js";
import { createLocalRegistry, localCertificateFile } from "./localRegistry.js";

const localRegistry = createLocalRegistry();
const localFile = () => {
  const certificateFile = localCertificateFile();
  return certificateFile && `${certificateFile}.intern-batches.json`;
};

export async function listInternshipBatches() {
  const file = localFile();
  if (file) {
    return (await localRegistry.read(file)).map(({ _id, name, createdAt, interns }) => ({
      _id, name, createdAt, internIds: interns.map(({ id }) => id),
    }));
  }
  return InternshipBatch.aggregate([{ $project: { name: 1, createdAt: 1, internIds: "$interns.id" } }]);
}

export async function createInternshipBatch(batch) {
  const file = localFile();
  if (file) {
    return localRegistry.update(file, (batches) => {
      batches.push(batch);
      return batch;
    });
  }
  return (await InternshipBatch.create(batch)).toObject();
}

export async function findInternshipBatch(id) {
  const file = localFile();
  if (file) return (await localRegistry.read(file)).find(({ _id }) => _id === id);
  return InternshipBatch.findById(id).lean();
}

export async function renameInternshipBatch(id, name) {
  const file = localFile();
  if (file) {
    return localRegistry.update(file, (batches) => {
      const batch = batches.find(({ _id }) => _id === id);
      if (batch) batch.name = name;
      return batch;
    });
  }
  return InternshipBatch.findByIdAndUpdate(id, { $set: { name } }, { returnDocument: "after" }).lean();
}

export async function replaceInternshipRoster(id, revision, interns) {
  const file = localFile();
  if (file) {
    return localRegistry.update(file, (batches) => {
      const batch = batches.find((item) => item._id === id && item.revision === revision);
      if (batch) {
        batch.interns = interns;
        batch.revision += 1;
      }
      return batch;
    });
  }
  return InternshipBatch.findOneAndUpdate(
    { _id: id, revision },
    { $set: { interns }, $inc: { revision: 1 } },
    { returnDocument: "after" },
  ).lean();
}
