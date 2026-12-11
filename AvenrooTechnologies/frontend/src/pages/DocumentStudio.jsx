import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Award, Download, Eye, FileSpreadsheet, FileText, Printer, Search, ShieldCheck, Upload, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import API from "../api/axios";
import BrandLogo from "../components/BrandLogo";
import { CONTACT_EMAIL } from "../config/contact";
import { prepareDocumentImage } from "../utils/documentImage";
import "./DocumentStudio.css";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_DOCUMENTS = 200;
const CERTIFICATE_ISSUER = "Avenroo Technologies";
const aliases = {
  name: ["employeename", "name", "fullname"],
  designation: ["designation", "jobtitle", "position", "role", "jobrole"],
  department: ["department", "team", "division"],
  engagementType: ["engagementtype", "employmenttype", "engagement"],
  joiningDate: ["joiningdate", "startdate", "employmentstartdate", "dateofjoining"],
  salary: ["salary", "ctc", "compensation", "annualsalary", "pay"],
  location: ["location", "worklocation", "city", "office"],
  noticePeriod: ["noticeperiod", "notice"],
  program: ["program", "course", "internship", "training", "achievement", "certification"],
  duration: ["duration", "programduration", "internshipduration", "courseperiod"],
  startDate: ["startdate", "internshipstartdate", "programstartdate"],
  endDate: ["enddate", "internshipenddate", "programenddate"],
  issueDate: ["issuedate", "date", "completiondate", "certificatedate", "dateofissue"],
};

const normalizeHeader = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const cleanValue = (value) => String(value ?? "").trim();
const engagementCategory = (value) => {
  if (/unpaid[\s-]*intern/i.test(value)) return "unpaid-internship";
  if (/paid[\s-]*intern/i.test(value)) return "paid-internship";
  if (/unpaid/i.test(value)) return "unpaid";
  if (/paid/i.test(value)) return "paid";
  if (/part[\s-]*time/i.test(value)) return "part-time";
  if (/full[\s-]*time/i.test(value)) return "full-time";
  return "";
};

function todayInputValue() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

const certificateToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());

function formatDate(value) {
  const text = cleanValue(value);
  if (!text) return "";

  const isoDate = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const indianDate = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  let date;
  if (isoDate) date = new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));
  else if (indianDate) date = new Date(Number(indianDate[3]), Number(indianDate[2]) - 1, Number(indianDate[1]));
  else date = new Date(text);

  return Number.isNaN(date.getTime())
    ? text
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

function certificateDate(value) {
  const text = cleanValue(value);
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const indian = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!iso && !indian) return "";
  const [year, month, day] = iso ? iso.slice(1) : [indian[3], indian[2], indian[1]];
  const normalized = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = new Date(normalized);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === normalized ? normalized : "";
}

function certificateDetails(person, settings) {
  return {
    recipientName: person.name,
    program: person.program || cleanValue(settings.defaultProgram),
    startDate: certificateDate(person.startDate || person.joiningDate),
    endDate: certificateDate(person.endDate),
    issueDate: certificateDate(person.issueDate || settings.issueDate),
    duration: person.duration,
  };
}

async function downloadTemplate(templatePolicy) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const columns = templatePolicy.spreadsheetColumns;
  const headers = columns.map((column) => column.label);
  const worksheet = XLSX.utils.aoa_to_sheet([headers]);
  worksheet["!cols"] = columns.map(({ width }) => ({ wch: width }));
  XLSX.utils.book_append_sheet(workbook, worksheet, "People");
  const engagementTypes = templatePolicy.offer.engagementTypes.join(", ");
  const engagementTypeColumn = columns.find(({ key }) => key === "engagementType");
  const engagementTypeIsOptional = engagementTypeColumn?.optionalFor?.includes("offer") ?? true;
  const salaryIsOptional = templatePolicy.offer.salaryIsOptional;
  const instructions = XLSX.utils.aoa_to_sheet([
    ["Avenroo Letter Studio - input guide"],
    ["Enter one real employee or certificate recipient per row. The People sheet contains only the approved document fields."],
    [`Engagement Type is ${engagementTypeIsOptional ? "optional" : "required"}. Suggested values: ${engagementTypes}.`],
    [`Salary is ${salaryIsOptional ? "optional" : "required"}. If the Engagement Type is unpaid, leave Salary blank; unpaid terms will be stated in the letter.`],
    ["An empty Salary cell does not automatically mean unpaid. Use Engagement Type when you need to state full-time, part-time, paid, or unpaid status."],
    ["For offer letters, provide Designation, Joining Date, and Location. Salary, Department, Program, Duration, and Notice Period may be left blank when not applicable."],
    ["For internship certificates, provide Program, Start Date, and End Date. Use YYYY-MM-DD. The studio assigns the certificate ID at issuance."],
    ["Enter the exact registered employer, verified office address, authorized signatory, and company contact email in Document setup."],
    ["The workbook is processed in your browser. Issuing certificates saves only the recipient name, program, dates, and duration to the verification registry."],
  ]);
  instructions["!cols"] = [{ wch: 130 }];
  XLSX.utils.book_append_sheet(workbook, instructions, "Instructions");
  XLSX.writeFile(workbook, "avenroo-letter-studio-template.xlsx");
}

