import { useEffect, useRef, useState } from "react";
import {
  FileText,
  Upload,
  LoaderCircle,
  ShieldCheck,
  Download,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { usePermissions } from "../../auth/PermissionContext";
import { documentCheckStatus, extractDocumentFields } from "../../api/documentCheckApi";
import { normalizeDate } from "./documentReview";
import { createLocalOcrSession } from "./localOcr";
import { validateDocumentFile } from "./documentReview";
import { validateLicenseForm } from "./licenseValidation";
import { stateNames } from "./licenseRules/stateNames";
import {
  emptyLicenseForm,
  extractLicenseFields,
  frontFields,
  backFields,
} from "./licenseExtraction";
import "./license-checker.css";

function validatedAiFields(extra, side) {
  const extracted = {};
  const allowed = (side === "front" ? frontFields : backFields)
    .map(([key]) => key)
    .concat(side === "front" ? ["issuingState"] : []);
  for (const key of allowed) {
    let value = extra.fields?.[key];
    if (typeof value !== "string" || !value.trim() || value.length > 120) continue;
    value = value.trim();
    if (
      ["dateOfBirth", "issueDate", "expirationDate", "backDateOfBirth", "backRevDate"].includes(key)
    ) {
      const iso = normalizeDate(value);
      if (!iso) continue;
      value = key.startsWith("back")
        ? iso.slice(5, 7) + "/" + iso.slice(8, 10) + "/" + iso.slice(0, 4)
        : iso;
    }
    if (key === "issuingState" && !stateNames[value]) continue;
    if (key === "sex" && !["M", "F", "X"].includes(value)) continue;
    extracted[key] = value;
  }
  return extracted;
}
const imageData = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("Preview unavailable"));
    reader.readAsDataURL(blob);
  });

