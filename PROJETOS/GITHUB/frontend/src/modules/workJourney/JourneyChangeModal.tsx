import { useMemo, useState } from "react";
import { X } from "lucide-react";
import ModalPortal from "@/modules/shared/ModalPortal";
import type { Employee } from "@/types/domain";
import { legalStepOn, scheduleDaysOn } from "@/common/utils/workJourney";
import { formatDate } from "@/utils/format";
import { breakMinutes, dayBefore, dayMinutes, daysForEmployee, hoursLabel, journeyIssues, journeyPatch, scheduleKey, shortSchedule, weekMinutes, type WorkJourney } from "./workJourneyModel";

type Props = {
  employees: Employee[];
  journeys: WorkJourney[];
  today: string;
  initialJourneyId?: string;
  onApply: (updates: { employeeId: string; patch: Partial<Employee> }[], description: string) => Promise<number>;
  onClose: () => void;
};

const lunch = (days: Employee["workScheduleDays"]) => {
  const day = days?.find((item) => dayMinutes(item) && breakMinutes(item));
  return day ? ` · almoço ${day.breakStart}–${day.breakEnd}` : "";
};

export default function JourneyChangeModal({ employees, journeys, today, initialJourneyId, onApply, onClose }: Props) {
  const [journeyId, setJourneyId] = useState(initialJourneyId || (journeys.length === 1 ? journeys[0].id : ""));
  const [since, setSince] = useState(today);
  const [keepBreak, setKeepBreak] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const journey = journeys.find((item) => item.id === journeyId);
  const validDate = /^20\d{2}-\d{2}-\d{2}$/.test(since);

  const rows = useMemo(() => {
    if (!journey || !validDate) return [];
    return employees.map((employee) => {
      const current = scheduleDaysOn(employee, dayBefore(since));
      const next = daysForEmployee(journey.days, current, keepBreak);
      // Troca que já vale a partir de uma data posterior seria substituída: avisa.
      const overrides = Boolean(employee.workScheduleSince && employee.workScheduleSince > since);
      const same = !overrides && employee.workJourneyId === journey.id && scheduleKey(scheduleDaysOn(employee, since)) === scheduleKey(next);
      return { employee, current, next, same, overrides };
    });
  }, [employees, journey, since, keepBreak, validDate]);
  const changes = rows.filter((row) => !row.same);
  const issues = journey && validDate ? journeyIssues(journey.days, since) : [];
  const overrides = changes.filter((row) => row.overrides).length;
  const increased = changes.filter((row) => weekMinutes(row.current) > 0 && weekMinutes(row.next) > weekMinutes(row.current)).map((row) => row.employee.name);

  async function apply() {
    if (!journey || !changes.length) return;
    setSaving(true);
    setError("");
    try {
      await onApply(
        changes.map(({ employee, next }) => ({ employeeId: employee.id, patch: journeyPatch(employee, next, since, journey.id) })),
        `Jornada "${journey.name}" a partir de ${formatDate(since)} para ${changes.length} funcionário(s).`,
      );
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível trocar a jornada.");
      setSaving(false);
    }
  }

  return (
    <ModalPortal className="modal-backdrop" role="presentation">
      <div className="modal-panel journey-modal" role="dialog" aria-modal="true" aria-labelledby="journey-change-title">
        <div className="modal-header">
          <h2 id="journey-change-title">Trocar jornada de {employees.length} funcionário(s)</h2>
          <button className="icon-button" type="button" aria-label="Fechar" disabled={saving} onClick={onClose}><X size={18} /></button>
        </div>
        <div className="journey-form-row">
          <label className="field">Nova jornada
            <select value={journeyId} onChange={(event) => setJourneyId(event.target.value)}>
              <option value="">Escolha</option>
              {journeys.map((item) => <option key={item.id} value={item.id}>{item.name} ({hoursLabel(weekMinutes(item.days))})</option>)}
            </select>
          </label>
          <label className="field">Vale a partir de<input type="date" value={since} onChange={(event) => setSince(event.target.value)} /></label>
        </div>
        <label className="journey-check"><input type="checkbox" checked={keepBreak} onChange={(event) => setKeepBreak(event.target.checked)} /> Manter o horário de almoço de cada um</label>
        {validDate ? <p className="muted">Até {formatDate(dayBefore(since))} continua a jornada antiga. Limite nessa data: {legalStepOn(since).weeklyHours}h por semana, hora extra ÷ {legalStepOn(since).divisor}.</p> : null}
        {validDate && since < today ? <p className="journey-note">A data já passou. Confira no ponto os dias já salvos desde então: eles podem precisar ser salvos de novo.</p> : null}
        {issues.map((issue) => <p key={issue.text} className="journey-note">{issue.text}.</p>)}
        {increased.length ? <p className="journey-note">A carga semanal vai aumentar para {increased.length}: {increased.slice(0, 5).join(", ")}{increased.length > 5 ? "..." : ""}. Se não for o caso, desmarque antes de trocar.</p> : null}
        {overrides ? <p className="journey-note">{overrides} funcionário(s) têm uma troca com data posterior a esta. Ela será substituída.</p> : null}
        {journey && validDate ? (
          <div className="journey-scroll journey-preview">
            <table className="data-table journey-table">
              <thead><tr><th>Funcionário</th><th>Antes</th><th>Nova</th></tr></thead>
              <tbody>
                {rows.map(({ employee, current, next, same }) => (
                  <tr key={employee.id}>
                    <td><strong>{employee.name}</strong></td>
                    <td>{hoursLabel(weekMinutes(current))}<small>{shortSchedule(current) || "Sem horário"}{lunch(current)}</small></td>
                    <td>{same ? "Já está nesta jornada" : <>{hoursLabel(weekMinutes(next))}<small>{shortSchedule(next)}{lunch(next)}</small></>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <p className="muted">O Secullum não é alterado por aqui. Troque lá com a mesma data e confira na aba Secullum.</p>
        {error ? <p className="journey-error" role="alert">{error}</p> : null}
        <div className="form-actions">
          <button className="btn btn-ghost" type="button" disabled={saving} onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" type="button" disabled={saving || !changes.length} onClick={apply}>{saving ? "Gravando..." : `Trocar jornada de ${changes.length}`}</button>
        </div>
      </div>
    </ModalPortal>
  );
}
