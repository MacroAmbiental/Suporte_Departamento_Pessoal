import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { Employee } from "@/types/domain";
import { diasDoHorario, type HorariosSecullum } from "./horariosSecullum";
import type { JourneyDraft } from "./JourneyEditor";
import { hoursLabel, shortSchedule, weekMinutes, type WorkJourney } from "./workJourneyModel";

type Props = {
  employees: Employee[];
  journeys: WorkJourney[];
  secullum: HorariosSecullum | null;
  loading: boolean;
  error: string;
  onLoad: () => void;
  /** Ausentes = usuário sem permissão para a ação. */
  onCreate?: (draft: JourneyDraft) => void;
  onBring?: (journey: WorkJourney, employees: Employee[]) => void;
};
type Situation = "different" | "missing" | "unlinked" | "equal";
const situations: Situation[] = ["different", "missing", "unlinked", "equal"];
const labels: Record<Situation, string> = { different: "Horário diferente", missing: "Não achado no Secullum", unlinked: "Sem jornada ligada", equal: "Igual" };
const tones: Record<Situation, string> = { different: "danger", missing: "warning", unlinked: "muted", equal: "ok" };
const digits = (value: string) => String(value || "").replace(/\D/g, "");

/** Confere se cada funcionário está no Secullum no horário ligado à jornada dele. */
export default function SecullumTab({ employees, journeys, secullum, loading, error, onLoad, onCreate, onBring }: Props) {
  const [filter, setFilter] = useState<"" | Situation>("");
  const rows = useMemo(() => {
    if (!secullum) return [];
    const byCpf = new Map<string, HorariosSecullum["funcionarios"]>();
    secullum.funcionarios.forEach((item) => byCpf.set(item.cpf, [...(byCpf.get(item.cpf) || []), item]));
    const names = new Map(secullum.horarios.map((item) => [item.numero, item.descricao]));
    return employees.map((employee) => {
      const journey = journeys.find((item) => item.id === employee.workJourneyId);
      const cpf = digits(employee.cpf);
      const found = cpf ? byCpf.get(cpf) || [] : [];
      const situation: Situation = !found.length ? "missing"
        : !journey?.secullumNumber ? "unlinked"
          : found.every((item) => item.horario === journey.secullumNumber) ? "equal" : "different";
      return {
        id: employee.id,
        name: employee.name,
        situation,
        journey: journey ? `${journey.name}${journey.secullumNumber ? ` (nº ${journey.secullumNumber})` : ""}` : "—",
        there: found.map((item) => (item.horario ? `${item.horario} · ${names.get(item.horario) || "sem nome"}` : "Sem horário")).join(" / ") || "—",
      };
    }).sort((a, b) => situations.indexOf(a.situation) - situations.indexOf(b.situation) || a.name.localeCompare(b.name));
  }, [employees, journeys, secullum]);
  const usage = useMemo(() => {
    const count = new Map<string, number>();
    secullum?.funcionarios.forEach((item) => count.set(item.horario, (count.get(item.horario) || 0) + 1));
    return count;
  }, [secullum]);

  // Cada horário com a jornada ligada e quem está nele lá, mas não no DP.
  const schedules = useMemo(() => (secullum?.horarios || []).map((item) => {
    const days = diasDoHorario(item.detalhes);
    const journey = journeys.find((entry) => entry.active && entry.secullumNumber === item.numero);
    const there = new Set((secullum?.funcionarios || []).filter((entry) => entry.cpf && entry.horario === item.numero).map((entry) => entry.cpf));
    const pending = journey ? employees.filter((employee) => there.has(digits(employee.cpf)) && employee.workJourneyId !== journey.id) : [];
    return { ...item, days, journey, pending };
  }), [secullum, journeys, employees]);

  return (
    <>
      <div className="journey-toolbar">
        <button className="btn btn-primary" type="button" disabled={loading} onClick={onLoad}><RefreshCw size={16} /> {loading ? "Consultando..." : secullum ? "Consultar de novo" : "Consultar o Secullum"}</button>
        <span className="muted">Só consulta. Nada é alterado no Secullum.</span>
      </div>
      {error ? <p className="journey-error" role="alert">{error}</p> : null}
      {secullum ? (
        <>
          <h2 className="journey-heading">Horários no Secullum</h2>
          <div className="journey-scroll">
            <table className="data-table journey-table">
              <thead><tr><th>Nº</th><th>Nome</th><th>Horário</th><th>Semana</th><th>Funcionários</th><th>Jornada do DP</th></tr></thead>
              <tbody>
                {schedules.map((item) => (
                  <tr key={item.numero}>
                    <td>{item.numero}</td>
                    <td><strong>{item.descricao}</strong></td>
                    <td>{item.days ? shortSchedule(item.days) || "Sem horário" : "—"}</td>
                    <td>{item.days ? hoursLabel(weekMinutes(item.days)) : "—"}</td>
                    <td>{usage.get(item.numero) || 0}</td>
                    <td>
                      {item.journey ? <span className="journey-link-name">{item.journey.name}</span> : null}
                      {item.journey && onBring && item.pending.length ? <button className="journey-chip" type="button" onClick={() => onBring(item.journey!, item.pending)}>Trocar no DP ({item.pending.length})</button> : null}
                      {!item.journey && item.days && onCreate ? <button className="journey-chip" type="button" onClick={() => onCreate({ name: item.descricao, days: item.days!, secullumNumber: item.numero, active: true })}>Criar no DP</button> : null}
                      {!item.journey && !(item.days && onCreate) ? "Não ligado" : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2 className="journey-heading">Conferência por funcionário</h2>
          <div className="journey-chips">
            {situations.map((key) => (
              <button type="button" key={key} aria-pressed={filter === key} className={`journey-chip${filter === key ? " is-active" : ""}`} onClick={() => setFilter(filter === key ? "" : key)}>{labels[key]} ({rows.filter((row) => row.situation === key).length})</button>
            ))}
          </div>
          <div className="journey-scroll">
            <table className="data-table journey-table">
              <thead><tr><th>Funcionário</th><th>Jornada no DP</th><th>Horário no Secullum</th><th>Situação</th></tr></thead>
              <tbody>
                {rows.filter((row) => !filter || row.situation === filter).map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.name}</strong></td>
                    <td>{row.journey}</td>
                    <td>{row.there}</td>
                    <td><span className={`journey-tag is-${tones[row.situation]}`}>{labels[row.situation]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </>
  );
}
