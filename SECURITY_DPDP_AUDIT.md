# Website security and DPDP readiness audit

**Project:** Avenroo Technologies website and Express API

**Audit date:** 9 December 2026
**Scope:** Source in `AvenrooTechnologies/frontend` and `AvenrooTechnologies/backend`, deployment configuration visible in the repository, dependency lockfiles, and non-invasive public HTTP checks.

## Executive summary

The code has several sound controls already: HTTPS deployment, a restrictive Content Security Policy, protected admin APIs, rate limits, hashed admin passwords and session tokens, and request logging that avoids form contents. The dependency audit initially found six advisories, including two critical findings. Lockfile updates removed those advisories.

The main compliance gaps were the absence of a published privacy notice, missing consent evidence on public forms, no defined retention for new enquiry records, and analytics starting without an explicit choice. This audit adds those controls for new website enquiries and makes analytics opt-in.

This is a source and configuration review, not a penetration test, legal opinion, certification, or review of the live database and hosting accounts. Full DPDP readiness still needs the operational actions below. Do not describe the site as legally certified or fully compliant based only on these changes.

## Findings and changes

| Finding | Initial risk | Change or current status |
| --- | --- | --- |
| MongoDB Node driver advisories flowed through Mongoose; React Router, `cross-spawn`, and `minimatch` also had published advisories. | Critical / high | Updated backend and frontend lockfiles with `npm audit fix`. Full audits must remain clean after future dependency updates. |
| Public contact and student forms had no linked privacy notice or evidence that the person agreed to the stated response purpose. | High | Added `/privacy`, required form acknowledgements, API-side enforcement, and server-recorded notice version/time. |
| Public forms could be submitted without an age statement. | High | Added an 18+ self-attestation; the API rejects submissions without it. This is not verified age or parental consent. Do not accept under-18 submissions until a verified guardian-consent flow is approved and implemented. |
| New enquiries had no expiry date. | High | New database enquiries expire after 12 months; changing an enquiry status restarts that period. The local development file store also drops expired entries when it is read. Existing database/file entries without an expiry date are not backfilled or deleted by this change. |
| Vercel Web Analytics started on every page without an explicit choice. | Medium | Analytics now stays off until accepted, can be rejected or changed from the footer, and is not loaded on `/admin`. The preference is stored in browser local storage. |
| Privacy requests had no published channel or enquiry deletion action in the admin panel. | Medium | The privacy notice publishes `connect@avenroo.in`, explains what identifiers to include, and states a 90-day grievance response window. An authenticated, Origin-checked admin action can delete the primary enquiry record; requests are still handled manually by email, and other copies require separate deletion. |
| Campaign recipients are selected from an operations-sheet boolean. | Medium | Existing send logic limits campaigns to entries marked opted in and sends one message per recipient. It does not record the original consent evidence/source or provide a one-click unsubscribe. See required actions. |

## Data flow inventory

| Data | Purpose and path | Storage or recipient |
| --- | --- | --- |
| Contact form: name, email, optional phone, service, timeline, budget, preferred reply, message, consent/version/time, expiry | Reply to a project enquiry; notification and confirmation email | MongoDB `Contact` collection and configured team/user email inboxes; local JSON in development, or only if a production fallback is explicitly enabled |
| Student form: name, email, optional phone, course, college, portfolio/LinkedIn, skills and message, age/consent statements | Reply to a student or internship enquiry | Same `Contact` collection and email path; no dedicated student database |
| Admin account: name, email, role, password hash, verification/session/invitation data | Provide restricted operations access | MongoDB admin models; SMTP sends invitations and verification links |
| Operations sheet: name, email, company, status, notes, marketing-consent flag | Contact management and selecting campaign recipients | MongoDB `OperationsSheet` or development JSON; imports/exports can create administrator-controlled spreadsheet copies |
| Campaign: subject, body, send counts and status | Send and review opted-in email campaigns | MongoDB `Campaign`; message content is sent by SMTP to recipients one at a time |
| Operational metadata: request ID, method, path, status, timing, user agent, origin | Operate and secure the API | Application/hosting logs; retention and access are controlled partly by provider settings |
| Page views after opt-in: page/referrer/device/browser/approximate location | Aggregate site usage | Vercel Web Analytics |
| Typefaces and selected portfolio images | Render public pages | Browser requests to Google Fonts and Unsplash |

