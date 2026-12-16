import { useEffect, useMemo, useRef, useState } from "react";
import { Columns3, FileSpreadsheet, RefreshCw, Search } from "lucide-react";
import "./timekeepingPeriod.css";

// Aba "Por período" do Controle de ponto (15/12/2026): os funcionários dia a dia,
// no mesmo formato do Excel exportado (uma linha por funcionário em cada dia,
// coluna Data na frente). Só leitura; edição continua na aba Dia.

export type PeriodColumn = { key: string; label: string; numeric?: boolean; total?: "hours" | "number" };
export type PeriodRow = {
  key: string;
  date: string;
  employeeName: string;
  status: string;
  statusLabel: string;
  cells: Record<string, string | number>;
};
export type PeriodStatusStyle = { background?: string; color?: string };

type Props = {
  initialStart: string;
  initialEnd: string;
  columns: PeriodColumn[];
  columnOptions: { key: string; label: string }[];
  selectedColumnKeys: string[];
  onToggleColumn: (key: string) => void;
  onSelectAllColumns: () => void;
  // muda quando os filtros da tela mudam (recarrega)
  filtersKey: string;
  loadRows: (start: string, end: string) => Promise<PeriodRow[]>;
  statusStyle: (status: string) => PeriodStatusStyle;
  onExport: (start: string, end: string) => void;
};

