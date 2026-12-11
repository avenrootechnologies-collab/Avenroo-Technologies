import { Mail, ShieldCheck } from "lucide-react";
import Footer from "../components/Footer";
import Navbar from "../components/Navbar";
import Spotlight from "../components/Spotlight";
import { CONTACT_EMAIL } from "../config/contact";
import { openPrivacyChoices } from "../utils/privacyChoices";

const sections = [
  {
    title: "Information we collect",
    paragraphs: [
      "A project enquiry may include your name, email address, optional phone number, service interest, timeline, budget range, preferred reply method, and the message you send.",
      "A student or internship enquiry may also include your course interest, college or university, portfolio or LinkedIn link, skills, interests, and availability. All website forms are for people aged 18 or older. If you are under 18, ask a parent or guardian to contact us first; do not send a child’s personal information until we have confirmed the appropriate consent process.",
      "The operations panel can hold team account details, contact-list fields (such as name, email, company, notes, and an opt-in status), and campaign records. Administrators may create local spreadsheet or document copies when using import, export, or document tools.",
      "Our hosting and security services may log technical details such as request time, page or API path, browser, and network address. We do not intentionally put form messages, email addresses, or phone numbers in application request logs.",
    ],
  },
  {
    title: "Why we use it",
    paragraphs: [
      "We use information submitted through a form to understand and reply to that enquiry, follow up using your chosen contact method, and administer a student or internship application. We use team account information to secure and operate the private admin panel.",
      "Email campaigns are sent only to contact-list entries marked as opted in. You can ask us to stop campaign messages at any time. Do not include information in a form that is not needed for your request.",
    ],
  },
  {
    title: "Internship certificate verification",
    paragraphs: [
      "Avenroo keeps private internship rosters with intern names, programs, dates, and duration. Authorized administrators can manage rosters and associate them with issued certificates.",
      "When Avenroo issues a certificate, we record the recipient’s name, internship program and dates, duration, issue date, certificate ID, and status. Anyone with the ID can check the internship details and status. The page does not display the recipient’s name. It checks whether a name entered by the verifier matches the issued record.",
      "We keep certificate records to support verification, corrections, and revocations. Contact us using the privacy request process below if you need to correct your record or ask about its retention.",
    ],
  },
  {
    title: "Consent and optional analytics",
    paragraphs: [
      "Before a form is submitted, it asks you to read this notice and agree that Avenroo may use the details you provide to respond. The server records the notice version and the time of your choice. This form consent does not sign you up for marketing campaigns.",
      "Optional Vercel page analytics stay off unless you choose Allow analytics. You can reject analytics or change your choice using Privacy choices in the footer. The site stores that preference in your browser. Rejecting analytics does not block the forms or other site features.",
    ],
  },
  {
    title: "Who may process the information",
    paragraphs: [
      "Form submissions are stored by the API and database providers configured for this site and are sent to our team email inbox so we can respond. Vercel provides website hosting and optional analytics; Render hosts the API; MongoDB Atlas is the configured database service; and an SMTP email provider sends notifications and replies.",
      "The website also loads typefaces from Google Fonts and some portfolio images from Unsplash. When your browser requests those resources, those providers may receive technical connection details. Vendor account settings determine the processing regions and retention controls; contact us if you need more information about the current configuration.",
    ],
  },
  {
    title: "How long we keep enquiries",
    paragraphs: [
      "We keep new website enquiries for up to 12 months after the most recent recorded activity, then remove them unless a legal obligation or an active matter requires longer. Updating an enquiry status restarts that period. The database expiry rule applies to new submissions; older entries do not have expiry dates and must be reviewed separately.",
      "Email copies, imported contact lists, campaign history, and files downloaded by an administrator can exist separately from the enquiry database. We are aligning their retention and deletion procedures with this schedule; if you ask us to erase your information, we will review the copies we control as well as the main record.",
    ],
  },
  {
    title: "Your choices and requests",
    paragraphs: [
      "You can ask whether we hold your personal data, request access or correction, ask us to erase it, withdraw consent, nominate another person to exercise your rights where applicable, or raise a privacy grievance. Email connect@avenroo.in with the subject “Privacy request” and include the email address you used and enough detail to identify the interaction. We may ask a reasonable follow-up question to verify the request before changing or sharing information. Please do not email passwords or identity documents unless we specifically explain why they are needed.",
      "We will acknowledge privacy requests and route them to the person responsible for this inbox. We will respond to grievances within 90 days and explain if a legal or operational reason prevents a requested deletion. After using our grievance process, check the Data Protection Board of India’s official website for the current complaint route.",
    ],
  },
  {
    title: "Security",
    paragraphs: [
      "We use HTTPS, restricted admin access, password hashing, protected session cookies, request limits, input validation, and security headers. These controls reduce risk but cannot guarantee that every system or third-party service is free from security incidents.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="page-shell relative overflow-x-clip">
      <Spotlight />
      <Navbar />
      <main className="relative z-10 px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <article className="surface-panel mx-auto max-w-5xl rounded-[30px] p-6 sm:rounded-[38px] sm:p-10 lg:p-14">
          <p className="eyebrow">Privacy and data</p>
          <h1 className="display-font mt-4 text-4xl leading-tight text-[var(--text-strong)] sm:text-5xl">
            Privacy Notice
          </h1>
          <p className="mt-4 text-sm text-[var(--text-soft)]">Last updated: 9 December 2026</p>
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-mint-500/20 bg-mint-500/8 p-4 text-sm leading-6 text-[var(--text-body)]">
            <ShieldCheck className="mt-0.5 shrink-0 text-mint-500" size={18} aria-hidden="true" />
            <p>Avenroo Technologies uses information submitted on this site to respond to enquiries and operate the services you request. This notice explains the information involved and how to contact us about it.</p>
          </div>

          <div className="mt-10 space-y-9">
            <section>
              <h2 className="display-font text-2xl text-[var(--text-strong)]">Who is responsible</h2>
              <p className="mt-3 text-sm leading-7 text-[var(--text-body)]">
                Avenroo Technologies operates this website from Gurugram, Haryana, India. For
                privacy questions or requests, contact{" "}
                <a className="font-semibold underline underline-offset-2" href={`mailto:${CONTACT_EMAIL}?subject=Privacy%20request`}>
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </section>
            {sections.map((section) => (
              <section key={section.title}>
                <h2 className="display-font text-2xl text-[var(--text-strong)]">{section.title}</h2>
                <div className="mt-3 space-y-3 text-sm leading-7 text-[var(--text-body)]">
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                </div>
              </section>
            ))}
            <p className="text-sm leading-7 text-[var(--text-body)]">
              Data Protection Board of India: <a href="https://dpbi.gov.in" target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">dpbi.gov.in</a>.
            </p>
          </div>

          <div className="mt-10 flex flex-col gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-strong)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-[var(--text-strong)]">Need to make a privacy request?</h2>
              <p className="mt-1 text-sm leading-6 text-[var(--text-body)]">Email the address used for privacy requests and we will verify and route it.</p>
            </div>
            <a href={`mailto:${CONTACT_EMAIL}?subject=Privacy%20request`} className="brand-button inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold">
              <Mail size={16} aria-hidden="true" />
              Email privacy request
            </a>
          </div>

          <button type="button" onClick={openPrivacyChoices} className="secondary-button mt-5 min-h-11 rounded-full px-5 py-3 text-sm font-semibold">
            Manage analytics choice
          </button>
        </article>
      </main>
      <Footer />
    </div>
  );
}
