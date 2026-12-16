import { useMemo, useState } from "react";
import { ArrowLeftRight, Pencil, Plus, Undo2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useDomainData } from "@/hooks/useDomainData";
import type { Employee } from "@/types/domain";
import { employeeKindOf } from "@/common/utils/employeeKind";
import { LEGAL_STEPS, legalStepOn, scheduleDaysOn } from "@/common/utils/workJourney";
import { formatDate, todayISO } from "@/utils/format";
import ConfirmModal from "@/common/components/ConfirmModal";
import JourneyChangeModal from "./JourneyChangeModal";
import JourneyEditor, { type JourneyDraft } from "./JourneyEditor";
import SecullumTab from "./SecullumTab";
import { listarHorariosSecullum, type HorariosSecullum } from "./horariosSecullum";
import { useWorkJourneys } from "./useWorkJourneys";
import { hoursLabel, journeyIssues, previousJourneyPatch, shortSchedule, weekMinutes, type JourneyIssue, type WorkJourney } from "./workJourneyModel";
import "./workJourney.css";

type Tab = "pessoas" | "jornadas" | "secullum";
const tabs: [Tab, string][] = [["pessoas", "Funcionários"], ["jornadas", "Jornadas"], ["secullum", "Secullum"]];
const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function IssueTags({ issues }: { issues: JourneyIssue[] }) {
  if (!issues.length) return <span className="journey-tag is-ok">Dentro do limite</span>;
  return <>{issues.map((issue) => <span key={issue.text} className={`journey-tag is-${issue.level}`}>{issue.text}</span>)}</>;
}

