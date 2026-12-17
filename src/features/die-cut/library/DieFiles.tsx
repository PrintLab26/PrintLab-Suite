import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import { DieOperationError, type DieAttachment, type DieLibraryProvider } from "../infrastructure/supabaseDieAdapter";
import { errorMessage } from "./libraryProvider";
import { useLibraryText } from "./libraryText";
import { useI18n } from "../../../shared/i18n/I18nContext";

const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPTED = /\.(pdf|png|jpe?g|webp)$/i;

function formatSize(bytes: number, locale: string) {
  const megabytes = bytes / (1024 * 1024);
  return megabytes >= 1 ? `${megabytes.toLocaleString(locale, { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString(locale)} KB`;
}

// Die files (slice 6, architecture §9, D-184). Any signed-in user lists and
// downloads through one-minute private links; holders of dies.designs_edit add
// files through the checking upload function and archive or restore versions.
// The browser pre-checks the name and size for a quick message; the server
// function is the authority on type and size.
export function DieFiles({ dieId, archivedDie, provider, canEdit, onChanged }: {
  dieId: string; archivedDie: boolean; provider: DieLibraryProvider; canEdit: boolean; onChanged: () => void;
}) {
  const text = useLibraryText();
  const { language } = useI18n();
  const locale = language === "da" ? "da-DK" : "en-GB";
  const [showArchived, setShowArchived] = useState(false);
  const [files, setFiles] = useState<DieAttachment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<"none" | "add" | { archive: DieAttachment }>("none");
  // One operation id per opened upload form: a retry registers the same file once.
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());
  const [label, setLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const reload = useCallback(async () => {
    try { setFiles(await provider.listAttachments(dieId, showArchived)); setFailed(false); } catch { setFailed(true); }
  }, [provider, dieId, showArchived]);

  useEffect(() => {
    let active = true;
    provider.listAttachments(dieId, showArchived).then((list) => { if (active) { setFiles(list); setFailed(false); } }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [provider, dieId, showArchived]);

  const replaces = label.trim() !== "" && (files ?? []).some((item) => item.logicalName.toLowerCase() === label.trim().replace(/\s+/g, " ").toLowerCase());

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = reason.trim();
    if (mode === "add" && (!label.trim() || !file || !ACCEPTED.test(file.name) || file.size === 0 || file.size > MAX_BYTES)) { setMessage(text.fileInvalid); return; }
    if (typeof mode === "object" && !note) { setMessage(text.reasonRequired); return; }
    setBusy(true); setMessage("");
    try {
      if (mode === "add" && file) await provider.uploadAttachment({ operationId, dieId, logicalName: label.trim(), file });
      else if (typeof mode === "object") await provider.setAttachmentArchived({ attachmentId: mode.archive.id, expectedVersion: mode.archive.version, archived: !mode.archive.archived, reason: note });
      setMode("none");
      await reload();
      onChanged();
    } catch (error) {
      const code = error instanceof DieOperationError ? error.code : "FAILED";
      setMessage(code === "FAILED" && mode === "add" ? text.uncertain : errorMessage(text, error));
    } finally { setBusy(false); }
  }

  async function download(item: DieAttachment) {
    setMessage("");
    try { window.open(await provider.attachmentLink(item), "_blank", "noopener"); } catch { setMessage(text.downloadFailed); }
  }

  return <section className="dl-files" aria-labelledby={`dl-files-${dieId}`}>
    <h3 id={`dl-files-${dieId}`}>{text.filesTitle}</h3>
    <p className="dl-muted-text">{text.filesLead}</p>
    <div className="dl-card-actions">
      {canEdit && !archivedDie && <button type="button" className="dl-button" disabled={busy} aria-expanded={mode === "add"}
        onClick={() => { setMode("add"); setOperationId(crypto.randomUUID()); setLabel(""); setFile(null); setMessage(""); }}>{text.addFile}</button>}
      <label className="dl-check"><input type="checkbox" checked={showArchived} onChange={(event) => { setShowArchived(event.target.checked); }} /> {text.showArchivedFiles}</label>
    </div>
    {mode !== "none" && <form className="dl-form" onSubmit={(event) => { void submit(event); }}>
      {mode === "add" && <>
        <label className="dl-field"><span>{text.fileLabel}</span><input value={label} maxLength={120} list={`dl-file-names-${dieId}`} onChange={(event) => { setLabel(event.target.value); }} /></label>
        <datalist id={`dl-file-names-${dieId}`}>{[...new Set((files ?? []).map((item) => item.logicalName))].map((name) => <option key={name} value={name} />)}</datalist>
        <label className="dl-field"><span>{text.chooseFile}</span><input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
          onChange={(event) => { setFile(event.target.files?.[0] ?? null); }} /></label>
        {replaces && <p className="dl-notice" role="note">{text.replacesFile}</p>}
      </>}
      {typeof mode === "object" && <>
        <p className="dl-meta"><strong>{mode.archive.logicalName}</strong><span>{text.fileVersion} {mode.archive.versionNo}</span><span>{mode.archive.fileName}</span></p>
        <label className="dl-field"><span>{text.reason}</span><input value={reason} maxLength={500} onChange={(event) => { setReason(event.target.value); }} /></label>
      </>}
      <div className="dl-card-actions">
        <button type="submit" className="dl-button dl-primary" disabled={busy}>
          {mode === "add" ? text.upload : typeof mode === "object" && mode.archive.archived ? text.restoreFile : text.archiveFile}</button>
        <button type="button" className="dl-button" disabled={busy} onClick={() => { setMode("none"); setMessage(""); }}>{text.cancel}</button>
      </div>
    </form>}
    {message && <p role="alert" className="dl-error">{message}</p>}
    {failed && <p role="alert" className="dl-error">{text.loadFailed}</p>}
    {files?.length === 0 && <p>{text.noFiles}</p>}
    {files && files.length > 0 && <ul className="dl-file-list">
      {files.map((item) => <li key={item.id} className="dl-file">
        <div className="dl-alert-main">
          <p><strong>{item.logicalName}</strong> · {text.fileVersion} {item.versionNo}
            {item.latest && <> <span className="dl-badge dl-ok">{text.latestVersion}</span></>}
            {item.archived && <> <span className="dl-badge dl-muted">{text.archived}</span></>}</p>
          <p className="dl-meta"><span>{item.fileName}</span><span>{formatSize(item.sizeBytes, locale)}</span>
            <span>{text.uploadedBy} {item.uploadedByName}</span><time dateTime={item.uploadedAt}>{new Date(item.uploadedAt).toLocaleString(locale)}</time></p>
        </div>
        <div className="dl-card-actions">
          <button type="button" className="dl-button" onClick={() => { void download(item); }}>{text.download}</button>
          {canEdit && <button type="button" className="dl-button" disabled={busy}
            onClick={() => { setMode({ archive: item }); setReason(""); setMessage(""); }}>{item.archived ? text.restoreFile : text.archiveFile}</button>}
        </div>
      </li>)}
    </ul>}
  </section>;
}