function getDocumentRows(table) {
  if (!table.length) throw new Error("The first worksheet is empty.");
  const headers = table[0].map(normalizeHeader);
  const columns = Object.fromEntries(
    Object.entries(aliases).map(([field, options]) => [field, headers.findIndex((header) => options.includes(header))]),
  );
  if (columns.name < 0) {
    throw new Error("Add an Employee Name column to the first row.");
  }

  const records = table.slice(1).filter((row) => row.some((cell) => cleanValue(cell)));
  if (records.length > MAX_DOCUMENTS) {
    throw new Error(`This sheet has more than ${MAX_DOCUMENTS} non-empty rows. Split it into smaller batches.`);
  }

  let skippedRows = 0;
  const people = records.flatMap((row, index) => {
    const person = Object.fromEntries(Object.keys(aliases).map((field) => [
      field,
      columns[field] < 0 ? "" : cleanValue(row[columns[field]]),
    ]));
    if (!person.name) {
      skippedRows += 1;
      return [];
    }
    return [{ ...person, sourceRow: index + 2 }];
  });

  if (!people.length) throw new Error("No named people were found. Check that the sheet has names below its header row.");
  return { people, skippedRows };
}

function DocumentImageField({ label, image, description, onChange, onRemove }) {
  return (
    <div className="document-image-field">
      <div className="document-image-detail">
        {image?.url && <img src={image.url} alt="" />}
        <div>
          <strong>{label}</strong>
          <small>{image?.name || description}</small>
        </div>
      </div>
      <div className="document-image-actions">
        <label className="admin-secondary-button document-upload-button">
          <Upload size={14} aria-hidden="true" /> {image?.loading ? "Reading…" : image?.url ? "Replace" : "Upload"}
          <input
            aria-label={`Upload ${label}`}
            type="file"
            accept=".png,.jpg,.jpeg,image/png,image/jpeg"
            disabled={image?.loading}
            onChange={onChange}
          />
        </label>
        {(image?.url || image?.error) && <button type="button" className="admin-text-button" onClick={onRemove} aria-label={`Clear ${label}`}>Clear</button>}
      </div>
      {image?.error && <p className="document-image-error" role="alert">{image.error}</p>}
    </div>
  );
}

function DocumentPage({ person, type, settings, templatePolicy, images, certificate }) {
  const issueDate = formatDate(person.issueDate) || formatDate(settings.issueDate) || "";
  const designation = person.designation || settings.defaultDesignation || "";
  const program = person.program || settings.defaultProgram || "";
  const fieldLabels = templatePolicy?.offer?.fieldLabels;
  const signatureSrc = images.signature?.url;

  if (type === "certificate") {
    const details = certificate || certificateDetails(person, settings);
    const verificationUrl = certificate?.status === "issued" ? certificate.verificationUrl : "";
    return (
      <article className="generated-document generated-document--certificate">
        <div className="certificate-frame">
          <header className="document-letterhead">
            <BrandLogo />
            {!verificationUrl && <span className="certificate-draft">{certificate ? "Revoked" : "Draft preview"}</span>}
          </header>
          <div className="certificate-content">
            <h2>Certificate of<br />Internship Completion</h2>
            <p className="certificate-presented">{CERTIFICATE_ISSUER} certifies that</p>
            <p className="certificate-recipient">{details.recipientName}</p>
            <span className="certificate-rule" />
            <p className="certificate-copy">
              successfully completed the internship in <strong>{details.program || "the program"}</strong>
              {details.startDate && details.endDate && <> from <strong>{formatDate(details.startDate)}</strong> to <strong>{formatDate(details.endDate)}</strong></>}
              {details.duration && <> ({details.duration})</>}.
            </p>
            <div className="certificate-meta">
              <div><span>DATE OF ISSUE</span><strong>{formatDate(details.issueDate) || "Pending"}</strong></div>
              {certificate && <div><span>CERTIFICATE ID</span><strong>{certificate.id}</strong></div>}
            </div>
            <div className="certificate-signature-row">
              <div className="document-signature document-signature--certificate">
                {signatureSrc && <img className="authorized-signature-image authorized-signature-image--certificate" src={signatureSrc} alt="Primary authorized signature" />}
                <small>{settings.signatoryTitle}</small>
              </div>
              {images.secondarySignature?.url && (
                <div className="document-signature document-signature--certificate">
                  <img className="authorized-signature-image authorized-signature-image--certificate" src={images.secondarySignature.url} alt="Second authorized signature" />
                  <small>{settings.secondarySignatoryTitle}</small>
                </div>
              )}
            </div>
          </div>
          <footer className="certificate-footer">
            {verificationUrl && (
              <div className="certificate-verification">
                <QRCodeSVG value={verificationUrl} size={104} level="M" marginSize={4} title="Scan to verify this certificate" />
                <div><strong>Verify this certificate</strong><a href={verificationUrl} target="_blank" rel="noreferrer">{verificationUrl}</a></div>
              </div>
            )}
            <p>{CERTIFICATE_ISSUER} · {CONTACT_EMAIL}</p>
          </footer>
        </div>
      </article>
    );
  }

  const engagementType = cleanValue(person.engagementType || settings.defaultEngagementType);
  const engagement = engagementCategory(engagementType);
  const isInternship = engagement.endsWith("internship");
  const isUnpaidEngagement = engagement === "unpaid" || engagement === "unpaid-internship";
  const isUnpaidInternship = engagement === "unpaid-internship";
  const unpaidTemplate = templatePolicy?.offer?.unpaidEngagement;
  const labels = fieldLabels || {};
  const offerHeading = isUnpaidInternship ? unpaidTemplate?.heading : engagementType ? `Offer of ${engagementType.toLowerCase()}` : "Offer letter";
  const terms = [
    [labels.designation, designation],
    person.department && [labels.department, person.department],
    engagementType && [labels.engagementType, engagementType],
    [labels.joiningDate, formatDate(person.joiningDate)],
    !isUnpaidEngagement && person.salary && [isInternship ? labels.unpaidSalary : labels.salary, person.salary],
    isUnpaidEngagement && [isInternship ? labels.unpaidSalary : labels.salary, isInternship ? unpaidTemplate?.internshipSalaryValue : unpaidTemplate?.salaryValue],
    person.location && [labels.location, person.location],
    person.program && [labels.program, person.program],
    person.duration && [labels.duration, person.duration],
    person.noticePeriod && [labels.noticePeriod, person.noticePeriod],
  ].filter((entry) => Array.isArray(entry) && entry[0] && entry[1]);

  return (
    <article className="generated-document generated-document--offer">
      <header className="offer-letterhead">
        <div className="offer-brand-block">
          <BrandLogo />
          <div className="offer-brand-contact">
            {settings.legalEmployerName && <strong>{settings.legalEmployerName}</strong>}
            {settings.officeAddress && <span>{settings.officeAddress}</span>}
            <span>{settings.companyName || "Avenroo Technologies"} · avenroo.in · {settings.contactEmail}</span>
          </div>
        </div>
        <div className="offer-document-label"><span>PRIVATE &amp; CONFIDENTIAL</span><strong>OFFER LETTER</strong></div>
      </header>
      <div className="offer-rule" />
      <div className="offer-copy">
        <div className="offer-metadata">
          <div><span>ISSUED</span><strong>{issueDate}</strong></div>
        </div>
        <div className="offer-recipient">
          <span>To</span>
          <strong>{person.name}</strong>
        </div>
        <h2>{offerHeading}</h2>
        <p>Dear {person.name},</p>
        <p>
          We are pleased to offer you {isInternship ? "an internship as" : "the position of"} <strong>{designation}</strong>{person.department ? <> in the <strong>{person.department}</strong> department</> : null} with <strong>{settings.companyName || "Avenroo Technologies"}</strong>. The legal employer or contracting entity is <strong>{settings.legalEmployerName}</strong>.
        </p>
        {isUnpaidEngagement && <p className="offer-unpaid-notice"><strong>{isUnpaidInternship ? unpaidTemplate?.internshipNoStipendHeading : unpaidTemplate?.noStipendHeading}:</strong> {unpaidTemplate?.noStipendStatement} {unpaidTemplate?.reimbursementStatement} {isUnpaidInternship && unpaidTemplate?.futureEmploymentStatement}</p>}
        <h3>Role and engagement details</h3>
        <table className="offer-terms-table"><tbody>{terms.map(([label, value]) => <tr key={label}><th>{label}</th><td>{value}</td></tr>)}</tbody></table>
        {isUnpaidInternship && <p className="offer-responsibilities">{unpaidTemplate?.learningStatement}</p>}
        <h3>Offer and acceptance</h3>
        <p>
          Please review the terms above and sign below to record your acceptance. This offer is based on the details listed and is governed by applicable law. Any change to these terms must be confirmed in writing by the authorized employer representative.
        </p>
        <p className="offer-contact-line">Questions about this offer? Contact <strong>{settings.contactEmail}</strong>.</p>
        <div className="offer-signature-grid">
          <div className="offer-signature-panel">
            <span>For {settings.legalEmployerName}</span>
            {signatureSrc && <img className="authorized-signature-image authorized-signature-image--offer" src={signatureSrc} alt="Authorized signature" />}
            <strong>{settings.signatoryTitle}</strong>
            <small>Date: __________________</small>
          </div>
          <div className="offer-signature-panel">
            <span>Candidate acceptance</span>
            <p>I, {person.name}, accept this offer on the terms stated above.</p>
            <div className="offer-signature-space" />
            <strong>{person.name}</strong>
            <small>Signature and date</small>
          </div>
        </div>
      </div>
      <footer className="offer-footer">{settings.companyName || "Avenroo Technologies"} · {settings.contactEmail} · avenroo.in</footer>
    </article>
  );
}