## Existing security controls observed

- Vercel serves the site over HTTPS with HSTS, CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and a restrictive Permissions Policy.
- Express uses Helmet, disables `X-Powered-By`, limits JSON request bodies to 1 MB, and uses an explicit production origin allowlist.
- Admin and authentication writes require a trusted Origin. Admin routes also require an active verified account and database-backed session.
- Admin passwords use salted PBKDF2-SHA-256 with 600,000 iterations. Session and invitation tokens are random; stored session/invitation tokens are hashed. Production session cookies are Secure, HttpOnly, SameSite=Lax, and use the `__Host-` prefix.
- Global, form, admin, and authentication rate limits are configured. Production limits use MongoDB storage where available; the shared-store failure behavior differs by limiter and should remain monitored.
- Request logs include operational metadata such as route, status, user agent, and origin. Contact log events record limited validation metadata rather than form bodies. Review host-level logs separately because their retention and IP handling are not configured in this repository.
- Contact emails, spreadsheet imports/exports, campaign records, admin accounts, and document-generation workflows create copies outside the contact collection. Those copies do not all share the new enquiry expiry rule.

## Public deployment checks

Read-only GET requests on 9 December 2026 returned HTTP 200 for `avenroo.in`, `www.avenroo.in`, and `avenroo-technologies.vercel.app`. `avenroo.in` redirected to `www.avenroo.in`. All three responses included HSTS (`max-age=63072000; includeSubDomains`), CSP, `X-Frame-Options: DENY`, `nosniff`, and `strict-origin-when-cross-origin`.

The first Render API `/api/health` request exceeded the 20-second check timeout. A later 45-second retry, after the service warmed up, returned HTTP 200 with `status: ok`. The initial timeout alone does not establish that the API was unhealthy. No form submissions, login attempts, payload fuzzing, or exploit probes were sent to production.

