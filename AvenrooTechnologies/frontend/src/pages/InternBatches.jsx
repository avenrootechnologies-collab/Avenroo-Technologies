import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowUpRight, FileText, GraduationCap, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import API from "../api/axios";
import "./InternBatches.css";

const batchesPath = "/admin/intern-batches";
const emptyIntern = { recipientName: "", program: "", startDate: "", endDate: "", duration: "" };
const internFields = [
  { key: "recipientName", label: "Full name", limit: 150 },
  { key: "program", label: "Internship role or program", limit: 160 },
  { key: "startDate", label: "Start date", type: "date" },
  { key: "endDate", label: "End date", type: "date" },
  { key: "duration", label: "Duration (optional)", limit: 80 },
];
const certificateStatuses = {
  issued: { label: "Issued", tone: "mint" },
  revoked: { label: "Revoked", tone: "coral" },
  not_issued: { label: "Awaiting issuance", tone: "muted" },
};
const formatDate = (value) => !value ? "—" : new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
}).format(new Date(value));
const errorMessage = (error, fallback) => error.response?.data?.message || fallback;

function BatchError({ message }) {
  return <p className="admin-warning-banner" role="alert"><AlertCircle size={17} /> {message}</p>;
}

function CertificateStatus({ status }) {
  const { label, tone } = certificateStatuses[status] || certificateStatuses.not_issued;
  return <span className={`admin-status admin-status--${tone}`}>{label}</span>;
}