export default function DocumentStudio({ internBatch, initialCertificateId, onBackToInternBatches }) {
  const fileInputRef = useRef(null);
  const previewDialogRef = useRef(null);
  const printPagesRef = useRef(null);
  const imageRequestsRef = useRef(new Map());
  const imageUrlsRef = useRef(new Map());
  const issueRequestRef = useRef(null);
  const [type, setType] = useState(internBatch || initialCertificateId ? "certificate" : "offer");
  const [people, setPeople] = useState(() => (internBatch?.interns ?? [])
    .filter((intern) => !intern.certificateId)
    .map((intern, index) => ({
      internId: intern.id,
      name: intern.recipientName,
      program: intern.program,
      startDate: intern.startDate,
      endDate: intern.endDate,
      duration: intern.duration,
      sourceRow: index + 1,
    })));
  const [previewIndex, setPreviewIndex] = useState(0);
  const [fileName, setFileName] = useState("");
  const [skippedRows, setSkippedRows] = useState(0);
  const [error, setError] = useState("");
  const [isReading, setIsReading] = useState(false);
  const [templatePolicy, setTemplatePolicy] = useState(null);
  const [templateError, setTemplateError] = useState("");
  const [isLoadingTemplate, setIsLoadingTemplate] = useState(true);
  const [images, setImages] = useState({});
  const [printError, setPrintError] = useState("");
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [completionConfirmed, setCompletionConfirmed] = useState(false);
  const [isIssuing, setIsIssuing] = useState(false);
  const [issuedCertificates, setIssuedCertificates] = useState([]);
  const [issueError, setIssueError] = useState("");
  const [lookupId, setLookupId] = useState(initialCertificateId ?? "");
  const [managedCertificate, setManagedCertificate] = useState(null);
  const [managementError, setManagementError] = useState("");
  const [isManaging, setIsManaging] = useState(Boolean(initialCertificateId));
  const openedFromInternBatches = Boolean(internBatch || initialCertificateId);
  useEffect(() => {
    const requests = imageRequestsRef.current;
    const urls = imageUrlsRef.current;
    return () => {
      requests.clear();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);
  useEffect(() => {
    if (!initialCertificateId) return;
    const controller = new AbortController();
    API.get(`/admin/certificates/${encodeURIComponent(initialCertificateId)}`, { signal: controller.signal })
      .then(({ data }) => {
        setManagedCertificate(data.certificate);
        if (data.certificate.status === "issued") setIssuedCertificates([data.certificate]);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setManagementError(requestError.response?.data?.message || "The certificate record could not be loaded. Try finding the certificate by ID.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsManaging(false);
      });
    return () => controller.abort();
  }, [initialCertificateId]);
  useEffect(() => {
    let isCurrent = true;
    API.get("/admin/document-template")
      .then(({ data }) => {
        if (isCurrent) setTemplatePolicy(data);
      })
      .catch(() => {
        if (isCurrent) setTemplateError("The approved document rules could not be loaded. Refresh the admin page before generating documents.");
      })
      .finally(() => {
        if (isCurrent) setIsLoadingTemplate(false);
      });
    return () => { isCurrent = false; };
  }, []);
  const [settings, setSettings] = useState({
    companyName: "Avenroo Technologies",
    legalEmployerName: "",
    officeAddress: "",
    contactEmail: CONTACT_EMAIL,
    issueDate: todayInputValue(),
    defaultDesignation: "",
    defaultEngagementType: "",
    defaultProgram: "",
    signatoryTitle: "Founder",
    secondarySignatoryTitle: "Co-founder",
    unpaidEngagementConfirmed: false,
  });
  const hasIssuedBatch = type === "certificate" && issuedCertificates.length > 0;
  const documents = useMemo(() => {
    if (hasIssuedBatch) return issuedCertificates.map((certificate) => ({
      person: { name: certificate.recipientName },
      certificate,
      key: certificate.id,
    }));
    return people.map((person) => ({ person, key: `${person.sourceRow}-${person.name}` }));
  }, [hasIssuedBatch, issuedCertificates, people]);
  const previewDocument = documents[previewIndex];
  const hasUnpaidEngagement = people.some((person) => ["unpaid", "unpaid-internship"].includes(engagementCategory(person.engagementType || settings.defaultEngagementType)));
  const printIssues = useMemo(() => {
    const issues = [];
    if (!templatePolicy) return [templateError || "load the approved document rules from the server"];
    const requiredSettings = type === "offer" ? templatePolicy.offer.requiredSettings : templatePolicy.certificate.requiredSettings;
    requiredSettings.forEach(({ key, message, format }) => {
      const certificateSettings = { companyName: CERTIFICATE_ISSUER, contactEmail: CONTACT_EMAIL };
      const value = cleanValue(type === "certificate" ? (certificateSettings[key] ?? settings[key]) : settings[key]);
      if (!value || (format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) issues.push(message);
    });
    if (type === "offer") {
      people.forEach((person) => {
        const missing = [];
        const engagement = cleanValue(person.engagementType || settings.defaultEngagementType);
        const category = engagementCategory(engagement);
        templatePolicy.offer.requiredPersonFields.forEach(({ key, message }) => {
          const value = key === "designation" ? (person.designation || settings.defaultDesignation) : person[key];
          if (!cleanValue(value)) missing.push(message);
        });
        if (engagement && !templatePolicy.offer.engagementTypes.some((item) => normalizeHeader(item) === normalizeHeader(engagement))) missing.push("a supported engagement type or leave Engagement Type blank");
        if (!person.issueDate && !settings.issueDate) missing.push("issue date");
        if (category.endsWith("internship")) templatePolicy.offer.internshipRequiredFields.forEach(({ key, message }) => { if (!cleanValue(person[key])) missing.push(message); });
        if (!templatePolicy.offer.salaryIsOptional && !cleanValue(person.salary) && !["unpaid", "unpaid-internship"].includes(category)) missing.push("salary");
        if (["unpaid", "unpaid-internship"].includes(category) && cleanValue(person.salary)) missing.push("leave Salary blank for an unpaid engagement");
        if (missing.length) issues.push(`row ${person.sourceRow}: ${missing.join(", ")}`);
      });
    } else if (!hasIssuedBatch) {
      people.forEach((person) => {
        const { program, startDate, endDate, issueDate } = certificateDetails(person, settings);
        const label = person.internId ? person.name : `row ${person.sourceRow}`;
        if (!program || !startDate || !endDate || !issueDate) issues.push(`${label}: enter the program and valid start, end, and issue dates`);
        else if (startDate > endDate) issues.push(`${label}: the end date must be on or after the start date`);
        else if (endDate > issueDate) issues.push(`${label}: the issue date must be on or after the end date`);
        else if (issueDate > certificateToday()) issues.push(`${label}: the issue date cannot be in the future`);
      });
    }
    if (type === "offer" && hasUnpaidEngagement && !settings.unpaidEngagementConfirmed) issues.push(templatePolicy.offer.unpaidEngagement.confirmationIssue);
    if (!images.signature?.url) issues.push("add an authorized signature image");
    if (type === "certificate" && images.secondarySignature?.url && !cleanValue(settings.secondarySignatoryTitle)) {
      issues.push("enter a title for the second signatory");
    }
    const activeImages = type === "certificate" ? Object.values(images) : [images.signature];
    if (activeImages.some((image) => image?.loading)) issues.push("wait for the selected images to load");
    if (activeImages.some((image) => image?.error)) issues.push("replace or clear the image with an upload error");
    if (hasIssuedBatch && issuedCertificates.some(({ status }) => status !== "issued")) issues.push("open an active certificate for printing");
    return issues;
  }, [hasIssuedBatch, hasUnpaidEngagement, images, issuedCertificates, people, settings, templateError, templatePolicy, type]);
  const canIssue = Boolean(people.length && completionConfirmed) && printIssues.length === 0 && !hasIssuedBatch;
  const canPrint = Boolean(documents.length) && printIssues.length === 0 && (type === "offer" || hasIssuedBatch);
  const previewTitle = type === "offer" ? "Preview offer letter" : "Preview certificate";

  const openPreview = () => {
    setPreviewIndex(0);
    previewDialogRef.current.showModal();
  };

  const updateSetting = (field, value) => {
    setSettings((current) => ({ ...current, [field]: value }));
    if (field === "issueDate" || field === "defaultProgram") setCompletionConfirmed(false);
  };

  const issueCertificates = async () => {
    if (!canIssue || isIssuing) return;
    const certificates = people.map((person) => ({
      ...certificateDetails(person, settings),
      ...(person.internId && { internId: person.internId }),
    }));
    const payload = JSON.stringify(certificates);
    if (issueRequestRef.current?.payload !== payload) {
      issueRequestRef.current = { payload, batchId: crypto.randomUUID() };
    }
    setIssueError("");
    setIsIssuing(true);
    try {
      const { data } = await API.post("/admin/certificates", {
        certificates,
        batchId: issueRequestRef.current.batchId,
        ...(internBatch && { internshipBatchId: internBatch.id }),
      });
      setIssuedCertificates(data.certificates);
      if (internBatch) setPeople([]);
      setPreviewIndex(0);
      setCompletionConfirmed(false);
    } catch (requestError) {
      setIssueError(requestError.response?.data?.message || "The certificates could not be issued. Retry to recover the same batch.");
    } finally {
      setIsIssuing(false);
    }
  };

  const manageCertificate = async (id, revoke = false) => {
    const path = `/admin/certificates/${encodeURIComponent(id.trim())}`;
    setManagementError("");
    setIsManaging(true);
    try {
      const { data } = revoke ? await API.patch(path, { status: "revoked" }) : await API.get(path);
      setManagedCertificate(data.certificate);
      if (revoke) setIssuedCertificates((current) => current.map((item) => item.id === data.certificate.id ? data.certificate : item));
    } catch (requestError) {
      if (!revoke) setManagedCertificate(null);
      setManagementError(requestError.response?.data?.message || "The certificate record could not be loaded. Try again.");
    } finally {
      setIsManaging(false);
    }
  };

  const removeImage = (key) => {
    imageRequestsRef.current.delete(key);
    const url = imageUrlsRef.current.get(key);
    if (url) URL.revokeObjectURL(url);
    imageUrlsRef.current.delete(key);
    setImages((current) => ({ ...current, [key]: undefined }));
    setPrintError("");
  };

  const importImage = async (key, event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const request = Symbol(key);
    imageRequestsRef.current.set(key, request);
    setImages((current) => ({ ...current, [key]: { ...current[key], loading: true, error: "" } }));
    setPrintError("");
    try {
      const image = await prepareDocumentImage(file);
      if (imageRequestsRef.current.get(key) !== request) {
        URL.revokeObjectURL(image.url);
        return;
      }
      const previousUrl = imageUrlsRef.current.get(key);
      if (previousUrl) URL.revokeObjectURL(previousUrl);
      imageUrlsRef.current.set(key, image.url);
      setImages((current) => ({ ...current, [key]: image }));
    } catch (uploadError) {
      if (imageRequestsRef.current.get(key) === request) {
        setImages((current) => ({
          ...current,
          [key]: { ...current[key], loading: false, error: uploadError.message || "Choose a readable PNG or JPG image." },
        }));
      }
    } finally {
      if (imageRequestsRef.current.get(key) === request) imageRequestsRef.current.delete(key);
    }
  };

  const printDocuments = async () => {
    const pages = printPagesRef.current;
    if (!canPrint || !pages || isPreparingPrint) return;
    setPrintError("");
    setIsPreparingPrint(true);
    try {
      await Promise.all([...pages.querySelectorAll("img")].map((image) => image.decode()));
      if (pages.isConnected && pages.childElementCount) window.print();
    } catch {
      if (pages.isConnected) setPrintError("An image could not be prepared for printing. Review the images and try again.");
    } finally {
      if (pages.isConnected) setIsPreparingPrint(false);
    }
  };

  const importWorkbook = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setIsReading(true);
    setCompletionConfirmed(false);
    setIssuedCertificates([]);
    setIssueError("");
    try {
      if (file.size > MAX_FILE_SIZE) throw new Error("Choose a spreadsheet smaller than 10 MB.");
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), {
        type: "array",
        cellDates: true,
        raw: /\.csv$/i.test(file.name),
        sheetRows: MAX_DOCUMENTS + 2,
      });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("No worksheet was found in this file.");
      for (const cell of Object.values(sheet)) {
        if (cell?.t === "d") {
          delete cell.w;
          cell.z = "yyyy-mm-dd";
        }
      }
      const table = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false, dateNF: "yyyy-mm-dd", blankrows: false });
      const result = getDocumentRows(table);
      setPeople(result.people);
      setSettings((current) => ({ ...current, unpaidEngagementConfirmed: false }));
      setSkippedRows(result.skippedRows);
      setFileName(file.name);
    } catch (readError) {
      setError(readError.message || "This spreadsheet could not be opened. Try an .xlsx, .xls, or .csv file.");
      setPeople([]);
      setSkippedRows(0);
      setFileName("");
    } finally {
      setIsReading(false);
    }
  };

  const clearWorkbook = () => {
    setPeople([]);
    setIssuedCertificates([]);
    setCompletionConfirmed(false);
    setIssueError("");
    setSettings((current) => ({ ...current, unpaidEngagementConfirmed: false }));
    setFileName("");
    setSkippedRows(0);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="admin-document-studio">
      <section className="document-studio-hero">
        <div>
          <p className="admin-eyebrow">HR document tools</p>
          <h2>Good work deserves a thoughtful welcome.</h2>
          <p>Turn a staff spreadsheet into consistent offer letters or certificates, ready to review and print.</p>
        </div>
        <div className="document-studio-mark"><Award size={30} /><span>LETTER<br />STUDIO</span></div>
      </section>

      <div className="document-studio-notice"><ShieldCheck size={18} /><p>{openedFromInternBatches ? "Signature images and PDF exports stay on this device. Certificate records are saved in the verification registry." : type === "certificate" ? "Your spreadsheet and signature images stay in this browser. Issuance saves the recipient name, program, dates, and duration in the verification registry." : "The spreadsheet is read in your browser and stays on this device."}</p></div>
      {templateError && <div className="document-error" role="alert"><AlertCircle size={17} /><span>{templateError}</span></div>}
      {isLoadingTemplate && <p className="document-print-hint">Loading the approved document terms…</p>}

      <div className="document-studio-layout">
        <section className="admin-panel-card document-controls-card">
          <div className="admin-panel-heading">
            <div>
              <h2>{internBatch ? internBatch.name : initialCertificateId ? "Issued certificate" : "Document setup"}</h2>
              <p className="admin-panel-subtitle">{internBatch ? "Review the saved roster and add an authorized signature." : initialCertificateId ? "Add the authorized signature to reprint this certificate." : "Choose a format, upload a sheet, and set the company details."}</p>
            </div>
            {openedFromInternBatches && onBackToInternBatches && (
              <button type="button" className="admin-secondary-button" onClick={onBackToInternBatches} disabled={isIssuing || isPreparingPrint}>Back to Intern batches</button>
            )}
          </div>

          {!openedFromInternBatches && <>
          <fieldset className="document-type-picker" disabled={isIssuing || isPreparingPrint}>
            <legend>Choose document</legend>
            <button type="button" className={type === "offer" ? "is-selected" : ""} onClick={() => setType("offer")} aria-pressed={type === "offer"}>
              <FileText size={18} /><span><strong>Offer letters</strong><small>Employment and internship offers</small></span>
            </button>
            <button type="button" className={type === "certificate" ? "is-selected" : ""} onClick={() => setType("certificate")} aria-pressed={type === "certificate"}>
              <Award size={18} /><span><strong>Certificates</strong><small>Program completion</small></span>
            </button>
          </fieldset>

          <div className="document-upload-card">
            <span className="document-upload-icon"><FileSpreadsheet size={21} /></span>
            <div><strong>{fileName || "Upload an Excel sheet"}</strong><small>{fileName ? `${people.length} document${people.length === 1 ? "" : "s"} ready` : "Use .xlsx, .xls, or .csv · up to 200 people"}</small></div>
            {fileName && <button type="button" className="document-clear-button" onClick={clearWorkbook} disabled={isReading || isIssuing || isPreparingPrint} aria-label="Remove spreadsheet"><X size={17} /></button>}
            <label className="admin-secondary-button document-upload-button"><Upload size={16} /> {isReading ? "Reading…" : fileName ? "Replace sheet" : "Choose file"}<input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" onChange={importWorkbook} disabled={isReading || isIssuing || isPreparingPrint} /></label>
          </div>

          {error && <div className="document-error" role="alert"><AlertCircle size={17} /><span>{error}</span></div>}
          {fileName && <p className="document-file-note">Reading the first worksheet. Use actual recipient data; sample names, compensation, employer details, and signatures are not invented.{skippedRows ? ` ${skippedRows} blank-name row${skippedRows === 1 ? " was" : "s were"} skipped.` : ""}</p>}
          </>}

          <fieldset className="document-settings-grid" disabled={isIssuing || isPreparingPrint}>
            {type === "offer" && <label className="document-field">Company / brand name<input maxLength={100} value={settings.companyName} onChange={(event) => updateSetting("companyName", event.target.value)} /></label>}
            {type === "offer" && <label className="document-field">Exact registered employer name<input maxLength={160} value={settings.legalEmployerName} onChange={(event) => updateSetting("legalEmployerName", event.target.value)} placeholder="As registered; required for offers" /></label>}
            {type === "offer" && <label className="document-field document-field--wide">Verified registered / principal office address<input maxLength={220} value={settings.officeAddress} onChange={(event) => updateSetting("officeAddress", event.target.value)} placeholder="As registered; required for offers" /></label>}
            {type === "offer" && <label className="document-field">Company contact email<input maxLength={160} type="email" value={settings.contactEmail} onChange={(event) => updateSetting("contactEmail", event.target.value)} /></label>}
            {!hasIssuedBatch && !initialCertificateId && <label className="document-field">Issue date<input type="date" value={settings.issueDate} onChange={(event) => updateSetting("issueDate", event.target.value)} /></label>}
            {type === "offer" ? <>
              <label className="document-field">Default job title<input maxLength={100} value={settings.defaultDesignation} onChange={(event) => updateSetting("defaultDesignation", event.target.value)} placeholder="Optional; use the sheet for different roles" /></label>
              <label className="document-field">Default engagement type (optional)<select value={settings.defaultEngagementType} onChange={(event) => updateSetting("defaultEngagementType", event.target.value)}><option value="">Use each row or leave unspecified</option>{templatePolicy?.offer?.engagementTypes.map((option) => <option key={option}>{option}</option>)}</select></label>
            </> : !hasIssuedBatch && !openedFromInternBatches && <label className="document-field">Default program name<input maxLength={120} value={settings.defaultProgram} onChange={(event) => updateSetting("defaultProgram", event.target.value)} /></label>}
            <label className="document-field">Signatory title<input maxLength={100} value={settings.signatoryTitle} onChange={(event) => updateSetting("signatoryTitle", event.target.value)} /></label>
            {type === "certificate" && (
              <label className="document-field">Secondary signatory title<input maxLength={100} value={settings.secondarySignatoryTitle} onChange={(event) => updateSetting("secondarySignatoryTitle", event.target.value)} /></label>
            )}
          </fieldset>
          <fieldset className="document-image-settings" disabled={isPreparingPrint || isIssuing}>
            <legend>{type === "certificate" ? "Certificate signatures" : "Offer signature"}</legend>
            <p>Use artwork approved for your organization. PNG or JPG, up to 4 MB per image. Images stay in this tab.</p>
            <DocumentImageField
              label="Authorized signature"
              description="Required for offers and certificates"
              image={images.signature}
              onChange={(event) => importImage("signature", event)}
              onRemove={() => removeImage("signature")}
            />
            {type === "certificate" && (
              <DocumentImageField
                label="Second signature"
                description="Upload the co-founder’s authorized signature or that of another second signatory"
                image={images.secondarySignature}
                onChange={(event) => importImage("secondarySignature", event)}
                onRemove={() => removeImage("secondarySignature")}
              />
            )}
          </fieldset>

          {type === "offer" && <div className="document-authenticity-note"><ShieldCheck size={17} /><span>Offer generation uses the approved server-side template rules. The registered employer, verified office address, authorized e-signature and signatory title, and each recipient's required terms must be complete. Workbook contents remain in this browser.</span></div>}
          {type === "offer" && hasUnpaidEngagement && <>
            <label className="unpaid-internship-confirmation"><input type="checkbox" checked={settings.unpaidEngagementConfirmed} onChange={(event) => updateSetting("unpaidEngagementConfirmed", event.target.checked)} /><span>{templatePolicy?.offer?.unpaidEngagement?.confirmationLabel}</span></label>
            <p className="unpaid-internship-legal-note"><strong>{templatePolicy?.offer?.unpaidEngagement?.legalReviewHeading}:</strong> {templatePolicy?.offer?.unpaidEngagement?.legalReviewStatement} <a href={templatePolicy?.offer?.unpaidEngagement?.legalReviewUrl} target="_blank" rel="noreferrer">Read the Act</a></p>
            <details className="unpaid-internship-review-checklist">
              <summary>Internal pre-issue checklist</summary>
              <ul>{templatePolicy?.offer?.unpaidEngagement?.reviewChecklist?.map((item) => <li key={item.title}><strong>{item.title}.</strong> {item.text}</li>)}</ul>
            </details>
          </>}

          {type === "certificate" && people.length > 0 && !hasIssuedBatch && (
            <label className="unpaid-internship-confirmation">
              <input type="checkbox" checked={completionConfirmed} disabled={isIssuing} onChange={(event) => setCompletionConfirmed(event.target.checked)} />
              <span>I have verified the internship details and confirm that these recipients completed their internships.</span>
            </label>
          )}

          <div className="document-studio-actions">
            {!openedFromInternBatches && <button type="button" className="admin-secondary-button" onClick={() => downloadTemplate(templatePolicy)} disabled={!templatePolicy}><Download size={16} /> Excel template</button>}
            <button type="button" className="admin-secondary-button" onClick={openPreview} disabled={!documents.length || isReading || isIssuing || (type === "offer" && !templatePolicy)}><Eye size={16} /> {previewTitle}</button>
            {type === "certificate" && !hasIssuedBatch && !initialCertificateId && (
              <button type="button" className="admin-primary-button" onClick={issueCertificates} disabled={!canIssue || isReading || isIssuing || isManaging}><Award size={16} /> {isIssuing ? "Issuing…" : "Issue certificates"}</button>
            )}
            <button type="button" className="admin-primary-button" onClick={printDocuments} disabled={!canPrint || isPreparingPrint}><Printer size={16} /> {isPreparingPrint ? "Preparing…" : "Print / Save as PDF"}</button>
          </div>
          {issueError && <p className="document-image-error" role="alert">{issueError}</p>}
          {printError && <p className="document-image-error" role="alert">{printError}</p>}
          {type === "certificate" && !hasIssuedBatch && !initialCertificateId && <p className="document-print-hint">Issuing assigns an ID and QR verification link to each certificate. Drafts are available in Preview.</p>}
          {printIssues.length > 0 && <p className="document-print-hint">{type === "certificate" && !hasIssuedBatch && !initialCertificateId ? "Before issuing" : "Before printing"} <strong>{printIssues.slice(0, 3).join(" · ")}{printIssues.length > 3 ? ` · and ${printIssues.length - 3} more` : ""}</strong>.</p>}
          {canPrint && <p className="document-print-hint">Choose <strong>Save as PDF</strong> in the print dialog to keep a signed copy.</p>}
        </section>

        <section className="admin-panel-card document-preview-card">
          <div className="admin-panel-heading"><div><p className="admin-eyebrow">Review before printing</p><h2>Batch preview</h2></div><span className="document-count-pill">{documents.length} {type === "offer" ? "ready" : hasIssuedBatch ? "in registry" : "draft"}</span></div>
          {documents.length ? (
            <>
              <div className="document-preview-summary"><span>{type === "offer" ? <FileText size={18} /> : <Award size={18} />}</span><div><strong>{type === "offer" ? "Offer letters" : "Certificates"}</strong><small>{internBatch?.name ?? (hasIssuedBatch ? "Registry records" : fileName)} · {documents.length} page{documents.length === 1 ? "" : "s"}</small></div></div>
              <div className="document-preview-table-wrap"><table className="document-preview-table"><thead><tr>{(type === "offer" ? ["Employee Name", "Designation", "Department", "Joining Date", "Salary", "Location", "Program", "Duration", "Issue Date", "Notice Period", "Engagement Type"] : ["Recipient", "Program", "Start date", "End date", "Issue date", "Certificate ID"]).map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>
                {documents.slice(0, 8).map(({ person, certificate, key }) => {
                  const engagement = person.engagementType || settings.defaultEngagementType;
                  const unpaid = ["unpaid", "unpaid-internship"].includes(engagementCategory(engagement));
                  const details = type === "certificate" ? (certificate || certificateDetails(person, settings)) : null;
                  const cells = type === "offer"
                    ? [person.name, person.designation || settings.defaultDesignation, person.department, formatDate(person.joiningDate), unpaid ? "Unpaid" : person.salary, person.location, person.program, person.duration, formatDate(person.issueDate) || formatDate(settings.issueDate), person.noticePeriod, engagement]
                    : [details.recipientName, details.program, formatDate(details.startDate), formatDate(details.endDate), formatDate(details.issueDate), certificate?.id];
                  return <tr key={key}>{cells.map((cell, index) => <td key={index}>{cell || "—"}</td>)}</tr>;
                })}
              </tbody></table></div>
              {documents.length > 8 && <p className="document-preview-more">Showing 8 of {documents.length}. Select any recipient in the document preview.</p>}
            </>
          ) : openedFromInternBatches ? (
            <div className="document-empty-preview"><strong>{isManaging ? "Loading certificate…" : internBatch ? "No pending certificates in this batch" : "No active certificate loaded"}</strong></div>
          ) : (
            <div className="document-empty-preview"><span><Upload size={21} /></span><strong>Your batch preview will appear here</strong><p>Upload the staff or participant spreadsheet to create a page for each person.</p><button type="button" className="admin-text-button" onClick={() => downloadTemplate(templatePolicy)} disabled={!templatePolicy}><Download size={16} /> Download the Excel template</button></div>
          )}
          {type === "certificate" && (
            <div className="certificate-lookup">
              <h3>Manage an issued certificate</h3>
              <form onSubmit={(event) => { event.preventDefault(); if (lookupId.trim()) manageCertificate(lookupId); }}>
                <label className="document-field">Certificate ID<input value={lookupId} onChange={(event) => { setLookupId(event.target.value); setManagedCertificate(null); setManagementError(""); }} maxLength={60} disabled={isManaging} required /></label>
                <button type="submit" className="admin-secondary-button" disabled={!lookupId.trim() || isManaging || isIssuing}><Search size={16} /> Find</button>
              </form>
              {managementError && <p className="document-image-error" role="alert">{managementError}</p>}
              {managedCertificate && (
                <div className="certificate-lookup-result" aria-live="polite">
                  <p><strong>{managedCertificate.recipientName}</strong> · {managedCertificate.status === "issued" ? "Issued" : "Revoked"}</p>
                  <a href={managedCertificate.verificationUrl} target="_blank" rel="noreferrer">Open verification page</a>
                  {managedCertificate.status === "issued" && (
                    <>
                      <button type="button" className="admin-text-button" onClick={() => { setIssuedCertificates([managedCertificate]); setPreviewIndex(0); }} disabled={isIssuing || isManaging || isPreparingPrint || isReading}>Open for reprint</button>
                      <details key={managedCertificate.id}>
                        <summary>Revoke certificate</summary>
                        <p>Revocation permanently marks this certificate as revoked when someone verifies it.</p>
                        <button type="button" className="admin-secondary-button" onClick={() => manageCertificate(managedCertificate.id, true)} disabled={isManaging || isIssuing || isPreparingPrint}>Confirm revocation</button>
                      </details>
                    </>
                  )}
                </div>
              )}
              {hasIssuedBatch && !openedFromInternBatches && <button type="button" className="admin-text-button" onClick={() => { setIssuedCertificates([]); setCompletionConfirmed(false); }} disabled={isManaging || isPreparingPrint}>Return to draft</button>}
            </div>
          )}
        </section>
      </div>

      <dialog className="document-preview-dialog" ref={previewDialogRef} aria-labelledby="document-preview-title">
        <div className="document-preview-toolbar">
          <h2 id="document-preview-title">{previewTitle}</h2>
          <button type="button" className="admin-secondary-button" onClick={() => previewDialogRef.current.close()}><X size={16} /> Close</button>
          {documents.length > 1 && (
            <label className="document-field">Recipient
              <select value={previewIndex} onChange={(event) => setPreviewIndex(Number(event.target.value))}>
                {documents.map(({ person, key }, index) => <option key={key} value={index}>{index + 1}. {person.name}</option>)}
              </select>
            </label>
          )}
        </div>
        {previewDocument && (
          <div className="document-preview-sheet" tabIndex={0} role="region" aria-label="Document page">
            <DocumentPage person={previewDocument.person} certificate={previewDocument.certificate} type={type} settings={settings} templatePolicy={templatePolicy} images={images} />
          </div>
        )}
      </dialog>

      <div className="document-print-pages" ref={printPagesRef} aria-hidden="true">
        {canPrint && documents.map(({ person, certificate, key }) => <DocumentPage key={key} person={person} certificate={certificate} type={type} settings={settings} templatePolicy={templatePolicy} images={images} />)}
      </div>
    </div>
  );
}
