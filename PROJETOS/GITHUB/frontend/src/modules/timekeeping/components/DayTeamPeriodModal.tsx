// Janela "Equipe do dia por período" do Controle de ponto (22/12/2026).
import { useMemo, useState } from "react";
import { CalendarRange, Check, Trash2, X } from "lucide-react";
import ModalPortal from "@/modules/shared/ModalPortal";
import MultiSelect from "@/common/components/MultiSelect";
import { avisar } from "@/common/movimento/avisos";
import { formatDate } from "@/utils/format";
import type { Employee, Team } from "@/types/domain";
import {
  createDayTeamPeriod,
  removeDayTeamPeriod,
  useDayTeamPeriods,
  type DayTeamPeriod,
} from "../data/dayTeamPeriods";

type Props = {
  onClose: () => void;
  employees: Employee[];
  teams: Team[];
  employeeTeamId: (employee: Employee) => string;
  initialDate: string;
  userName: string;
};

const byLabel = (left: { label: string }, right: { label: string }) => left.label.localeCompare(right.label, "pt-BR");

export default function DayTeamPeriodModal({ onClose, employees, teams, employeeTeamId, initialDate, userName }: Props) {
  const periods = useDayTeamPeriods();
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [realTeamIds, setRealTeamIds] = useState<string[]>([]);
  const [teamId, setTeamId] = useState("");
  const [startDate, setStartDate] = useState(initialDate);
  const [endDate, setEndDate] = useState(initialDate);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const teamName = (id: string) => teams.find((team) => team.id === id)?.name?.trim() || "";
  const employeeName = (id: string) => employees.find((employee) => employee.id === id)?.name || "Funcionário removido";

  const realTeamOptions = useMemo(() => {
    const ids = new Set(employees.map(employeeTeamId).filter(Boolean));
    return [...ids].map((id) => ({ value: id, label: teamName(id) || id })).sort(byLabel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employees, employeeTeamId, teams]);

  const teamOptions = useMemo(() => teams
    .filter((team) => team.active !== false && team.name?.trim())
    .map((team) => ({ value: team.id, label: team.name.trim() }))
    .sort(byLabel), [teams]);

  const employeeOptions = useMemo(() => employees
    .filter((employee) => !realTeamIds.length || realTeamIds.includes(employeeTeamId(employee)))
    .map((employee) => ({ value: employee.id, label: employee.name }))
    .sort(byLabel), [employees, realTeamIds, employeeTeamId]);

  function chooseRealTeams(next: string[]) {
    setRealTeamIds(next);
    // Escolher a equipe real já marca todo mundo dela; dá para desmarcar quem fica.
    setEmployeeIds(employees.filter((employee) => next.includes(employeeTeamId(employee))).map((employee) => employee.id));
  }

  const invalid = !employeeIds.length ? "Escolha quem vai trabalhar em outra equipe."
    : !teamId ? "Escolha a equipe do dia."
      : !startDate || !endDate ? "Informe o período."
        : endDate < startDate ? "A data final está antes da inicial." : "";

  async function save() {
    if (invalid || busy) return;
    setBusy(true);
    try {
      const { updatedPoints } = await createDayTeamPeriod({
        employeeIds, teamId, teamName: teamName(teamId), startDate, endDate, notes: notes.trim(), createdBy: userName,
      });
      avisar({
        tipo: "sucesso",
        titulo: "Período salvo.",
        texto: updatedPoints
          ? `${updatedPoints} ponto(s) já salvo(s) no período passaram para ${teamName(teamId)}.`
          : `Os dias do período vão abrir com ${teamName(teamId)} como equipe do dia.`,
      });
      setEmployeeIds([]);
      setRealTeamIds([]);
      setNotes("");
    } catch (caught) {
      avisar({ tipo: "erro", titulo: "Período não salvo.", texto: caught instanceof Error ? caught.message : undefined });
    } finally {
      setBusy(false);
    }
  }

  async function remove(period: DayTeamPeriod) {
    if (busy) return;
    setBusy(true);
    try {
      const reverted = await removeDayTeamPeriod(period);
      avisar({
        tipo: "sucesso",
        titulo: "Período removido.",
        texto: reverted ? `${reverted} ponto(s) já salvo(s) voltaram para a equipe real.` : undefined,
      });
    } catch (caught) {
      avisar({ tipo: "erro", titulo: "Período não removido.", texto: caught instanceof Error ? caught.message : undefined });
    } finally {
      setBusy(false);
    }
  }

  const ordered = [...periods].sort((left, right) => right.startDate.localeCompare(left.startDate));

  return (
    <ModalPortal className="modal-backdrop" role="presentation">
      <div className="modal-panel wizard-card" style={{ maxWidth: 820, width: "100%" }} data-testid="day-team-period-modal">
        <div className="modal-header">
          <h2><CalendarRange size={18} /> Equipe do dia por período</h2>
          <button className="icon-button" type="button" disabled={busy} onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <p className="panel-subtitle" style={{ padding: "0 4px 10px" }}>
          Para quem vai trabalhar com outra equipe por alguns dias, como nas férias da equipe real.
          Os dias já salvos no período mudam na hora e os próximos já abrem com essa equipe.
          A equipe real não muda.
        </p>

        <div className="form-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <label className="field">
            <span>Equipe real (opcional, marca todos dela)</span>
            <MultiSelect label="Equipe real" showLabel={false} options={realTeamOptions} value={realTeamIds} onChange={chooseRealTeams} placeholder="Equipe real" />
          </label>
          <label className="field">
            <span>Funcionários</span>
            <MultiSelect label="Funcionários" showLabel={false} options={employeeOptions} value={employeeIds} onChange={setEmployeeIds} placeholder="Funcionários" />
          </label>
          <label className="field">
            <span>Equipe do dia</span>
            <select className="input" value={teamId} onChange={(event) => setTeamId(event.target.value)}>
              <option value="">Escolha a equipe</option>
              {teamOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label className="field">
              <span>De</span>
              <input className="input" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </label>
            <label className="field">
              <span>Até</span>
              <input className="input" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </label>
          </div>
          <label className="field" style={{ gridColumn: "1 / -1" }}>
            <span>Observação (opcional)</span>
            <input className="input" value={notes} maxLength={160} onChange={(event) => setNotes(event.target.value)} placeholder="Ex.: férias da equipe real" />
          </label>
        </div>

        <div className="form-actions" style={{ marginTop: 14, justifyContent: "space-between", alignItems: "center" }}>
          <span className="muted" style={{ fontSize: 12 }}>{invalid || `${employeeIds.length} funcionário(s) com ${teamName(teamId)} de ${formatDate(startDate)} a ${formatDate(endDate)}.`}</span>
          <button className="btn btn-primary" type="button" disabled={Boolean(invalid) || busy} onClick={() => void save()}>
            <Check size={16} /> {busy ? "Salvando..." : "Salvar período"}
          </button>
        </div>

        <h3 style={{ margin: "18px 4px 8px", fontSize: 14 }}>Períodos lançados</h3>
        <div style={{ maxHeight: 260, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, padding: 2 }}>
          {!ordered.length ? <p className="muted" style={{ margin: 4 }}>Nenhum período lançado.</p> : ordered.map((period) => (
            <article key={period.id} style={{ border: "1px solid var(--border, #e2e8f0)", borderRadius: 10, padding: "10px 12px", display: "flex", gap: 12, alignItems: "flex-start" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{period.teamName}</strong>{" "}
                <span className="muted">de {formatDate(period.startDate)} a {formatDate(period.endDate)}</span>
                <div style={{ fontSize: 12, marginTop: 4 }}>{period.employeeIds.map(employeeName).join(", ")}</div>
                {period.notes || period.createdBy ? (
                  <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                    {[period.notes, period.createdBy ? `Lançado por ${period.createdBy}` : ""].filter(Boolean).join(". ")}
                  </div>
                ) : null}
              </div>
              <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => void remove(period)} title="Remove o período; os dias já salvos com essa equipe voltam para a equipe real.">
                <Trash2 size={15} /> Remover
              </button>
            </article>
          ))}
        </div>
      </div>
    </ModalPortal>
  );
}