export default function InternBatches({ announce, initialBatchId, onIssueRoster, onOpenCertificate }) {
  const dialogRef = useRef(null);
  const [selectedId, setSelectedId] = useState(initialBatchId || "");
  const [version, setVersion] = useState(0);
  const [listResult, setListResult] = useState(null);
  const [detailResult, setDetailResult] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editor, setEditor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState("");
  const batches = listResult?.batches || [];
  const selected = batches.find(({ id }) => id === selectedId) || batches[0];
  const batchId = selected?.id;
  const listLoading = listResult?.version !== version;
  const listError = !listLoading && listResult.error;
  const detailLoading = batchId && (detailResult?.id !== batchId || detailResult.version !== version);
  const detailError = !detailLoading && detailResult?.error;
  const batch = !listLoading && !detailLoading && batchId ? detailResult?.batch : null;
  const editorOpen = Boolean(editor);

  useEffect(() => {
    const controller = new AbortController();
    API.get(batchesPath, { signal: controller.signal })
      .then(({ data }) => setListResult({ version, batches: data.batches }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setListResult({ version, error: errorMessage(error, "Could not load internship batches.") });
        }
      });
    return () => controller.abort();
  }, [version]);

  useEffect(() => {
    if (!batchId || listLoading) return;
    const controller = new AbortController();
    API.get(`${batchesPath}/${encodeURIComponent(batchId)}`, { signal: controller.signal })
      .then(({ data }) => setDetailResult({ id: batchId, version, batch: data.batch }))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setDetailResult({ id: batchId, version, error: errorMessage(error, "Could not load this roster.") });
        }
      });
    return () => controller.abort();
  }, [batchId, listLoading, version]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (editorOpen && !dialog.open) dialog.showModal();
    if (!editorOpen && dialog.open) dialog.close();
  }, [editorOpen]);

  const refresh = () => setVersion((current) => current + 1);
  const openEditor = (nextEditor) => {
    setEditorError("");
    setEditor(nextEditor);
  };
  const changeField = (key, value) => setEditor((current) => ({
    ...current,
    values: { ...current.values, [key]: value },
  }));
  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
  };

  async function saveEditor(event) {
    event.preventDefault();
    if (saving) return;
    const { type, values, internId } = editor;
    const batchPath = `${batchesPath}/${encodeURIComponent(batchId)}`;
    const internPath = `${batchPath}/interns/${encodeURIComponent(internId)}`;
    const cleaned = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]));
    setSaving(true);
    setEditorError("");
    try {
      if (type === "create") {
        const { data } = await API.post(batchesPath, cleaned);
        setSelectedId(data.batch.id);
        resetFilters();
      } else if (type === "rename") {
        await API.patch(batchPath, cleaned);
      } else if (type === "add") {
        await API.post(`${batchPath}/interns`, cleaned);
        resetFilters();
      } else if (type === "edit") {
        await API.patch(internPath, cleaned);
      } else {
        await API.delete(internPath);
      }
      refresh();
      setEditor(null);
      announce(type === "remove" ? "Intern removed from the batch." : "Batch records saved.");
    } catch (error) {
      setEditorError(errorMessage(error, "Could not save this change. Try again."));
    } finally {
      setSaving(false);
    }
  }

  const query = search.trim().toLowerCase();
  const interns = batch?.interns || [];
  const awaitingCount = interns.filter(({ certificateId }) => !certificateId).length;
  const filteredInterns = interns.filter((intern) => (
    (statusFilter === "all" || intern.certificateStatus === statusFilter)
    && (!query || [intern.recipientName, intern.program, intern.certificateId].some((value) => value?.toLowerCase().includes(query)))
  ));
  const editorTitle = {
    create: "Create batch",
    rename: "Rename batch",
    add: "Add intern",
    edit: "Edit intern",
    remove: "Remove intern",
  }[editor?.type];

  return (
    <section className="intern-batches" aria-label="Intern batch management">
      <div className="admin-panel-card intern-batches-header">
        <div>
          <h2>Internship batches</h2>
          <p>Manage intern rosters and look up certificate records by batch.</p>
        </div>
        <div className="intern-batches-actions">
          <button type="button" className="admin-secondary-button" onClick={refresh} disabled={listLoading} aria-label="Refresh batches"><RefreshCw size={15} /> Refresh</button>
          <button type="button" className="admin-primary-button" onClick={() => openEditor({ type: "create", values: { name: "" } })}><Plus size={16} /> New batch</button>
        </div>
      </div>

      {listError && <BatchError message={listError} />}

      <div className="intern-batches-layout">
        <aside className="admin-panel-card intern-batches-sidebar" aria-label="Batch list">
          <h3>Batches</h3>
          {listLoading && <p role="status">Loading batches…</p>}
          {!listLoading && !listError && !batches.length && <p>Create a batch to add its roster.</p>}
          {batches.length > 0 && (
            <ul>
              {batches.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={item.id === batchId}
                    disabled={listLoading}
                    onClick={() => { setSelectedId(item.id); resetFilters(); }}
                  >
                    <strong>{item.name}</strong>
                    <small>{item.internCount} {item.internCount === 1 ? "intern" : "interns"} · {item.issuedCount} issued</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="admin-panel-card intern-batches-roster" aria-label="Batch roster">
          {(listLoading || detailLoading) && <p role="status">Loading roster…</p>}
          {!listLoading && detailError && <BatchError message={detailError} />}
          {!listLoading && !listError && !selected && (
            <div className="admin-empty-state">
              <span><GraduationCap size={22} /></span>
              <strong>No batches yet</strong>
              <p>Use New batch to create a roster.</p>
            </div>
          )}
          {batch && (
            <>
              <div className="admin-panel-heading">
                <div>
                  <h2>{batch.name}</h2>
                  <p className="admin-panel-subtitle">
                    {interns.length} {interns.length === 1 ? "intern" : "interns"}
                    {batch.legacy ? " · Recorded at issuance" : ` · ${awaitingCount} awaiting issuance`}
                  </p>
                </div>
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={() => openEditor({ type: "rename", values: { name: batch.name } })}
                ><Pencil size={14} /> Rename</button>
              </div>
              {interns.length > 0 && (
                <div className="intern-batches-toolbar">
                  <label className="intern-batches-search">
                    <Search size={16} aria-hidden="true" />
                    <input type="search" aria-label="Search roster" placeholder="Search name, program, or certificate ID" value={search} onChange={(event) => setSearch(event.target.value)} />
                  </label>
                  <select className="admin-select" aria-label="Filter by certificate status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                    <option value="all">All certificate statuses</option>
                    <option value="not_issued">Awaiting issuance</option>
                    <option value="issued">Issued</option>
                    <option value="revoked">Revoked</option>
                  </select>
                </div>
              )}
              {filteredInterns.length > 0 ? (
                <div className="admin-table-wrap">
                  <table className="admin-table intern-batches-table">
                    <thead><tr><th scope="col">Intern</th><th scope="col">Internship dates</th><th scope="col">Certificate</th><th scope="col">Actions</th></tr></thead>
                    <tbody>{filteredInterns.map((intern) => (
                      <tr key={intern.id}>
                        <td><strong>{intern.recipientName}</strong><small>{intern.program}</small></td>
                        <td><span>{formatDate(intern.startDate)} – {formatDate(intern.endDate)}</span>{intern.duration && <small>{intern.duration}</small>}</td>
                        <td>
                          <CertificateStatus status={intern.certificateStatus} />
                          {intern.certificateId && <code>{intern.certificateId}</code>}
                          {intern.issueDate && <small>Issued {formatDate(intern.issueDate)}</small>}
                        </td>
                        <td>
                          <div className="intern-batches-row-actions">
                            {intern.certificateId ? (
                              <>
                                <button type="button" className="admin-text-button" aria-label={`Open certificate for ${intern.recipientName} in Letter Studio`} onClick={() => onOpenCertificate(batch.id, intern.certificateId)}>Letter Studio</button>
                                <a className="admin-text-button" href={intern.verificationUrl} target="_blank" rel="noreferrer" aria-label={`Verify certificate for ${intern.recipientName}`}>Verify <ArrowUpRight size={13} /></a>
                              </>
                            ) : !batch.legacy && (
                              <>
                                <button type="button" className="admin-icon-button" aria-label={`Edit ${intern.recipientName}`} title="Edit intern" onClick={() => openEditor({
                                  type: "edit",
                                  internId: intern.id,
                                  values: Object.fromEntries(internFields.map(({ key }) => [key, intern[key] || ""])),
                                })}><Pencil size={15} /></button>
                                <button type="button" className="admin-icon-button" aria-label={`Remove ${intern.recipientName}`} title="Remove intern" onClick={() => openEditor({ type: "remove", internId: intern.id, internName: intern.recipientName, values: {} })}><Trash2 size={15} /></button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : (
                <div className="admin-empty-state">
                  <span><GraduationCap size={22} /></span>
                  <strong>{interns.length ? "No matching interns" : "This roster is empty"}</strong>
                  {interns.length > 0 && <button type="button" className="admin-text-button" onClick={resetFilters}>Clear filters</button>}
                </div>
              )}
              {!batch.legacy && (
                <div className="intern-batches-footer intern-batches-actions">
                  <button type="button" className="admin-secondary-button" onClick={() => openEditor({ type: "add", values: { ...emptyIntern } })} disabled={interns.length >= 200}><Plus size={15} /> Add intern</button>
                  <button type="button" className="admin-primary-button" onClick={() => onIssueRoster(batch)} disabled={!awaitingCount}><FileText size={15} /> Open pending roster in Letter Studio</button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <dialog
        className="intern-batches-dialog"
        ref={dialogRef}
        aria-labelledby="intern-batches-editor-title"
        onClose={() => setEditor(null)}
        onCancel={(event) => { if (saving) event.preventDefault(); }}
      >
        {editor && (
          <form className="admin-panel-card" onSubmit={saveEditor}>
            <h3 id="intern-batches-editor-title">{editorTitle}</h3>
            {editor.type === "remove" ? (
              <p>Remove {editor.internName} from {batch?.name}?</p>
            ) : (
              <div className="intern-batches-fields">
                {(editor.type === "create" || editor.type === "rename"
                  ? [{ key: "name", label: "Batch name", limit: 100 }]
                  : internFields
                ).map(({ key, label, type, limit }) => (
                  <label key={key}>
                    <span>{label}</span>
                    <input
                      type={type || "text"}
                      value={editor.values[key]}
                      maxLength={limit}
                      min={key === "endDate" ? editor.values.startDate || undefined : undefined}
                      onChange={(event) => changeField(key, event.target.value)}
                      required={key !== "duration"}
                      disabled={saving}
                    />
                  </label>
                ))}
              </div>
            )}
            {editorError && <BatchError message={editorError} />}
            <div className="intern-batches-actions">
              <button type="button" className="admin-secondary-button" onClick={() => setEditor(null)} disabled={saving}>Cancel</button>
              <button type="submit" className="admin-primary-button" disabled={saving}>
                {saving ? "Saving…" : editor.type === "remove" ? "Remove intern" : "Save"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}
