import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const localCertificateFile = () =>
  process.env.NODE_ENV !== "production" && process.env.LOCAL_CERTIFICATES_FILE;

export function createLocalRegistry() {
  let pendingWrite = Promise.resolve();

  async function read(file) {
    try {
      const records = JSON.parse(await readFile(file, "utf8"));
      if (!Array.isArray(records)) throw new Error("Invalid local registry.");
      return records;
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  }

  function update(file, modify) {
    const result = pendingWrite.then(async () => {
      const records = await read(file);
      const value = modify(records);
      if (!value) return value;
      await mkdir(path.dirname(file), { recursive: true });
      const tempFile = `${file}.${randomUUID()}.tmp`;
      try {
        await writeFile(tempFile, JSON.stringify(records), { mode: 0o600, flag: "wx" });
        await rename(tempFile, file);
      } finally {
        await rm(tempFile, { force: true });
      }
      return value;
    });
    pendingWrite = result.catch(() => {});
    return result;
  }

  return { read, update };
}