const MAX_DAYS = 62;
const PAGE_SIZE = 300;
const weekday = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function daysBetween(start: string, end: string) {
  return Math.round((Date.parse(`${end}T12:00:00`) - Date.parse(`${start}T12:00:00`)) / 86400000) + 1;
}
function showDate(date: string) {
  const day = new Date(`${date}T12:00:00`).getDay();
  return `${date.slice(8, 10)}/${date.slice(5, 7)} ${weekday[day]}`;
}
// "07:30" → 450; aceita sinal e mais de 24 h; vazio ou texto = não soma
function hoursToMinutes(value: string | number | undefined) {
  const match = /^\s*([-−+]?)(\d+):([0-5]\d)/.exec(String(value ?? ""));
  if (!match) return 0;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "-" || match[1] === "−" ? -minutes : minutes;
}
function minutesToHours(total: number) {
  const abs = Math.abs(total);
  return `${total < 0 ? "-" : ""}${Math.floor(abs / 60).toLocaleString("pt-BR").padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}
function toNumber(value: string | number | undefined) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const text = String(value ?? "").trim();
  const parsed = Number(text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text);
  return Number.isFinite(parsed) ? parsed : 0;
}
const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function TimekeepingPeriodView({
  initialStart, initialEnd, columns, columnOptions, selectedColumnKeys, onToggleColumn, onSelectAllColumns,
  filtersKey, loadRows, statusStyle, onExport,
}: Props) {
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const [rows, setRows] = useState<PeriodRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const loadRef = useRef(loadRows);
  loadRef.current = loadRows;
  const requestId = useRef(0);

  const rangeError = !start || !end ? "Informe o período."
    : start > end ? "A data inicial é depois da final."
      : daysBetween(start, end) > MAX_DAYS ? `Escolha no máximo ${MAX_DAYS} dias.` : "";

  useEffect(() => {
    if (rangeError) return;
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    loadRef.current(start, end)
      .then((list) => { if (id === requestId.current) { setRows(list); setPage(1); } })
      .catch((err) => { console.error(err); if (id === requestId.current) setError("Não foi possível carregar o período. Tente de novo."); })
      .finally(() => { if (id === requestId.current) setLoading(false); });
  }, [start, end, filtersKey, rangeError, reloadTick]);

  const statusOptions = useMemo(() => {
    const seen = new Map<string, string>();
    rows.forEach((row) => { if (!seen.has(row.status)) seen.set(row.status, row.statusLabel); });
    return [...seen.entries()].map(([value, label]) => ({ value, label, count: rows.filter((row) => row.status === value).length }));
  }, [rows]);

  const filtered = useMemo(() => {
    const term = normalize(search.trim());
    return rows.filter((row) =>
      (!term || normalize(row.employeeName).includes(term)) &&
      (!statusFilter.length || statusFilter.includes(row.status)));
  }, [rows, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const peopleCount = useMemo(() => new Set(filtered.map((row) => row.employeeName)).size, [filtered]);

  // Totais de tudo o que está filtrado (todas as páginas), não só das linhas visíveis.
  const totals = useMemo(() => {
    const result: Record<string, string> = {};
    columns.forEach((column) => {
      if (column.total === "hours") result[column.key] = minutesToHours(filtered.reduce((sum, row) => sum + hoursToMinutes(row.cells[column.key]), 0));
      if (column.total === "number") result[column.key] = filtered.reduce((sum, row) => sum + toNumber(row.cells[column.key]), 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
    });
    return result;
  }, [columns, filtered]);

  function toggleStatus(value: string) {
    setPage(1);
    setStatusFilter((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  }

  return (
    <article className="panel tk-period">
      <div className="tk-period-toolbar">
        <label className="tk-period-field"><span>De</span><input type="date" value={start} onChange={(event) => setStart(event.target.value)} /></label>
        <label className="tk-period-field"><span>Até</span><input type="date" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
        <label className="tk-period-search">
          <Search size={15} aria-hidden />
          <input type="search" placeholder="Buscar funcionário" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </label>
        <div className="tk-period-actions">
          <div className="tk-period-columns">
            <button className="btn btn-secondary" type="button" aria-expanded={columnsOpen} onClick={() => setColumnsOpen((open) => !open)}><Columns3 size={15} /> Colunas ({columns.length})</button>
            {columnsOpen ? (
              <div className="tk-period-columns-menu" role="dialog" aria-label="Colunas da tabela">
                <div className="tk-period-columns-head">
                  <strong>Colunas</strong>
                  <button className="btn btn-ghost" type="button" onClick={onSelectAllColumns}>Todas</button>
                </div>
                {columnOptions.map((option) => (
                  <label key={option.key}><input type="checkbox" checked={selectedColumnKeys.includes(option.key)} onChange={() => onToggleColumn(option.key)} /> {option.label}</label>
                ))}
                <p className="muted">As mesmas colunas do Excel exportado.</p>
              </div>
            ) : null}
          </div>
          <button className="btn btn-secondary" type="button" disabled={loading || Boolean(rangeError)} title="Recarregar" aria-label="Recarregar" onClick={() => setReloadTick((tick) => tick + 1)}>
            <RefreshCw size={15} />
          </button>
          <button className="btn btn-primary" type="button" disabled={Boolean(rangeError)} onClick={() => onExport(start, end)}><FileSpreadsheet size={15} /> Exportar Excel</button>
        </div>
      </div>

      {statusOptions.length > 1 ? (
        <div className="tk-period-status-filter" aria-label="Filtrar por status">
          {statusOptions.map((option) => {
            const active = statusFilter.includes(option.value);
            const style = statusStyle(option.value);
            return (
              <button key={option.value} type="button" className={`tk-period-chip${active ? " is-active" : ""}`} aria-pressed={active} onClick={() => toggleStatus(option.value)}
                style={active ? { background: style.background, color: style.color, borderColor: style.color } : undefined}>
                {option.label} <span>{option.count}</span>
              </button>
            );
          })}
          {statusFilter.length ? <button type="button" className="btn btn-ghost" onClick={() => setStatusFilter([])}>Limpar</button> : null}
        </div>
      ) : null}

      {rangeError ? <p className="tk-period-message is-error">{rangeError}</p> : null}
      {error ? <p className="tk-period-message is-error">{error}</p> : null}
      {!rangeError && !error ? (
        <p className="tk-period-message">
          {loading ? "Carregando o período…" : `${filtered.length} linha(s) · ${peopleCount} funcionário(s) · ${daysBetween(start, end)} dia(s). Os filtros de cima (empresa, setor, equipe…) também valem aqui.`}
        </p>
      ) : null}

      {!loading && !rangeError && !error ? (
        <div className="tk-period-table-wrap">
          <table className="tk-period-table">
            <thead>
              <tr>
                <th className="is-date">Data</th>
                {columns.map((column) => <th key={column.key} className={column.numeric ? "is-number" : undefined}>{column.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {visible.map((row, index) => {
                const newDay = index === 0 || visible[index - 1].date !== row.date;
                return (
                  <tr key={row.key} className={newDay ? "is-new-day" : undefined}>
                    <td className="is-date">{showDate(row.date)}</td>
                    {columns.map((column) => {
                      const value = row.cells[column.key];
                      if (column.key === "status") {
                        const style = statusStyle(row.status);
                        return <td key={column.key}><span className="tk-period-status" style={{ background: style.background, color: style.color }}>{String(value ?? "")}</span></td>;
                      }
                      return <td key={column.key} className={column.numeric ? "is-number" : undefined}>{String(value ?? "")}</td>;
                    })}
                  </tr>
                );
              })}
              {!visible.length ? <tr><td colSpan={columns.length + 1} className="tk-period-empty">Nenhuma linha para este período e filtros.</td></tr> : null}
            </tbody>
            {filtered.length && Object.keys(totals).length ? (
              <tfoot>
                <tr title="Soma de todas as linhas do período com os filtros aplicados (todas as páginas)">
                  <td className="is-date">TOTAL</td>
                  {columns.map((column) => <td key={column.key} className={column.numeric || column.total ? "is-number" : undefined}>{totals[column.key] ?? ""}</td>)}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      ) : null}

      {!loading && totalPages > 1 ? (
        <div className="tk-period-pages">
          <button className="btn btn-secondary" type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Anterior</button>
          <span>Página {currentPage} de {totalPages}</span>
          <button className="btn btn-secondary" type="button" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>Próxima</button>
        </div>
      ) : null}
    </article>
  );
}