The warmed API health request returned HTTP 200 with `status: ok` and no database or mail configuration details. Its response also included HSTS (one year), CSP, `nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, Permissions Policy, and `Cache-Control: no-store`.

## DPDP readiness and remaining owner actions

The Act and Rules have staggered commencement dates. The November 2025 notification puts sections 3–17, including the main notice, consent, security, child-data, and individual-rights duties, into force 18 months after publication (13 May 2027). Section 6(9) and section 27(1)(d) have a one-year date (13 November 2026). Rules 3, 5–16, 22, and 23 also have an 18-month date. Check the current official text again before launch; use the [MeitY commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf), [MeitY DPDP Rules, 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf), and [India Code Act text](https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf).

Before claiming compliance or enabling under-18 enrolment, the business owner should:

1. Confirm the legal entity that operates the site, its full postal/contact details, and the named person responsible for privacy questions and grievances. The current notice uses the public brand, Gurugram location, and general inbox found in the repo.
2. Approve the purpose-by-purpose processing inventory and retention schedule. Review existing database/file enquiries, mailbox copies, operations sheets, campaign history, exports, generated documents, and backups. This code does not migrate or erase existing records.
3. Record which staff can access each data store and exports, review access regularly, and define secure deletion for spreadsheets, mailbox copies, campaign lists, inactive accounts, and backups.
4. Confirm the exact Vercel, Render, MongoDB Atlas, and SMTP account regions, their data-processing terms, log/backup retention, access settings, breach contacts, and any permitted international transfers. Google Fonts and Unsplash also receive browser requests for their resources.
5. If marketing campaigns remain enabled, record the source and timestamp of each affirmative marketing opt-in, capture withdrawal, provide an easy unsubscribe route, and remove opted-out addresses from campaign sends. The current `marketingConsent` flag alone is not evidence of consent.
6. Do not collect data about a child through the website form. The 18+ statement is self-attested, not a reliable age check or verifiable parental consent. If the business intends to serve children, implement and review a verified parent/guardian consent flow before collecting their data.
7. Assign a privacy-request owner and a queue/audit record for access, correction, erasure, withdrawal, nomination, and grievances. A published email is a contact path; the code does not automate request verification, access/correction fulfilment, or cross-system deletion. Admin deletion removes only the primary enquiry record.
8. Prepare a breach response process covering containment, evidence preservation, vendor escalation, affected-person communication, and the applicable Data Protection Board notification. The Rules describe notification to affected people without delay and a detailed Board update within 72 hours after awareness; confirm the effective requirements and official submission route before the statutory start date.
9. Review Vercel deployment protection/WAF, Render access, MongoDB network restrictions/backups, SMTP credentials, DNS/TLS renewal, and production alerts directly in their provider consoles; those account settings are not visible in this repository.

The Rules require a clear, independently accessible notice with itemised data and purposes and a means to withdraw consent and exercise rights. They also state a grievance period no longer than 90 days and set security/logging and breach-response duties. See Rules 3, 6–9, and 14 in the official Gazette text linked above. This code adds baseline support but does not by itself satisfy the operational requirements.

## Verification record

This section records local checks run after changes. A clean dependency audit does not cover remote tarballs or every supply-chain risk; the frontend uses SheetJS from a vendor-hosted tarball that should be reviewed separately.

- `npm audit` (backend): clean after lockfile update.
- `npm audit` (frontend): clean after lockfile update.
- `npm run lint` (frontend): passed.
- `npm run build` (frontend): passed.
- Backend `node --check` (changed controller and model): passed.
- Contact API validation smoke check: missing notice consent and missing age attestation both returned 400; no personal data was stored.
- Enquiry deletion smoke check: deleted one synthetic local fixture and verified the temporary store was empty; the temporary file was removed.
- Public Render API `/api/health`: returned HTTP 200 with `status: ok` on retry after the initial cold-start timeout.
- Vercel and custom-domain public page checks: HTTP 200 with expected security headers.
- Automated backend test script: the repository's `test` command is a placeholder and does not run tests.

## Deployment security follow-up

The follow-up reviewed the public website and API over HTTPS, the frontend and API source, and both dependency lockfiles.

| Finding | Remediation |
| --- | --- |
| The founder's signature image was downloadable from the public site and present in public source history. | Removed the image from the current source and frontend build. Letter Studio now requires an authorized signature uploaded for the current session. Existing copies in repository history, deployments, or downloads may still exist. Use fresh artwork for future documents. |
| First-owner registration could set an initial password before the email address was verified. An email link alone could activate that account. | First-owner activation now requires the emailed link and the password from setup. Invited admins continue to confirm with their email link. |
| Public enquiry confirmations repeated the submitter's text in organization-branded mail. | Replaced that text with a fixed acknowledgment and enforced a single valid recipient mailbox for public enquiries, admin mail, and campaigns. Internal enquiry notifications still carry the information staff need to respond. |
| The production mail client could connect without requiring STARTTLS when implicit TLS was disabled. | Require STARTTLS in production for non-implicit connections. The configured SMTP relay must support it. |
| Unexpected exceptions could put submitted values in production logs. Some client request errors were returned as server errors. | Removed exception messages and stacks from production logs and retained appropriate HTTP error statuses. |

Public checks covered the apex, www, Vercel, and Render URLs, TLS and redirects, security headers, API health, and rejection of unauthenticated requests to sensitive routes. Both npm audits reported zero known advisories. Browser checks used synthetic recipients and artwork and covered certificate layout, image validation, printing, and the offer-letter signature. Cloud account permissions, database controls, and live SMTP delivery were outside the checks.
