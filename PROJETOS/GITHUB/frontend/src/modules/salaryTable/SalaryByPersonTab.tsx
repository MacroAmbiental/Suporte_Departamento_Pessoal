import { useMemo, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { useDomainData } from "@/hooks/useDomainData";
import { employeeKindLabels, employeeKindOf, type EmployeeKind } from "@/common/utils/employeeKind";
import { formatCurrency, todayISO } from "@/utils/format";
import { analyzeEmployeeSalary, followsCct, salaryStatusLabels, type SalaryStatus, type SalaryTableRole } from "./salaryTableModel";

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const kindShort: Record<EmployeeKind, string> = { company: "CLT", contract: "Contrato", diarist: "Diarista" };
const statusTone: Record<SalaryStatus, string> = {
  equal: "is-ok", levelBySalary: "is-ok", above: "is-warn", below: "is-warn", noLevel: "is-muted", noRole: "is-muted",
};

// Salário por pessoa (2026-12-15): cada funcionário ativo com empresa, departamento,
// função e salário, comparado com a Tabela Salarial. Só leitura.
export default function SalaryByPersonTab({ roles }: { roles: SalaryTableRole[] }) {
  const data = useDomainData();
  const [search, setSearch] = useState("");
  const [company, setCompany] = useState("");
  const [department, setDepartment] = useState("");
  const [kind, setKind] = useState<"" | EmployeeKind>("");
  const [status, setStatus] = useState<"" | SalaryStatus>("");
  const [cct, setCct] = useState<"" | "sim" | "nao">("");

  const rows = useMemo(() => {
    const companies = new Map(data.companies.map((item) => [item.id, item.name]));
    const departments = new Map(data.departments.map((item) => [item.id, item.name]));
    return data.employees
      .filter((employee) => employee.status === "active")
      .map((employee) => {
        const analysis = analyzeEmployeeSalary(roles, [employee.position, employee.role], employee.salary);
        const level = analysis.role && analysis.levelIndex !== null ? analysis.role.levelLabels[analysis.levelIndex] : null;
        return {
          id: employee.id,
          company: companies.get(employee.companyId) || "—",
          department: departments.get(employee.departmentId) || "—",
          name: employee.name,
          position: employee.position || employee.role || "—",
          kind: employeeKindOf(employee),
          salary: Number(employee.salary) || 0,
          tableRole: analysis.role?.name || null,
          level,
          cct: analysis.role ? followsCct(analysis.role) : null,
          ...analysis,
        };
      })
      .sort((a, b) => a.company.localeCompare(b.company) || a.department.localeCompare(b.department) || a.name.localeCompare(b.name));
  }, [data.employees, data.companies, data.departments, roles]);

  const companyOptions = useMemo(() => Array.from(new Set(rows.map((row) => row.company))).sort(), [rows]);
  const departmentOptions = useMemo(() => Array.from(new Set(rows.filter((row) => !company || row.company === company).map((row) => row.department))).sort(), [rows, company]);

  const visible = useMemo(() => {
    const term = normalize(search.trim());
    return rows.filter((row) =>
      (!company || row.company === company)
      && (!department || row.department === department)
      && (!kind || row.kind === kind)
      && (!status || row.status === status)
      && (!cct || (cct === "sim" ? row.cct === true : row.cct !== true))
      && (!term || normalize(`${row.name} ${row.position} ${row.tableRole || ""}`).includes(term)));
  }, [rows, search, company, department, kind, status, cct]);

  const counts = useMemo(() => {
    const result = {} as Record<SalaryStatus, number>;
    visible.forEach((row) => { result[row.status] = (result[row.status] || 0) + 1; });
    return result;
  }, [visible]);
  const total = visible.reduce((sum, row) => sum + row.salary, 0);

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.json_to_sheet(visible.map((row) => ({
      Empresa: row.company,
      Departamento: row.department,
      Nome: row.name,
      "Cargo / função": row.position,
      Vínculo: employeeKindLabels[row.kind],
      Salário: row.salary,
      "Função na tabela": row.tableRole || "",
      Nível: row.level || "",
      "Valor da tabela": row.tableValue ?? "",
      Diferença: row.difference ?? "",
      Situação: salaryStatusLabels[row.status],
      "Segue a CCT": row.cct === null ? "" : row.cct ? "Sim" : "Não",
    })));
    sheet["!cols"] = [28, 26, 36, 30, 22, 12, 30, 8, 14, 12, 36, 12].map((wch) => ({ wch }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Salário por pessoa");
    XLSX.writeFile(book, `salario-por-pessoa-${todayISO()}.xlsx`);
  }

  return (
    <div className="salary-person">
      <div className="salary-table-toolbar salary-person-filters">
        <input type="search" name="salary-person-search" autoComplete="off" placeholder="Buscar nome ou função" value={search} onChange={(event) => setSearch(event.target.value)} />
        <select aria-label="Empresa" value={company} onChange={(event) => { setCompany(event.target.value); setDepartment(""); }}>
          <option value="">Todas as empresas</option>
          {companyOptions.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select aria-label="Departamento" value={department} onChange={(event) => setDepartment(event.target.value)}>
          <option value="">Todos os departamentos</option>
          {departmentOptions.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select aria-label="Vínculo" value={kind} onChange={(event) => setKind(event.target.value as "" | EmployeeKind)}>
          <option value="">Todos os vínculos</option>
          <option value="company">CLT</option>
          <option value="contract">Contrato</option>
          <option value="diarist">Diarista</option>
        </select>
        <select aria-label="Situação" value={status} onChange={(event) => setStatus(event.target.value as "" | SalaryStatus)}>
          <option value="">Todas as situações</option>
          {(Object.keys(salaryStatusLabels) as SalaryStatus[]).map((item) => <option key={item} value={item}>{salaryStatusLabels[item]}</option>)}
        </select>
        <select aria-label="Segue a CCT" value={cct} onChange={(event) => setCct(event.target.value as "" | "sim" | "nao")}>
          <option value="">CCT: todas as funções</option>
          <option value="sim">Só funções da CCT</option>
          <option value="nao">Fora da CCT</option>
        </select>
        <button className="btn btn-secondary" type="button" disabled={!visible.length} onClick={() => void exportExcel()}><FileSpreadsheet size={16} /> Exportar Excel</button>
      </div>

      <p className="muted salary-person-summary">
        {visible.length} funcionário(s) · total {formatCurrency(total)}
        {(Object.keys(salaryStatusLabels) as SalaryStatus[]).filter((item) => counts[item]).map((item) => ` · ${salaryStatusLabels[item]}: ${counts[item]}`).join("")}
      </p>

      <div className="salary-table-scroll">
        <table className="data-table salary-person-table">
          <thead>
            <tr>
              <th>Empresa</th>
              <th>Departamento</th>
              <th>Nome</th>
              <th>Cargo / função</th>
              <th>Vínculo</th>
              <th className="is-number">Salário</th>
              <th>Função na tabela</th>
              <th>Nível</th>
              <th className="is-number">Valor da tabela</th>
              <th className="is-number">Diferença</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id}>
                <td>{row.company}</td>
                <td>{row.department}</td>
                <td><strong>{row.name}</strong></td>
                <td>{row.position}</td>
                <td>{kindShort[row.kind]}</td>
                <td className="is-number">{formatCurrency(row.salary)}</td>
                <td>{row.tableRole || "—"}{row.cct ? <span className="salary-table-badge is-cct">CCT</span> : null}</td>
                <td>{row.level || "—"}</td>
                <td className="is-number">{row.tableValue === null ? "—" : formatCurrency(row.tableValue)}</td>
                <td className="is-number">{row.difference === null || row.difference === 0 ? "—" : `${row.difference > 0 ? "+" : "−"}${formatCurrency(Math.abs(row.difference))}`}</td>
                <td><span className={`salary-person-status ${statusTone[row.status]}`}>{salaryStatusLabels[row.status]}</span></td>
              </tr>
            ))}
            {!visible.length ? <tr><td colSpan={11} className="muted salary-person-empty">Nenhum funcionário encontrado.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
