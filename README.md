# Avenroo Technologies

React/Vite frontend and Express API for Avenroo Technologies. Contact and student enquiry forms submit to the Express API, which stores submissions in MongoDB and sends email notifications when SMTP is configured.

The private operations panel is available at `/admin`. It supports verified email/password accounts, invitation-based team registration, enquiry status tracking, service listing controls, portfolio and client-review management, an editable contact sheet with Excel-compatible CSV import/export, offer letter and certificate generation from Excel uploads, email campaigns for opted-in contacts, and API/mail status.

The public portfolio reads its content from `GET /api/portfolio`. Administrators can edit the saved content from the Portfolio section in `/admin`; the protected `GET /api/admin/portfolio` and `PUT /api/admin/portfolio` endpoints use the verified admin session and store one portfolio document in MongoDB. Projects can be ordered, published, or archived; client reviews remain private drafts until marked approved and published.

## Project layout

- Frontend: `AvenrooTechnologies/frontend`
- Backend: `AvenrooTechnologies/backend`
- Render Blueprint: `render.yaml`

## Local development

1. Install the backend dependencies and start the API:

   ```powershell
   cd AvenrooTechnologies/backend
   npm ci
   npm run dev
   ```

2. In a second terminal, install the frontend dependencies and start Vite:

   ```powershell
   cd AvenrooTechnologies/frontend
   npm ci
   npm run dev
   ```

Vite proxies `/api` to `http://localhost:5000`. Copy each `.env.example` to `.env` and set the local MongoDB and mail configuration as needed. Never commit `.env` files.

## Deployment

- **Vercel frontend root:** `AvenrooTechnologies/frontend`
- **Render API:** create from the root `render.yaml`; it uses `AvenrooTechnologies/backend` as its root directory and serves `/api/*` only.
- **Vercel frontend root:** `AvenrooTechnologies/frontend`; its `/api/*` rewrite proxies requests to the Render service on the same site origin.
- **Render environment:** set `MONGO_URI` to the Atlas application user's connection string. Configure SMTP credentials for account verification mail from `avenrootechnologies@gmail.com`; keep the public contact inbox configured separately as needed. The Blueprint sets the official site URL and allowed origin.

The first owner account must register as `avenrootechnologies@gmail.com` and confirm the link delivered to that inbox. Afterward, an admin can invite teammates from the Team access tab; each invited user must set a password and verify their own email. Authenticated routes use an HttpOnly server session cookie. Bulk campaign delivery also requires working SMTP credentials; the sender address is set to `avenrootechnologies@gmail.com` in the Blueprint.

See [CONTACT_FORM_SETUP.md](CONTACT_FORM_SETUP.md) for the form flow and deployment settings.

## Internship certificate verification

In **Admin → Intern batches**, create a named batch and add each intern’s name, program, and dates. Open the saved roster in Letter Studio when the interns are ready for certificate issuance. Issuance attaches a certificate ID and live verification status to each roster entry. Previous spreadsheet issuances appear as existing batches and can be renamed without reissuing their certificates. The database stores roster and certificate records, while PDF files and signature images stay on the administrator’s device.

In **Admin → Letter studio → Certificates**, import recipient names, programs, and internship start and end dates. Review the draft, upload the authorized signature, confirm completion, and issue the batch. Each issued certificate includes its server-assigned ID and a QR code. Keep the signed PDF with the issuance records. Use **Manage an issued certificate** to look up an ID, reprint with the appropriate signatures, or revoke an incorrect certificate.

Production QR codes open `https://avenroo.in/verify-certificate/<ID>`. The Vercel frontend serves this route and forwards verification API calls to Render. The API requires durable MongoDB storage in production. The Render `MONGO_URI` account must be able to read and write the `internshipbatches` and `certificatebatches` collections and create their indexes. Include both collections in backups. The public lookup displays internship details and status. Verifiers can check the name printed on the certificate without the registry displaying it publicly.

After deploying both services, issue an authorized test certificate, save it as PDF, scan its QR code from another device, and check the name and details. Revoke that test certificate and confirm that its public verification page reports the change. Local preview IDs and QR links work only with the local registry.
