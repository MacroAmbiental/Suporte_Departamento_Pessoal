import { useState } from "react";
import { X } from "lucide-react";
import ModalPortal from "@/modules/shared/ModalPortal";
import type { WorkScheduleDay } from "@/types/domain";
import type { HorariosSecullum } from "./horariosSecullum";
import { dayMinutes, hoursLabel, JOURNEY_PRESETS, journeyIssues, WEEK, weekMinutes, type WorkJourney } from "./workJourneyModel";

export type JourneyDraft = Pick<WorkJourney, "name" | "days" | "secullumNumber" | "active">;
type Props = {
  journey?: WorkJourney;
  /** Jornada nova já preenchida (criada a partir do Secullum). */
  initial?: JourneyDraft;
  names: string[];
  referenceDate: string;
  secullum: HorariosSecullum | null;
  onSave: (draft: JourneyDraft) => Promise<void>;
  onClose: () => void;
};

const timeFields = [["start", "entrada"], ["breakStart", "início do intervalo"], ["breakEnd", "fim do intervalo"], ["end", "saída"]] as const;
const dayOff = (day: string): WorkScheduleDay => ({ day, enabled: false, start: "", breakStart: "", breakEnd: "", end: "" });

export default function JourneyEditor({ journey, initial, names, referenceDate, secullum, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<JourneyDraft>(() => journey
    ? { name: journey.name, days: journey.days.map((day) => ({ ...day })), secullumNumber: journey.secullumNumber || "", active: journey.active }
    : initial || { name: "", days: WEEK.map(dayOff), secullumNumber: "", active: true });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const issues = journeyIssues(draft.days, referenceDate);

  const updateDay = (index: number, patch: Partial<WorkScheduleDay>) =>
    setDraft((current) => ({ ...current, days: current.days.map((day, i) => (i === index ? { ...day, ...patch } : day)) }));

  async function save() {
    const name = draft.name.trim();
    if (!name) return setError("Informe o nome da jornada.");
    if (names.some((other) => other.toLowerCase() === name.toLowerCase())) return setError("Já existe uma jornada com este nome.");
    const incomplete = draft.days.find((day) => day.enabled && (!dayMinutes(day) || Boolean(day.breakStart) !== Boolean(day.breakEnd)));
    if (incomplete) return setError(`Complete os horários de ${incomplete.day}.`);
    if (!weekMinutes(draft.days)) return setError("Marque pelo menos um dia de trabalho.");
    setSaving(true);
    setError("");
    try {
      await onSave({ ...draft, name, days: draft.days.map((day) => (day.enabled ? day : dayOff(day.day))) });
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível salvar a jornada.");
      setSaving(false);
    }
  }

  return (
    <ModalPortal className="modal-backdrop" role="presentation">
      <div className="modal-panel journey-modal" role="dialog" aria-modal="true" aria-labelledby="journey-editor-title">
        <div className="modal-header">
          <h2 id="journey-editor-title">{journey ? "Editar jornada" : "Nova jornada"}</h2>
          <button className="icon-button" type="button" aria-label="Fechar" disabled={saving} onClick={onClose}><X size={18} /></button>
        </div>
        {journey ? <p className="muted">Mudar aqui não altera quem já está nesta jornada. Para isso, use "Trocar jornada" depois de salvar.</p> : initial ? <p className="muted">Horário trazido do Secullum. Confira e salve.</p> : (
          <div className="journey-presets">
            <span>Começar de:</span>
            {JOURNEY_PRESETS.map((preset) => (
              <button className="journey-chip" type="button" key={preset.name} onClick={() => setDraft((current) => ({ ...current, name: preset.name, days: preset.days.map((day) => ({ ...day })) }))}>{preset.name}</button>
            ))}
          </div>
        )}
        <div className="journey-form-row">
          <label className="field">Nome<input value={draft.name} maxLength={80} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
          <label className="field">Horário no Secullum
            {secullum ? (
              <select value={draft.secullumNumber} onChange={(event) => setDraft({ ...draft, secullumNumber: event.target.value })}>
                <option value="">Não ligado</option>
                {draft.secullumNumber && !secullum.horarios.some((item) => item.numero === draft.secullumNumber) ? <option value={draft.secullumNumber}>{draft.secullumNumber} (não encontrado)</option> : null}
                {secullum.horarios.map((item) => <option key={item.numero} value={item.numero}>{item.numero} · {item.descricao}</option>)}
              </select>
            ) : <input inputMode="numeric" placeholder="Número" value={draft.secullumNumber} onChange={(event) => setDraft({ ...draft, secullumNumber: event.target.value.replace(/\D/g, "") })} />}
          </label>
          {journey ? <label className="journey-check"><input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} /> Ativa</label> : null}
        </div>
        <div className="journey-scroll">
          <table className="data-table journey-table">
            <thead><tr><th>Dia</th><th>Trabalha</th><th>Entrada</th><th>Início intervalo</th><th>Fim intervalo</th><th>Saída</th><th>Horas</th></tr></thead>
            <tbody>
              {draft.days.map((day, index) => (
                <tr key={day.day}>
                  <td><strong>{day.day}</strong></td>
                  <td><input type="checkbox" aria-label={`Trabalha ${day.day}`} checked={day.enabled} onChange={(event) => updateDay(index, { enabled: event.target.checked })} /></td>
                  {timeFields.map(([field, label]) => (
                    <td key={field}><input type="time" aria-label={`${day.day}: ${label}`} value={day[field]} disabled={!day.enabled} onChange={(event) => updateDay(index, { [field]: event.target.value })} /></td>
                  ))}
                  <td>{dayMinutes(day) ? hoursLabel(dayMinutes(day)) : day.enabled ? "—" : "Folga"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="journey-total">
          <strong>{hoursLabel(weekMinutes(draft.days))} por semana</strong>{" "}
          {weekMinutes(draft.days) ? issues.map((issue) => <span key={issue.text} className={`journey-tag is-${issue.level}`}>{issue.text}</span>) : null}
        </p>
        {error ? <p className="journey-error" role="alert">{error}</p> : null}
        <div className="form-actions">
          <button className="btn btn-ghost" type="button" disabled={saving} onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" type="button" disabled={saving} onClick={save}>{saving ? "Salvando..." : "Salvar jornada"}</button>
        </div>
      </div>
    </ModalPortal>
  );
}
