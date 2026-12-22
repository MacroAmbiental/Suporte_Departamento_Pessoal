import { useState } from "react";
import { ExternalLink, Paperclip, X } from "lucide-react";
import { openEmployeeDocumentFile } from "@/services/documentStorage";
import type { Employee } from "@/types/domain";
import { formatDate, formatDateTime, todayISO } from "@/utils/format";
import {
  FOLLOWUP_FILE_ACCEPT,
  addFollowupDocument,
  addFollowupEvent,
  followupChannelLabels,
  followupDocumentTypes,
  followupKindLabels,
  followupResultOptions,
  useFollowupEvents,
  type FollowupChannel,
  type FollowupEvent,
  type FollowupPerson,
  type FollowupSummary,
} from "../data/acompanhamento";
import "@/modules/hrControl/abandonment/abandonment.css";

type Tab = "contact" | "document" | "note";

// Acompanhamento do afastado (02/12/2026): registrar conversas/ligações, anexar
// documentos e ver o histórico (só inclusão, como no Processo de abandono).
export default function AcompanhamentoModal({ employee, subtitle, summary, person, canEdit, onClose }: {
  employee: Employee;
  subtitle: string;
  summary?: FollowupSummary;
  person: FollowupPerson;
  canEdit: boolean;
  onClose: () => void;
}) {
  const events = useFollowupEvents(employee.id);
  const today = todayISO();
  const [tab, setTab] = useState<Tab>("contact");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // contato
  const [contactDate, setContactDate] = useState(today);
  const [contactTime, setContactTime] = useState("");
  const [channel, setChannel] = useState<FollowupChannel>("call");
  const [result, setResult] = useState(followupResultOptions[0]);
  const [notes, setNotes] = useState("");
  // documento
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [documentType, setDocumentType] = useState(followupDocumentTypes[0]);
  const [documentNotes, setDocumentNotes] = useState("");
  // anotação
  const [noteText, setNoteText] = useState("");
  // correção
  const [correcting, setCorrecting] = useState<FollowupEvent | null>(null);
  const [correctionText, setCorrectionText] = useState("");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  function saveContact() {
    if (!contactDate || contactDate > today) return setError("Informe a data da conversa (não pode ser no futuro).");
    if (result === "Outro" && !notes.trim()) return setError("Escreva o que aconteceu.");
    const last = summary?.lastContactDate && summary.lastContactDate > contactDate ? undefined : contactDate;
    void run(async () => {
      await addFollowupEvent(employee, person, { kind: "contact", contactDate, contactTime, channel, result, notes: notes.trim() }, last);
      setNotes("");
      setContactTime("");
    });
  }

  function saveDocument() {
    if (!file) return setError("Escolha o arquivo.");
    void run(async () => {
      await addFollowupDocument(employee, person, file, documentType, documentNotes);
      setFile(null);
      setFileKey((key) => key + 1);
      setDocumentNotes("");
    });
  }

  function saveNote() {
    if (!noteText.trim()) return setError("Escreva a anotação.");
    void run(async () => {
      await addFollowupEvent(employee, person, { kind: "note", notes: noteText.trim() });
      setNoteText("");
    });
  }

  const list = events ?? [];

  return (
    <div className="hr-card-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="hr-card-modal abandonment-modal" role="dialog" aria-modal="true" aria-label={`Acompanhamento de ${employee.name}`}>
        <button className="hr-card-modal-close" type="button" aria-label="Fechar" onClick={onClose}><X size={20} /></button>
        <h2>Acompanhamento — {employee.name}</h2>
        <p className="abandonment-muted">{subtitle}</p>
        <div className="abandonment-summary">
          <span>{summary?.contacts || 0} contato(s)</span>
          <span>{summary?.documents || 0} documento(s)</span>
          <span>Último contato: {summary?.lastContactDate ? formatDate(summary.lastContactDate) : "—"}</span>
        </div>

        {error ? <p className="abandonment-error">{error}</p> : null}

        {canEdit ? (
          <div className="abandonment-box">
            <div className="afastados-tabs" role="tablist">
              {(["contact", "document", "note"] as Tab[]).map((item) => (
                <button key={item} type="button" role="tab" aria-selected={tab === item} className={`afastados-tab${tab === item ? " is-active" : ""}`}
                  onClick={() => { setTab(item); setError(""); }}>
                  {item === "contact" ? "Conversa / ligação" : item === "document" ? "Anexar documento" : "Anotação"}
                </button>
              ))}
            </div>

            {tab === "contact" ? (
              <>
                <div className="abandonment-form-row">
                  <label className="field">Data<input type="date" value={contactDate} max={today} onChange={(event) => setContactDate(event.target.value)} /></label>
                  <label className="field">Hora (opcional)<input type="time" value={contactTime} onChange={(event) => setContactTime(event.target.value)} /></label>
                  <label className="field">Meio
                    <select value={channel} onChange={(event) => setChannel(event.target.value as FollowupChannel)}>
                      {Object.entries(followupChannelLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="field">Resultado
                    <select value={result} onChange={(event) => setResult(event.target.value)}>
                      {followupResultOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </label>
                </div>
                <label className="field">O que foi conversado
                  <textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Ex.: liguei, ele disse que a perícia é dia 15/12 e que manda o comunicado do INSS pelo WhatsApp." />
                </label>
                <div className="hr-card-modal-actions">
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={saveContact}>{busy ? "Salvando..." : "Registrar contato"}</button>
                </div>
              </>
            ) : null}

            {tab === "document" ? (
              <>
                <div className="abandonment-form-row">
                  <label className="field">Tipo
                    <select value={documentType} onChange={(event) => setDocumentType(event.target.value)}>
                      {followupDocumentTypes.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </label>
                  <label className="field">Arquivo (PDF, foto, Word ou Excel, até 10 MB)
                    <input key={fileKey} type="file" accept={FOLLOWUP_FILE_ACCEPT} onChange={(event) => setFile(event.target.files?.[0] || null)} />
                  </label>
                </div>
                <label className="field">Observação (opcional)
                  <input value={documentNotes} onChange={(event) => setDocumentNotes(event.target.value)} placeholder="Ex.: laudo entregue pela esposa" />
                </label>
                <div className="hr-card-modal-actions">
                  <button type="button" className="btn btn-primary" disabled={busy || !file} onClick={saveDocument}>
                    <Paperclip size={15} /> {busy ? "Enviando..." : "Anexar"}
                  </button>
                </div>
              </>
            ) : null}

            {tab === "note" ? (
              <>
                <label className="field">Anotação
                  <textarea rows={3} value={noteText} onChange={(event) => setNoteText(event.target.value)} placeholder="Ex.: perícia remarcada pelo INSS para 10/01." />
                </label>
                <div className="hr-card-modal-actions">
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={saveNote}>{busy ? "Salvando..." : "Registrar anotação"}</button>
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        <h3 className="abandonment-timeline-title">Histórico</h3>
        <ol className="abandonment-timeline">
          {list.map((event) => {
            const corrected = list.find((other) => other.correctsEventId === event.id);
            return (
              <li key={event.id} className={`is-${event.kind === "document" ? "note" : event.kind}${corrected ? " is-corrected" : ""}`}>
                <header>
                  <b>{followupKindLabels[event.kind]}</b>
                  {event.contactDate ? <span>{formatDate(event.contactDate)}{event.contactTime ? ` às ${event.contactTime}` : ""}</span> : null}
                  {event.channel ? <span>{followupChannelLabels[event.channel]}</span> : null}
                  {event.result ? <span>{event.result}</span> : null}
                  {event.documentType ? <span>{event.documentType}</span> : null}
                  <time>{formatDateTime(event.createdAt)} · {event.createdBy?.name || "-"}</time>
                </header>
                {event.fileUrl ? (
                  <button type="button" className="abandonment-link" onClick={() => void openEmployeeDocumentFile(event.fileUrl || "", event.fileName)}>
                    <ExternalLink size={13} /> {event.fileName || "Abrir documento"}
                  </button>
                ) : null}
                {event.notes ? <p>{event.notes}</p> : null}
                {event.correctsEventId ? <small>Corrige o registro de {formatDateTime(list.find((other) => other.id === event.correctsEventId)?.createdAt)}</small> : null}
                {corrected ? <small>Este registro foi corrigido em {formatDateTime(corrected.createdAt)}.</small> : null}
                {canEdit && event.kind !== "correction" ? (
                  <button type="button" className="abandonment-link" onClick={() => { setCorrecting(event); setCorrectionText(""); }}>Corrigir</button>
                ) : null}
                {correcting?.id === event.id ? (
                  <div className="abandonment-correction">
                    <textarea rows={2} value={correctionText} onChange={(change) => setCorrectionText(change.target.value)} placeholder="O que estava errado e qual é a informação correta" />
                    <div className="hr-card-modal-actions">
                      <button type="button" className="btn btn-ghost" onClick={() => setCorrecting(null)}>Cancelar</button>
                      <button type="button" className="btn btn-primary" disabled={busy || !correctionText.trim()}
                        onClick={() => void run(() => addFollowupEvent(employee, person, { kind: "correction", correctsEventId: event.id, notes: correctionText.trim() }).then(() => setCorrecting(null)))}>
                        Registrar correção
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
          {events === null ? <li className="is-system"><p>Carregando histórico…</p></li> : null}
          {events !== null && !list.length ? <li className="is-system"><p>Nenhum registro ainda.</p></li> : null}
        </ol>
        <small className="abandonment-muted">Os registros não podem ser editados nem apagados. Para corrigir, use "Corrigir": a correção fica registrada junto ao original.</small>
      </section>
    </div>
  );
}
