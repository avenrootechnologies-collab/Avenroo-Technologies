import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import express from "express";
import { getAdminCertificate, issueCertificates, revokeCertificate } from "../controllers/certificateController.js";
import certificateRoutes from "../routes/certificateRoutes.js";

test("certificate issuance, private name matching, retries, and revocation", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "avenroo-certificate-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const originalEnv = process.env;
  process.env = {
    ...originalEnv,
    NODE_ENV: "test",
    LOCAL_CERTIFICATES_FILE: path.join(directory, "issued.json"),
    CERTIFICATE_VERIFICATION_ORIGIN: "http://127.0.0.1:4173",
  };
  t.after(() => { process.env = originalEnv; });

  const app = express();
  app.use(express.json());
  app.use("/api/certificates", certificateRoutes);
  app.use("/api/admin", (req, res, next) => {
    if (req.get("x-test-admin") !== "yes") return res.sendStatus(401);
    req.adminUser = { _id: "test-admin" };
    return next();
  });
  app.post("/api/admin/certificates", issueCertificates);
  app.get("/api/admin/certificates/:id", getAdminCertificate);
  app.patch("/api/admin/certificates/:id", revokeCertificate);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, "listening");

  const request = (pathname, { method = "GET", body, admin } = {}) =>
    fetch(`http://127.0.0.1:${server.address().port}${pathname}`, {
      method,
      headers: { "Content-Type": "application/json", ...(admin && { "x-test-admin": "yes" }) },
      body: body && JSON.stringify(body),
    });
  const issue = (body, admin = true) => request("/api/admin/certificates", { method: "POST", body, admin });
  const batchId = randomUUID();
  const row = {
    recipientName: "Sample Intern",
    program: "Software Development",
    startDate: "2025-01-10",
    endDate: "2025-02-10",
    issueDate: "2025-02-14",
    duration: "1 month",
  };
  const payload = { batchId, certificates: [row] };

  assert.equal((await issue(payload, false)).status, 401);
  assert.equal((await issue({ batchId, certificates: [{ ...row, endDate: "2025-02-31" }] })).status, 400);
  assert.equal((await issue({ batchId, certificates: [row, row] })).status, 400);
  const responses = await Promise.all([issue(payload), issue({ ...payload, batchId: randomUUID() })]);
  assert.deepEqual(responses.map(({ status }) => status), [200, 200]);
  const [issued, duplicate] = await Promise.all(responses.map((response) => response.json()));
  const [certificate] = issued.certificates;
  assert.deepEqual(duplicate, issued);
  assert.match(certificate.id, /^AVT-INT-2025-[A-F0-9]{24}$/);
  assert.equal(certificate.verificationUrl, `http://127.0.0.1:4173/verify-certificate/${certificate.id}`);
  assert.equal((await issue({ batchId, certificates: [{ ...row, program: "Another Program" }] })).status, 409);

  const publicPath = `/api/certificates/${certificate.id}`;
  const adminPath = `/api/admin/certificates/${certificate.id}`;
  const publicResponse = await request(publicPath);
  assert.equal(publicResponse.headers.get("cache-control"), "no-store");
  const publicCertificate = (await publicResponse.json()).certificate;
  assert.deepEqual(publicCertificate, {
    id: certificate.id,
    issuer: "Avenroo Technologies",
    program: row.program,
    startDate: row.startDate,
    endDate: row.endDate,
    issueDate: row.issueDate,
    duration: row.duration,
    status: "issued",
  });
  assert.equal((await request("/api/certificates/invalid")).status, 404);
  const match = (recipientName) => request(`${publicPath}/verify`, { method: "POST", body: { recipientName } });
  assert.deepEqual(await match(" sample   intern ").then((response) => response.json()), { matches: true });
  assert.deepEqual(await match("A different name").then((response) => response.json()), { matches: false });
  assert.deepEqual(await request(adminPath, { admin: true }).then((response) => response.json()), { certificate });
  const revoked = await request(adminPath, { method: "PATCH", body: { status: "revoked" }, admin: true });
  assert.equal((await revoked.json()).certificate.status, "revoked");
  assert.equal((await request(publicPath).then((response) => response.json())).certificate.status, "revoked");
  assert.equal((await match(row.recipientName)).status, 410);
  assert.equal((await issue(payload).then((response) => response.json())).certificates[0].status, "revoked");
});