export default function LicenseChecker() {
  const [form, setForm] = useState(emptyLicenseForm),
    [documents, setDocuments] = useState({}),
    [busy, setBusy] = useState(""),
    [progress, setProgress] = useState(null),
    [error, setError] = useState(""),
    [result, setResult] = useState(null),
    [confirmed, setConfirmed] = useState(false),
    [reportBusy, setReportBusy] = useState(false),
    [panel, setPanel] = useState("fields"),
    [reviewTab, setReviewTab] = useState("document"),
    [previewSide, setPreviewSide] = useState("front"),
    [aiReady, setAiReady] = useState(false),
    [aiEnabled, setAiEnabled] = useState(false),
    [aiNotice, setAiNotice] = useState("");
  const permissions = usePermissions();
  useEffect(() => {
    let live = true;
    if (permissions?.authenticated && permissions?.can?.("recruiting"))
      documentCheckStatus()
        .then((value) => {
          if (live) setAiReady(!!value.aiReady);
        })
        .catch(() => {
          if (live) setAiReady(false);
        });
    return () => {
      live = false;
    };
  }, [permissions?.authenticated, permissions?.can]);
  const request = useRef(null),
    alive = useRef(true),
    serial = useRef(0),
    previews = useRef({});
  useEffect(() => {
    alive.current = true;
    const owned = previews.current;
    return () => {
      alive.current = false;
      request.current?.abort();
      Object.values(owned).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);
  function change(key, value) {
    if (key === "verificationScope" && value !== "both") setPreviewSide(value);
    setForm((current) => ({ ...current, [key]: value }));
    setResult(null);
    setConfirmed(false);
  }
  async function upload(side, file) {
    if (!file || busy) return;
    const stamp = ++serial.current,
      abort = new AbortController();
    request.current = abort;
    setBusy(side);
    setPreviewSide(side);
    setReviewTab("document");
    setAiNotice("");
    setError("");
    setResult(null);
    setConfirmed(false);
    let session;
    const timer = setTimeout(() => abort.abort(), 240000);
    try {
      if (!window.isSecureContext || !crypto.subtle)
        throw Error("Use HTTPS or localhost for private document processing.");
      await validateDocumentFile(file);
      if (abort.signal.aborted) return;
      session = createLocalOcrSession((value) => {
        if (alive.current && serial.current === stamp) setProgress(value);
      }, abort.signal);
      const read = await session.read(
        file,
        side === "front" ? "Reading license front" : "Reading license back",
        "dl",
        { skipOcr: false }
      );
      if (!alive.current || serial.current !== stamp || abort.signal.aborted) return;
      const extracted = extractLicenseFields(read.text, side);
      let method = "local",
        aiText = "";
      if (aiEnabled && aiReady && read.preview) {
        try {
          setProgress({
            label: "Reading printed fields with AI",
            status: "Reading the printed document fields. Please wait.",
            progress: 0,
          });
          const image = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(Error("Preview unavailable"));
            reader.readAsDataURL(read.preview);
          });
          const extra = await extractDocumentFields(image, side, abort.signal);
          if (!alive.current || serial.current !== stamp || abort.signal.aborted) return;
          Object.assign(extracted, validatedAiFields(extra, side));
          method = "ai";
          aiText = typeof extra.text === "string" ? extra.text.slice(0, 20000) : "";
          setAiNotice("AI fields filled. Compare them with your document before checking.");
        } catch (cause) {
          if (abort.signal.aborted) throw cause;
          if (alive.current && serial.current === stamp)
            setAiNotice(
              cause?.response?.data?.message ||
                "AI assistance was unavailable. Enter any unreadable printed values manually."
            );
        }
      }
      if (!alive.current || serial.current !== stamp || abort.signal.aborted) return;
      const keys = (side === "front" ? frontFields : backFields).map(([key]) => key);
      setForm((current) => {
        const next = { ...current };
        keys.forEach((key) => {
          next[key] = extracted[key] || "";
        });
        if (side === "front" && !current.issuingState)
          next.issuingState = extracted.issuingState || "";
        return next;
      });
      if (previews.current[side]) URL.revokeObjectURL(previews.current[side]);
      const preview = read.preview ? URL.createObjectURL(read.preview) : null;
      if (preview) previews.current[side] = preview;
      else delete previews.current[side];
      setDocuments((current) => ({
        ...current,
        [side]: {
          name: file.name,
          text: read.text,
          aiText,
          fields: extracted,
          pages: read.pages,
          confidence: read.confidence,
          preview,
          previewBlob: read.preview,
          method,
        },
      }));
    } catch (cause) {
      if (alive.current && serial.current === stamp)
        setError(
          abort.signal.aborted
            ? "Reading cancelled or time limit reached. The previous fields were kept."
            : cause.message || "Document could not be read. Try a clearer image or PDF."
        );
    } finally {
      clearTimeout(timer);
      await session?.close();
      if (alive.current && serial.current === stamp) {
        setBusy("");
        setProgress(null);
      }
    }
  }
  async function refreshAi() {
    const sides = ["front", "back"].filter((side) => documents[side]?.previewBlob);
    if (busy || !aiReady || !sides.length) return;
    const stamp = ++serial.current,
      abort = new AbortController();
    request.current = abort;
    setBusy("ai");
    setError("");
    setAiNotice("");
    setResult(null);
    setConfirmed(false);
    const timer = setTimeout(() => abort.abort(), 240000);
    try {
      for (const side of sides) {
        setProgress({
          label: "Refreshing " + side + " fields with AI",
          status: "Reading your uploaded document. Please wait.",
          progress: 0,
        });
        const extra = await extractDocumentFields(
          await imageData(documents[side].previewBlob),
          side,
          abort.signal
        );
        if (!alive.current || serial.current !== stamp || abort.signal.aborted) return;
        const extracted = validatedAiFields(extra, side);
        setForm((current) => ({ ...current, ...extracted }));
        setDocuments((current) => ({
          ...current,
          [side]: {
            ...current[side],
            fields: { ...current[side].fields, ...extracted },
            aiText: typeof extra.text === "string" ? extra.text.slice(0, 20000) : "",
            method: "ai",
          },
        }));
      }
      setAiNotice("AI fields refreshed. Compare them with your document before checking.");
      setReviewTab("document");
    } catch (cause) {
      if (alive.current && serial.current === stamp)
        setError(
          abort.signal.aborted
            ? "AI reading cancelled or time limit reached. Existing fields were kept."
            : cause?.response?.data?.message ||
                "AI assistance was unavailable. Existing fields were kept."
        );
    } finally {
      clearTimeout(timer);
      if (alive.current && serial.current === stamp) {
        setBusy("");
        setProgress(null);
      }
    }
  }
  const displayedText = aiEnabled
    ? documents[previewSide]?.aiText || ""
    : documents[previewSide]?.text || "";
  async function copyText() {
    try {
      await navigator.clipboard.writeText(displayedText);
      setAiNotice("Extracted text copied.");
    } catch {
      setAiNotice("Select the extracted text and copy it manually.");
    }
  }
  function clear() {
    Object.values(previews.current).forEach((url) => URL.revokeObjectURL(url));
    Object.keys(previews.current).forEach((key) => delete previews.current[key]);
    serial.current++;
    request.current?.abort();
    setForm(emptyLicenseForm());
    setDocuments({});
    setAiNotice("");
    setResult(null);
    setError("");
    setBusy("");
    setProgress(null);
    setConfirmed(false);
    setPanel("fields");
  }
  function check(event) {
    event.preventDefault();
    setError("");
    if (!confirmed) return;
    setResult({ form: { ...form }, ...validateLicenseForm(form) });
    setPanel("results");
    setReviewTab("results");
  }
  async function download() {
    setReportBusy(true);
    try {
      const { downloadValidationPdf } = await import("./licenseRules/pdfReport");
      downloadValidationPdf(result.form, result);
    } catch {
      setError("The PDF report could not be created. Please try again.");
    } finally {
      if (alive.current) setReportBusy(false);
    }
  }
  const scope = form.verificationScope;
  function uploadControl(side) {
    return (
      <label className={(documents[side] ? "lc-reupload" : "lc-upload") + (busy ? " is-busy" : "")}>
        <Upload size={documents[side] ? 14 : 22} />
        <strong>{documents[side] ? "Reupload " + side : "Upload " + side + " image or PDF"}</strong>
        {!documents[side] && <small>PDF, JPG or PNG · 8 MB · up to 5 PDF pages</small>}
        <input
          type="file"
          aria-label={"Upload license " + side}
          accept="application/pdf,image/jpeg,image/png"
          disabled={!!busy}
          onChange={(event) => {
            upload(side, event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
    );
  }
  function fields(side, definitions) {
    return (
      <section className="lc-card">
        <div className="lc-section-title">
          <span>{side === "front" ? "01" : "02"}</span>
          <div>
            <h2>{side === "front" ? "Front of card" : "Back of card"}</h2>
            <p>Upload to fill fields, then compare each value with the document.</p>
          </div>
        </div>
        <div className="lc-fields">
          {definitions
            .filter(
              ([key]) =>
                !(
                  ["secretaryOfState", "documentDiscriminator"].includes(key) &&
                  form.issuingState !== "IL"
                ) && !(key === "txDirectorName" && form.issuingState !== "TX")
            )
            .map(([key, label, type]) => (
              <label key={key} htmlFor={"lc-" + key}>
                <span>
                  {label}
                  {documents[side]?.fields[key] && (
                    <small>
                      {form[key] === documents[side].fields[key] ? "Detected" : "Edited"}
                    </small>
                  )}
                </span>
                {key === "sex" ? (
                  <select
                    id={"lc-" + key}
                    disabled={!!busy}
                    value={form[key]}
                    onChange={(e) => change(key, e.target.value)}
                  >
                    <option value="">Confirm printed marker</option>
                    <option>M</option>
                    <option>F</option>
                    <option>X</option>
                  </select>
                ) : (
                  <input
                    id={"lc-" + key}
                    type={type || "text"}
                    maxLength={120}
                    autoComplete="off"
                    disabled={!!busy}
                    value={form[key]}
                    onChange={(e) => change(key, e.target.value)}
                    placeholder="Not detected / enter printed value"
                  />
                )}
              </label>
            ))}
        </div>
      </section>
    );
  }
  return (
    <section className="license-checker" aria-label="Document Check workspace" data-panel={panel}>
      <p className="lc-boundary">
        <AlertTriangle size={19} />
        <span>
          These are printed-field consistency checks, not proof of authenticity or work eligibility.
          Review the printed values before checking. Visual features require your confirmation.
        </span>
      </p>
      <nav className="lc-panel-tabs" aria-label="Document workspace panels">
        <button type="button" aria-pressed={panel === "fields"} onClick={() => setPanel("fields")}>
          Document fields
        </button>
        <button
          type="button"
          aria-pressed={panel === "results"}
          onClick={() => setPanel("results")}
        >
          {busy ? "Reading document..." : "Document & results"}
        </button>
      </nav>
      <div className="lc-layout">
        <form id="lc-license-form" onSubmit={check}>
          <section className="lc-card lc-controls">
            <label>
              Issuing state
              <select
                aria-label="Issuing state"
                required
                disabled={!!busy}
                value={form.issuingState}
                onChange={(e) => change("issuingState", e.target.value)}
              >
                <option value="">Detect from upload or select state</option>
                {Object.entries(stateNames).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name} ({code})
                  </option>
                ))}
              </select>
            </label>
            <fieldset disabled={!!busy}>
              <legend>Compare</legend>
              {[
                ["front", "Front only"],
                ["back", "Back only"],
                ["both", "Front + back"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={scope === value}
                  onClick={() => change("verificationScope", value)}
                >
                  {label}
                </button>
              ))}
            </fieldset>
            <div className="lc-ai-option">
              <label className="lc-checkbox">
                <input
                  type="checkbox"
                  checked={aiEnabled}
                  disabled={!!busy || !aiReady}
                  onChange={(e) => {
                    setAiEnabled(e.target.checked);
                    if (e.target.checked) refreshAi();
                  }}
                />
                AI-assisted auto-fill
                {!aiReady && (
                  <small>Sign in with recruiting access; server AI must be configured.</small>
                )}
              </label>
              {aiEnabled && Object.keys(documents).length > 0 && (
                <button type="button" disabled={!!busy} onClick={refreshAi}>
                  <RotateCcw size={12} />
                  Refresh AI fields
                </button>
              )}
              {aiEnabled && (
                <small>
                  Uploads send the first-page image to OpenAI for field extraction. Review before
                  using.
                </small>
              )}
            </div>
          </section>

          <div
            className="lc-fields-scroll"
            tabIndex={0}
            role="region"
            aria-label="Editable document fields"
          >
            {scope !== "back" && fields("front", frontFields)}
            {scope !== "front" && fields("back", backFields)}
            {scope !== "back" && (
              <section className="lc-card lc-visual-details">
                <h2>Confirm visual details</h2>
                <p>
                  These settings are manual observations. They are not inferred from a photo or
                  assumed when OCR cannot read them.
                </p>
                <label className="lc-checkbox">
                  <input
                    type="checkbox"
                    disabled={!!busy}
                    checked={form.limitedTerm}
                    onChange={(e) => change("limitedTerm", e.target.checked)}
                  />
                  Limited Term is printed on the card
                </label>
                {form.issuingState === "GA" && (
                  <label className="lc-checkbox">
                    <input
                      type="checkbox"
                      disabled={!!busy}
                      checked={form.realId}
                      onChange={(e) => change("realId", e.target.checked)}
                    />
                    REAL ID star is visible
                  </label>
                )}
                {form.issuingState === "TX" && (
                  <label>
                    REAL ID star appearance
                    <select
                      disabled={!!busy}
                      value={form.txStarColor}
                      onChange={(e) => change("txStarColor", e.target.value)}
                    >
                      <option value="unknown">Unknown / not checked</option>
                      <option value="gold">Gold</option>
                      <option value="black">Black</option>
                      <option value="none">No star</option>
                    </select>
                  </label>
                )}
              </section>
            )}
          </div>
        </form>
        <aside
          className="lc-results"
          aria-label="License review results"
          data-view={
            busy || error || !Object.values(documents).some((item) => item.preview)
              ? "results"
              : reviewTab
          }
        >
          <div className="lc-document-uploads" aria-label="Document uploads">
            {scope !== "back" && uploadControl("front")}
            {scope !== "front" && uploadControl("back")}
          </div>
          <nav className="lc-review-tabs" aria-label="Document and results">
            <button
              type="button"
              aria-pressed={reviewTab === "document"}
              onClick={() => setReviewTab("document")}
            >
              Document
            </button>
            <button
              type="button"
              aria-pressed={reviewTab === "results"}
              onClick={() => setReviewTab("results")}
            >
              Results
            </button>
          </nav>
          {Object.values(documents).some((item) => item.preview) && (
            <section className="lc-pinned-preview" aria-label="Pinned uploaded document">
              <div className="lc-preview-toolbar">
                <div>
                  {["front", "back"]
                    .filter((side) => documents[side]?.preview)
                    .map((side) => (
                      <button
                        type="button"
                        key={side}
                        aria-pressed={previewSide === side}
                        onClick={() => setPreviewSide(side)}
                      >
                        {side === "front" ? "Front" : "Back"}
                      </button>
                    ))}
                </div>
                {reviewTab !== "text" && (
                  <button type="button" aria-pressed={false} onClick={() => setReviewTab("text")}>
                    Text
                  </button>
                )}
                <a href={documents[previewSide]?.preview} target="_blank" rel="noopener noreferrer">
                  Open full size
                </a>
              </div>
              {documents[previewSide]?.preview && (
                <img
                  src={documents[previewSide].preview}
                  alt={previewSide + " uploaded document"}
                />
              )}
              <small>First page | {documents[previewSide]?.name}</small>
            </section>
          )}
          <section className="lc-extracted-text" aria-label="Extracted document text">
            <div className="lc-preview-toolbar">
              <div>
                {["front", "back"]
                  .filter((side) => documents[side])
                  .map((side) => (
                    <button
                      type="button"
                      key={side}
                      aria-pressed={previewSide === side}
                      onClick={() => setPreviewSide(side)}
                    >
                      {side === "front" ? "Front" : "Back"}
                    </button>
                  ))}
              </div>
              {reviewTab === "text" && (
                <button type="button" aria-pressed={true} onClick={() => setReviewTab("document")}>
                  Text
                </button>
              )}
              <button type="button" disabled={!displayedText} onClick={copyText}>
                Copy text
              </button>
            </div>
            <p>
              {aiEnabled
                ? "AI transcription of the uploaded image."
                : "Text read directly from the document (PDF text or local OCR)."}{" "}
              Select any value to copy it into the fields.
            </p>
            <textarea
              readOnly
              aria-label="Text read from document"
              value={displayedText}
              placeholder={
                aiEnabled
                  ? "AI text is not available yet. Refresh AI fields or turn off AI to view local document text."
                  : "No readable text detected. Try a clearer document."
              }
            />
          </section>
          <div className="lc-findings">
            {aiNotice && (
              <p className="lc-ai-notice" role="status">
                {aiNotice}
              </p>
            )}
            {error && (
              <p className="lc-error" role="alert">
                {error}
              </p>
            )}
            {busy && (
              <div className="lc-card lc-progress" role="status">
                <LoaderCircle className="lc-spin" size={30} />
                <h2>{progress?.label || "Preparing document reader"}</h2>
                <p>{progress?.status || "Reading your document locally..."}</p>
                <progress
                  max="1"
                  value={progress?.progress || 0}
                  aria-label="Document extraction progress"
                />
                <button type="button" onClick={() => request.current?.abort()}>
                  Cancel reading
                </button>
              </div>
            )}
            {!result && !busy && (
              <div className="lc-card lc-empty">
                <FileText size={42} />
                <h2>Your document, clearly reviewed</h2>
                <p>
                  Upload the available sides, review the detected fields, and run the checks. You
                  can also enter unreadable values manually.
                </p>
                <ol>
                  <li>Upload an image or PDF</li>
                  <li>Correct and confirm the fields</li>
                  <li>Review grouped findings</li>
                </ol>
              </div>
            )}
            {result && (
              <>
                <section className={"lc-card lc-outcome " + result.status} aria-live="polite">
                  <CheckCircle2 size={28} />
                  <span className="lc-mode-label">
                    {result.form.verificationScope === "front"
                      ? "Front only"
                      : result.form.verificationScope === "back"
                        ? "Back only"
                        : "Front + back"}
                  </span>
                  <h2>
                    {result.status === "passed"
                      ? "Passed consistency checks"
                      : result.status === "failed"
                        ? "Inconsistencies found"
                        : "Manual review needed"}
                  </h2>
                  <p>
                    {stateNames[result.form.issuingState]} ·{" "}
                    {result.checks.filter((item) => item.result === "pass").length} checks passed ·
                    Printed-field coverage only
                  </p>
                  <small>
                    Originality and identity remain unverified. An absent or unreadable value may
                    cause a review flag.
                  </small>
                  <button type="button" onClick={download} disabled={reportBusy}>
                    {reportBusy ? (
                      <LoaderCircle className="lc-spin" size={16} />
                    ) : (
                      <Download size={16} />
                    )}
                    Download PDF summary
                  </button>
                </section>
                <section className="lc-card lc-submitted">
                  <h2>Submitted values</h2>
                  <div>
                    {(result.form.verificationScope === "front"
                      ? frontFields
                      : result.form.verificationScope === "back"
                        ? backFields
                        : [...frontFields, ...backFields]
                    )
                      .filter(
                        ([key]) =>
                          [
                            "licenseNumber",
                            "dateOfBirth",
                            "backLicenseNumber",
                            "backDateOfBirth",
                          ].includes(key) && result.form[key]
                      )
                      .map(([key, label]) => (
                        <p key={key}>
                          <small>{label}</small>
                          <strong>
                            {key.toLowerCase().includes("number")
                              ? "****" + result.form[key].replace(/-/g, "").slice(-4)
                              : "**/**/****"}
                          </strong>
                        </p>
                      ))}
                  </div>
                </section>
                {[
                  ["front", "Front checks"],
                  [
                    "front_back",
                    result?.form.verificationScope === "back"
                      ? "Back checks"
                      : "Front vs. back checks",
                  ],
                ].map(
                  ([group, title]) =>
                    result.checks.some((item) => item.group === group) && (
                      <section key={group} className="lc-card">
                        <h2>{title}</h2>
                        <ul className="lc-checks">
                          {result.checks
                            .filter((item) => item.group === group)
                            .map((item) => (
                              <li key={item.id} className={item.result}>
                                <span>
                                  {item.result === "pass" ? (
                                    <CheckCircle2 size={19} />
                                  ) : (
                                    <AlertTriangle size={19} />
                                  )}
                                </span>
                                <div>
                                  <h3>
                                    {item.name}
                                    <small>
                                      {item.result === "skipped" ? "Not assessed" : item.result}
                                    </small>
                                  </h3>
                                  <p>{item.detail}</p>
                                  {item.heuristic && (
                                    <small>Heuristic rule — confirm manually</small>
                                  )}
                                </div>
                              </li>
                            ))}
                        </ul>
                      </section>
                    )
                )}
              </>
            )}
          </div>
          <section className="lc-form-footer">
            <label className="lc-checkbox">
              <input
                type="checkbox"
                checked={confirmed}
                disabled={!!busy}
                onChange={(e) => {
                  setConfirmed(e.target.checked);
                  setResult(null);
                }}
              />
              I checked these values against the document.
            </label>
            <div className="lc-actions">
              <button type="button" onClick={clear} disabled={reportBusy}>
                <RotateCcw size={16} />
                Clear session
              </button>
              <button
                type="submit"
                form="lc-license-form"
                className="lc-primary"
                disabled={!!busy || !confirmed || !form.issuingState}
              >
                <ShieldCheck size={17} />
                Check consistency
              </button>
            </div>
          </section>
        </aside>
      </div>
      <footer className="lc-footer">
        Review values before confirming. Clear your session when finished.
      </footer>
    </section>
  );
}