// Jornada (Funcionários > Jornada), 16/12/2026: jornadas com data de início,
// troca em lote e conferência com o Secullum.
export default function WorkJourneyPage() {
  const data = useDomainData();
  const { user, can } = useAuth();
  const canEdit = can("workJourney", "edit");
  const canChange = canEdit && can("employees", "edit");
  const today = todayISO();
  const step = legalStepOn(today);
  const nextStep = [...LEGAL_STEPS].reverse().find((item) => item.from > today);
  const { journeys, ready, loadError, saveJourney } = useWorkJourneys(user?.name || user?.username || "");
  const [tab, setTab] = useState<Tab>("pessoas");
  const [search, setSearch] = useState("");
  const [company, setCompany] = useState("");
  const [schedule, setSchedule] = useState("");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<WorkJourney | "new" | null>(null);
  const [initialDraft, setInitialDraft] = useState<JourneyDraft | undefined>();
  const [changing, setChanging] = useState<{ employees: Employee[]; journeyId?: string } | null>(null);
  const [reverting, setReverting] = useState<"ask" | "saving" | null>(null);
  const [revertError, setRevertError] = useState("");
  const [secullum, setSecullum] = useState<HorariosSecullum | null>(null);
  const [loadingSecullum, setLoadingSecullum] = useState(false);
  const [secullumError, setSecullumError] = useState("");

  // Diarista não tem jornada fixa.
  const employees = useMemo(() => data.employees.filter((employee) => employee.status === "active" && employeeKindOf(employee) !== "diarist"), [data.employees]);
  const rows = useMemo(() => {
    const companies = new Map(data.companies.map((item) => [item.id, item.name]));
    return employees.map((employee) => {
      const days = scheduleDaysOn(employee, today);
      return {
        employee,
        company: companies.get(employee.companyId) || "—",
        schedule: shortSchedule(days) || "Sem horário",
        minutes: weekMinutes(days),
        issues: journeyIssues(days, today),
        // Com troca marcada para o futuro, workScheduleDays já é a próxima.
        scheduled: (employee.workScheduleSince || "") > today,
        journey: journeys.find((item) => item.id === employee.workJourneyId)?.name || "",
      };
    }).sort((a, b) => a.employee.name.localeCompare(b.employee.name));
  }, [employees, data.companies, journeys, today]);
  const companyOptions = useMemo(() => Array.from(new Set(rows.map((row) => row.company))).sort(), [rows]);
  const scheduleOptions = useMemo(() => {
    const count = new Map<string, number>();
    rows.forEach((row) => count.set(row.schedule, (count.get(row.schedule) || 0) + 1));
    return Array.from(count.entries()).sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const visible = useMemo(() => {
    const term = normalize(search.trim());
    return rows.filter((row) => (!term || normalize(`${row.employee.name} ${row.employee.position || ""} ${row.employee.role || ""}`).includes(term))
      && (!company || row.company === company)
      && (!schedule || row.schedule === schedule)
      && (!onlyIssues || row.issues.some((issue) => issue.level === "danger")));
  }, [rows, search, company, schedule, onlyIssues]);

  const over = rows.filter((row) => row.minutes > step.weeklyHours * 60).length;
  const scheduledCount = rows.filter((row) => row.scheduled).length;
  // Só troca quem está à vista: filtrar não leva junto selecionados escondidos.
  const chosen = visible.filter((row) => selected.has(row.employee.id)).map((row) => row.employee);
  const allChosen = visible.length > 0 && chosen.length === visible.length;
  const activeJourneys = journeys.filter((item) => item.active);

  const revertible = chosen.filter((employee) => employee.workSchedulePrevious?.length);
  async function revert() {
    setReverting("saving");
    setRevertError("");
    try {
      await data.saveEmployeesJourney(
        revertible.flatMap((employee) => { const patch = previousJourneyPatch(employee); return patch ? [{ employeeId: employee.id, patch }] : []; }),
        `Jornada anterior restaurada para ${revertible.length} funcionário(s).`,
      );
      setSelected(new Set());
    } catch (caught) {
      setRevertError(caught instanceof Error ? caught.message : "Não foi possível voltar à jornada anterior.");
    } finally {
      setReverting(null);
    }
  }

  async function loadSecullum() {
    setLoadingSecullum(true);
    setSecullumError("");
    try {
      setSecullum(await listarHorariosSecullum(user?.id));
    } catch (caught) {
      setSecullumError(`Não foi possível consultar o Secullum. ${caught instanceof Error ? caught.message : ""}`.trim());
    } finally {
      setLoadingSecullum(false);
    }
  }

  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  return (
    <section className="page journey-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Jornada</h1>
          <p className="page-subtitle">Limite atual: {step.weeklyHours}h por semana, hora extra ÷ {step.divisor}.{nextStep ? ` A partir de ${formatDate(nextStep.from)}: ${nextStep.weeklyHours}h, ÷ ${nextStep.divisor}.` : ""}</p>
        </div>
        {canEdit ? <button className="btn btn-secondary" type="button" onClick={() => { setInitialDraft(undefined); setEditing("new"); }}><Plus size={16} /> Nova jornada</button> : null}
      </div>

      <div className="journey-tabs" role="tablist" aria-label="Jornada">
        {tabs.map(([key, label]) => (
          <button type="button" role="tab" key={key} aria-selected={tab === key} className={`journey-tab${tab === key ? " is-active" : ""}`} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {loadError ? <p className="journey-error" role="alert">Não foi possível carregar as jornadas. Recarregue a página.</p> : null}

      {tab === "pessoas" && !data.employees.length ? <p className="muted" role="status">Carregando funcionários...</p> : null}
      {tab === "pessoas" && data.employees.length ? (
        <>
          <p className="journey-summary"><strong>{over}</strong> de {rows.length} funcionários acima de {step.weeklyHours}h{scheduledCount ? <> · <strong>{scheduledCount}</strong> com troca marcada</> : null}</p>
          <div className="journey-toolbar">
            <input type="search" name="journey-search" autoComplete="off" aria-label="Buscar funcionário" placeholder="Buscar nome ou função" value={search} onChange={(event) => setSearch(event.target.value)} />
            <select aria-label="Empresa" value={company} onChange={(event) => setCompany(event.target.value)}>
              <option value="">Todas as empresas</option>
              {companyOptions.map((item) => <option key={item}>{item}</option>)}
            </select>
            <select aria-label="Horário" value={schedule} onChange={(event) => setSchedule(event.target.value)}>
              <option value="">Todos os horários</option>
              {scheduleOptions.map(([item, count]) => <option key={item} value={item}>{item} ({count})</option>)}
            </select>
            <label className="journey-check"><input type="checkbox" checked={onlyIssues} onChange={(event) => setOnlyIssues(event.target.checked)} /> Só fora do limite</label>
            {canChange ? <button className="btn btn-primary" type="button" disabled={!chosen.length || !activeJourneys.length} onClick={() => setChanging({ employees: chosen })}><ArrowLeftRight size={16} /> Trocar jornada ({chosen.length})</button> : null}
            {canChange && revertible.length ? <button className="btn btn-secondary" type="button" onClick={() => setReverting("ask")}><Undo2 size={16} /> Voltar à anterior ({revertible.length})</button> : null}
          </div>
          {revertError ? <p className="journey-error" role="alert">{revertError}</p> : null}
          {canChange && ready && !activeJourneys.length ? <p className="journey-note">Para trocar, crie primeiro a jornada nova em "Nova jornada".</p> : null}
          <div className="journey-scroll">
            <table className="data-table journey-table">
              <thead>
                <tr>
                  {canChange ? <th className="journey-col-check"><input type="checkbox" aria-label="Selecionar todos da lista" checked={allChosen} onChange={() => setSelected(allChosen ? new Set() : new Set(visible.map((row) => row.employee.id)))} /></th> : null}
                  <th>Funcionário</th><th>Empresa</th><th>Horário</th><th>Semana</th><th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.employee.id}>
                    {canChange ? <td className="journey-col-check"><input type="checkbox" aria-label={`Selecionar ${row.employee.name}`} checked={selected.has(row.employee.id)} onChange={() => toggle(row.employee.id)} /></td> : null}
                    <td><strong>{row.employee.name}</strong><small>{row.employee.position || row.employee.role || "—"}</small></td>
                    <td>{row.company}</td>
                    <td>{row.schedule}{row.journey && !row.scheduled ? <small>{row.journey} desde {formatDate(row.employee.workScheduleSince || "")}</small> : null}</td>
                    <td>{hoursLabel(row.minutes)}</td>
                    <td>
                      <IssueTags issues={row.issues} />
                      {row.scheduled ? <span className="journey-tag is-muted">Muda em {formatDate(row.employee.workScheduleSince || "")}: {row.journey || shortSchedule(row.employee.workScheduleDays)}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!visible.length ? <p className="muted">Nenhum funcionário encontrado.</p> : null}
        </>
      ) : null}

      {tab === "jornadas" && ready && !journeys.length ? <p className="muted">Nenhuma jornada criada ainda.</p> : null}
      {tab === "jornadas" && journeys.length ? (
        <div className="journey-scroll">
          <table className="data-table journey-table">
            <thead><tr><th>Jornada</th><th>Horário</th><th>Semana</th><th>Funcionários</th><th>Secullum</th><th>Situação</th>{canEdit ? <th aria-label="Ações" /> : null}</tr></thead>
            <tbody>
              {journeys.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.name}</strong></td>
                  <td>{shortSchedule(item.days)}</td>
                  <td>{hoursLabel(weekMinutes(item.days))}</td>
                  <td>{employees.filter((employee) => employee.workJourneyId === item.id).length}</td>
                  <td>{item.secullumNumber ? `nº ${item.secullumNumber}` : "Não ligado"}</td>
                  <td>{item.active ? <IssueTags issues={journeyIssues(item.days, today)} /> : <span className="journey-tag is-muted">Inativa</span>}</td>
                  {canEdit ? <td><button className="icon-button" type="button" aria-label={`Editar ${item.name}`} onClick={() => setEditing(item)}><Pencil size={15} /></button></td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === "secullum" ? <SecullumTab employees={employees} journeys={journeys} secullum={secullum} loading={loadingSecullum} error={secullumError} onLoad={loadSecullum}
        onCreate={canEdit ? (draft) => { setInitialDraft(draft); setEditing("new"); } : undefined}
        onBring={canChange ? (journey, people) => setChanging({ employees: people, journeyId: journey.id }) : undefined}
      /> : null}

      {editing ? (
        <JourneyEditor
          journey={editing === "new" ? undefined : editing}
          initial={initialDraft}
          names={journeys.filter((item) => editing === "new" || item.id !== editing.id).map((item) => item.name)}
          referenceDate={today}
          secullum={secullum}
          onSave={(draft) => saveJourney(draft, editing === "new" ? undefined : editing)}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {reverting ? (
        <ConfirmModal
          title={`Voltar à jornada anterior de ${revertible.length} funcionário(s)?`}
          description="A última troca é desfeita, como se não tivesse acontecido. A jornada anterior volta a valer também nos dias depois dela."
          confirmLabel={reverting === "saving" ? "Gravando..." : "Voltar à anterior"}
          destructive={false}
          disabled={reverting === "saving"}
          onCancel={() => setReverting(null)}
          onConfirm={() => void revert()}
        />
      ) : null}
      {changing ? (
        <JourneyChangeModal
          employees={changing.employees}
          initialJourneyId={changing.journeyId}
          journeys={activeJourneys}
          today={today}
          onApply={async (updates, description) => {
            const count = await data.saveEmployeesJourney(updates, description);
            setSelected(new Set());
            return count;
          }}
          onClose={() => setChanging(null)}
        />
      ) : null}
    </section>
  );
}
