// Tabela Salarial: uma linha por função, com salário inicial + % de reajuste
// entre níveis. Os níveis são calculados em cadeia (nível N = nível N-1 × (1 + %)),
// igual às fórmulas da planilha; o que lá foi digitado à mão fica em
// fixedLevels e vence o cálculo.
export const SALARY_TABLE_COLLECTION = "salaryTableRoles";

export interface SalaryTableRole {
  id: string;
  category: string;
  name: string;
  levelLabels: string[];
  baseSalary: number;
  percent: number;
  fixedLevels?: Record<string, number>;
  active: boolean;
  order: number;
  source?: string;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
  // segue a CCT (reajuste da convenção); sem valor = pela categoria (CCT_CATEGORIES)
  followsCct?: boolean;
}

export type SalaryTableRoleDraft = Omit<SalaryTableRole, "id" | "createdAt" | "updatedAt" | "updatedBy">;

const roundCents = (value: number) => Math.round(value * 100) / 100;

export function computeLevels(role: Pick<SalaryTableRole, "levelLabels" | "baseSalary" | "percent" | "fixedLevels">): number[] {
  const levels: number[] = [];
  role.levelLabels.forEach((_, index) => {
    const fixed = role.fixedLevels?.[String(index)];
    if (fixed !== undefined) levels.push(fixed);
    else if (index === 0) levels.push(role.baseSalary);
    else levels.push(levels[index - 1] * (1 + role.percent / 100));
  });
  return levels.map(roundCents);
}

export function salaryRoleId(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Sem acento e sem DE/DA/DO/EM ("TÉCNICO DE SEGURANÇA" = "TECNICO EM SEGURANCA").
const normalizeName = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase()
  .replace(/\s+/g, " ").trim().split(" ").filter((word) => !["DE", "DA", "DO", "DAS", "DOS", "EM"].includes(word)).join(" ");

export type SalaryRoleMatch = { role: SalaryTableRole; levelIndex: number | null };

// Acha a função da tabela a partir do texto do cadastro. Aceita o nome exato
// ("PEDREIRO I"), nome + nível ("MOTORISTA III", "AUXILIAR DE OBRAS I") e o
// formato da escada de Profissionais com o passo colado ("PEDREIRO IB").
export function matchSalaryRole(roles: SalaryTableRole[], text: string): SalaryRoleMatch | null {
  const key = normalizeName(text || "");
  if (!key) return null;
  const active = roles.filter((role) => role.active);
  const byName = (name: string) => active.find((role) => normalizeName(role.name) === name);

  const exact = byName(key);
  if (exact) return { role: exact, levelIndex: exact.levelLabels.length === 1 ? 0 : null };

  const candidates = [key.match(/^(.+) ([IVX]+|[A-H])$/), key.match(/^(.+ [IVX]+)([A-H])$/)];
  for (const found of candidates) {
    if (!found) continue;
    const role = byName(found[1].trim());
    const levelIndex = role ? role.levelLabels.indexOf(found[2]) : -1;
    if (role && levelIndex >= 0) return { role, levelIndex };
  }

  // Cadastro sem o I/II de Profissionais ("PEDREIRO") → começa pela função I.
  const first = byName(`${key} I`);
  return first ? { role: first, levelIndex: null } : null;
}

// 2414 → "2.414,00" (texto para campos de salário digitados).
export const formatSalaryInput = (value: number) => value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPercent(value: number) {
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;
}

// ───────── Salário por pessoa (2026-12-15) ─────────

// Categorias que seguem a CCT (reajuste da convenção). Em Administrativo a regra
// é por função (Gerente, Coordenador, Líder não seguem): `followsCct` na função vence.
export const CCT_CATEGORIES = ["PROFISSIONAIS", "AUXILIARES", "MAQUINAS - CAMINHÕES", "ENCARREGADOS"];
const categoryKey = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z]+/g, " ").trim();
export function followsCct(role: SalaryTableRole) {
  if (typeof role.followsCct === "boolean") return role.followsCct;
  const key = categoryKey(role.category);
  return CCT_CATEGORIES.some((category) => categoryKey(category) === key);
}

export type SalaryStatus = "equal" | "above" | "below" | "levelBySalary" | "noLevel" | "noRole";

export interface EmployeeSalaryAnalysis {
  role: SalaryTableRole | null;
  levelIndex: number | null;
  /** o nível veio do salário (cargo sem nível no cadastro) */
  levelFromSalary: boolean;
  tableValue: number | null;
  difference: number | null;
  status: SalaryStatus;
}

// Compara o salário do funcionário com a tabela. Cargo sem nível: se o salário é
// exatamente o valor de um nível da função, esse é o nível provável.
export function analyzeEmployeeSalary(roles: SalaryTableRole[], names: Array<string | undefined>, salary: number | undefined): EmployeeSalaryAnalysis {
  const name = names.find((value) => value && matchSalaryRole(roles, value));
  const match = name ? matchSalaryRole(roles, name) : null;
  if (!match) return { role: null, levelIndex: null, levelFromSalary: false, tableValue: null, difference: null, status: "noRole" };
  const levels = computeLevels(match.role);
  const value = Number(salary) || 0;
  if (match.levelIndex === null) {
    const index = levels.findIndex((level) => Math.abs(level - value) < 0.01);
    return index >= 0
      ? { role: match.role, levelIndex: index, levelFromSalary: true, tableValue: levels[index], difference: 0, status: "levelBySalary" }
      : { role: match.role, levelIndex: null, levelFromSalary: false, tableValue: null, difference: null, status: "noLevel" };
  }
  const tableValue = levels[match.levelIndex];
  const difference = Math.round((value - tableValue) * 100) / 100;
  return { role: match.role, levelIndex: match.levelIndex, levelFromSalary: false, tableValue, difference, status: Math.abs(difference) < 0.01 ? "equal" : difference > 0 ? "above" : "below" };
}

