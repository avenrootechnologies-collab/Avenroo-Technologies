import { useEffect, useState } from "react";
import { CircleAlert, Search, ShieldCheck, ShieldX } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import API from "../api/axios";
import BrandLogo from "../components/BrandLogo";
import { CONTACT_EMAIL } from "../config/contact";
import "./VerifyCertificatePage.css";

const certificateIdPattern = /^AVT-INT-\d{4}-[A-F0-9]{24}$/;
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
}

function CertificateResult({ id }) {
  const [result, setResult] = useState({ status: "loading" });
  const [refreshCount, setRefreshCount] = useState(0);
  const [recipientName, setRecipientName] = useState("");
  const [nameResult, setNameResult] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    API.get(`/certificates/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(({ data }) => {
        const certificate = data?.certificate;
        if (certificate?.status === "issued" || certificate?.status === "revoked") {
          setResult({ status: certificate.status, certificate });
        } else {
          setResult({ status: "unavailable" });
        }
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        const status = error.response?.status;
        setResult({ status: status === 404 ? "missing" : status === 429 ? "limited" : "unavailable" });
      });
    return () => controller.abort();
  }, [id, refreshCount]);

  async function checkRecipient(event) {
    event.preventDefault();
    if (nameResult === "checking" || !recipientName.trim()) return;
    setNameResult("checking");
    try {
      const { data } = await API.post(`/certificates/${encodeURIComponent(id)}/verify`, { recipientName });
      setNameResult(data.matches ? "matches" : "mismatch");
    } catch (error) {
      if (error.response?.status === 404 || error.response?.status === 409 || error.response?.status === 410) {
        setResult({ status: "loading" });
        setRefreshCount((count) => count + 1);
      }
      setNameResult(error.response?.status === 429 ? "limited" : "unavailable");
    }
  }

  if (result.status === "loading") return <p role="status">Checking the certificate…</p>;

  if (result.status === "missing") {
    return (
      <div className="certificate-lookup-message certificate-lookup-message--warning" role="status">
        <CircleAlert aria-hidden="true" size={22} />
        <div><h2>Certificate not found</h2><p>Check the ID against the certificate or scan its QR code again.</p></div>
      </div>
    );
  }

  if (result.status === "limited" || result.status === "unavailable") {
    return (
      <div className="certificate-lookup-message certificate-lookup-message--warning" role="status">
        <CircleAlert aria-hidden="true" size={22} />
        <div>
          <h2>{result.status === "limited" ? "Too many requests" : "Verification unavailable"}</h2>
          <p>Wait a moment and try again.</p>
          <button type="button" className="certificate-lookup-retry" onClick={() => {
            setResult({ status: "loading" });
            setRefreshCount((count) => count + 1);
          }}>Try again</button>
        </div>
      </div>
    );
  }

  const { certificate } = result;
  if (result.status === "revoked") {
    return (
      <div className="certificate-lookup-message certificate-lookup-message--warning" role="status">
        <ShieldX aria-hidden="true" size={22} />
        <div><h2>Certificate revoked</h2><p>Avenroo Technologies revoked certificate {id}.</p></div>
      </div>
    );
  }

  const details = [
    ["Issuer", certificate.issuer],
    ["Internship role or program", certificate.program],
    ["Start date", certificate.startDate && formatDate(certificate.startDate)],
    ["End date", certificate.endDate && formatDate(certificate.endDate)],
    ["Duration", certificate.duration],
    ["Date issued", certificate.issueDate && formatDate(certificate.issueDate)],
  ].filter(([, value]) => value);

  return (
    <>
      <div className="certificate-lookup-message" role="status">
        <ShieldCheck aria-hidden="true" size={22} />
        <div><h2>Certificate issued</h2><p>Compare this record with the certificate you received.</p></div>
      </div>
      <dl className="certificate-lookup-details">
        {details.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <form className="certificate-lookup-form" onSubmit={checkRecipient}>
        <label htmlFor="certificate-recipient">Full name as printed on the certificate</label>
        <div className="certificate-lookup-fields">
          <input id="certificate-recipient" autoComplete="off" maxLength={160} required value={recipientName} onChange={(event) => {
            setRecipientName(event.target.value);
            setNameResult("");
          }} disabled={nameResult === "checking"} />
          <button type="submit" disabled={!recipientName.trim() || nameResult === "checking"}>
            {nameResult === "checking" ? "Checking…" : "Check name"}
          </button>
        </div>
        <p role="status" className="certificate-lookup-name-status">
          {nameResult === "matches" && "The name matches the issued record."}
          {nameResult === "mismatch" && "The name does not match. Check the spelling on the certificate."}
          {nameResult === "limited" && "Too many attempts. Wait a moment and try again."}
          {nameResult === "unavailable" && "The name check is unavailable. Try again shortly."}
        </p>
      </form>
    </>
  );
}

export default function VerifyCertificatePage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const normalizedId = id.trim().toUpperCase();
  const [lookup, setLookup] = useState({ pageId: normalizedId, value: normalizedId });
  const enteredId = lookup.pageId === normalizedId ? lookup.value : normalizedId;
  const validId = certificateIdPattern.test(normalizedId);
  const invalidInput = lookup.pageId === normalizedId && lookup.invalid;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Verify an internship certificate | Avenroo Technologies";
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    return () => {
      document.title = previousTitle;
      robots.remove();
    };
  }, []);

  function findCertificate(event) {
    event.preventDefault();
    const value = enteredId.trim().toUpperCase();
    if (certificateIdPattern.test(value)) {
      navigate(`/verify-certificate/${value}`);
    } else {
      setLookup({ pageId: normalizedId, value: enteredId, invalid: true });
    }
  }

  return (
    <main className="certificate-lookup">
      <Link to="/" className="certificate-lookup-brand"><BrandLogo /></Link>
      <section className="certificate-lookup-card" aria-labelledby="certificate-lookup-title">
        <h1 id="certificate-lookup-title">Verify an internship certificate</h1>
        <p>Enter the certificate ID printed on your Avenroo Technologies certificate.</p>
        <form className="certificate-lookup-form" onSubmit={findCertificate}>
          <label htmlFor="certificate-lookup-id">Certificate ID</label>
          <div className="certificate-lookup-fields">
            <input id="certificate-lookup-id" value={enteredId} onChange={(event) => setLookup({ pageId: normalizedId, value: event.target.value })} required maxLength={50} autoComplete="off" spellCheck={false} autoCapitalize="characters" />
            <button type="submit" disabled={!enteredId.trim()}><Search aria-hidden="true" size={17} /> Look up</button>
          </div>
        </form>
        {(invalidInput || (normalizedId && !validId)) && (
          <div className="certificate-lookup-message certificate-lookup-message--warning" role="status">
            <CircleAlert aria-hidden="true" size={22} />
            <div><h2>Check the certificate ID</h2><p>Enter the complete ID printed on the certificate.</p></div>
          </div>
        )}
        {validId && <CertificateResult key={normalizedId} id={normalizedId} />}
      </section>
      <p className="certificate-lookup-help">Questions about a certificate? <a href={`mailto:${CONTACT_EMAIL}`}>Contact Avenroo Technologies</a>.</p>
    </main>
  );
}