export const salaryStatusLabels: Record<SalaryStatus, string> = {
  equal: "Igual à tabela",
  above: "Acima da tabela",
  below: "Abaixo da tabela",
  levelBySalary: "Sem nível no cargo (nível pelo salário)",
  noLevel: "Sem nível no cargo",
  noRole: "Fora da tabela",
};

// ───────── Reajuste da CCT (2026-12-15) ─────────
// Quando valores de funções que seguem a CCT mudam, os CLTs ativos dessas funções
// recebem o salário novo (contrato e diarista ficam como estão):
// - salário igual ao valor antigo do nível (com nível no cargo ou achado pelo salário) → valor novo do nível;
// - nível conhecido mas salário diferente do valor do nível → mesmo % que o nível teve;
// - cargo sem nível e salário que não bate com nenhum nível → mesmo % se todos os níveis
//   da função tiveram o mesmo %; senão vai para conferência (não muda).

export interface AdjustmentEmployee { id: string; name: string; position?: string; role?: string; salary?: number }
export interface SalaryAdjustmentChange {
  employee: AdjustmentEmployee;
  roleName: string;
  level: string | null;
  from: number;
  to: number;
  rule: string;
}
export interface SalaryAdjustmentReview { employee: AdjustmentEmployee; roleName: string; reason: string }
export interface SalaryAdjustmentPlan { changes: SalaryAdjustmentChange[]; review: SalaryAdjustmentReview[]; roles: string[] }

const cents = (value: number) => Math.round(value * 100) / 100;
const pct = (ratio: number) => `${((ratio - 1) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2, signDisplay: "always" })}%`;

export function planCctAdjustment(oldRoles: SalaryTableRole[], newRoles: SalaryTableRole[], employees: AdjustmentEmployee[]): SalaryAdjustmentPlan {
  const plan: SalaryAdjustmentPlan = { changes: [], review: [], roles: [] };
  const newById = new Map(newRoles.map((role) => [role.id, role]));
  const changedRoles = new Map<string, { oldLevels: number[]; newLevels: number[]; role: SalaryTableRole }>();
  oldRoles.forEach((old) => {
    const next = newById.get(old.id);
    if (!next || !next.active || !followsCct(next)) return;
    const oldLevels = computeLevels(old);
    const newLevels = computeLevels(next);
    if (oldLevels.length === newLevels.length && oldLevels.every((value, index) => value === newLevels[index])) return;
    changedRoles.set(old.id, { oldLevels, newLevels, role: next });
  });
  plan.roles = Array.from(changedRoles.values()).map((item) => item.role.name);
  if (!changedRoles.size) return plan;

  employees.forEach((employee) => {
    const analysis = analyzeEmployeeSalary(oldRoles, [employee.position, employee.role], employee.salary);
    const changed = analysis.role ? changedRoles.get(analysis.role.id) : undefined;
    if (!changed) return;
    const from = Number(employee.salary) || 0;
    const { oldLevels, newLevels, role } = changed;
    const levelName = (index: number | null) => (index === null ? null : role.levelLabels[index] ?? analysis.role!.levelLabels[index] ?? null);
    const push = (to: number, rule: string, index: number | null) => {
      if (cents(to) !== cents(from)) plan.changes.push({ employee, roleName: role.name, level: levelName(index), from, to: cents(to), rule });
    };
    const index = analysis.levelIndex;
    if (index !== null) {
      if (index >= newLevels.length) {
        plan.review.push({ employee, roleName: role.name, reason: `O nível ${levelName(index)} não existe mais na função.` });
      } else if (analysis.status === "equal" || analysis.status === "levelBySalary") {
        push(newLevels[index], analysis.status === "equal" ? "Valor novo do nível" : "Valor novo do nível (nível pelo salário)", index);
      } else {
        const ratio = newLevels[index] / oldLevels[index];
        push(from * ratio, `Ganhava ${analysis.status === "above" ? "acima" : "abaixo"} da tabela: mesmo % do nível (${pct(ratio)})`, index);
      }
      return;
    }
    // cargo sem nível e salário fora dos níveis
    const ratios = oldLevels.slice(0, newLevels.length).map((value, i) => newLevels[i] / value);
    const same = oldLevels.length === newLevels.length && ratios.every((ratio) => Math.abs(ratio - ratios[0]) < 0.00005);
    if (same) push(from * ratios[0], `Cargo sem nível: mesmo % da função (${pct(ratios[0])})`, null);
    else plan.review.push({ employee, roleName: role.name, reason: "Cargo sem nível, salário fora dos níveis e a função teve % diferentes por nível." });
  });
  const byName = (a: { employee: AdjustmentEmployee }, b: { employee: AdjustmentEmployee }) => a.employee.name.localeCompare(b.employee.name);
  plan.changes.sort((a, b) => a.roleName.localeCompare(b.roleName) || byName(a, b));
  plan.review.sort((a, b) => a.roleName.localeCompare(b.roleName) || byName(a, b));
  return plan;
}
