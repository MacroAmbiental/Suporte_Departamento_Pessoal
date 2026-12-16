import type { Employee, WorkScheduleDay } from "@/types/domain";
import { legalStepOn, scheduleDaysOn } from "@/common/utils/workJourney";

export const WORK_JOURNEYS_COLLECTION = "workJourneys";
export const WEEK = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

export type WorkJourney = {
  id: string;
  name: string;
  days: WorkScheduleDay[];
  /** Número do horário correspondente no Secullum ("" = ainda não ligado). */
  secullumNumber: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
};

export type JourneyIssue = { level: "danger" | "warning"; text: string };

export const toMinutes = (value?: string) => {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
const toTime = (value: number) => {
  const total = ((value % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
/** 504 → "8h24"; 2520 → "42h". */
export const hoursLabel = (minutes: number) => {
  const rest = Math.round(minutes) % 60;
  return `${Math.floor(Math.round(minutes) / 60)}h${rest ? String(rest).padStart(2, "0") : ""}`;
};

export function breakMinutes(day: WorkScheduleDay) {
  const start = toMinutes(day.breakStart);
  const end = toMinutes(day.breakEnd);
  if (start === null || end === null) return 0;
  return end >= start ? end - start : end + 1440 - start;
}

export function dayMinutes(day: WorkScheduleDay) {
  const start = toMinutes(day.start);
  const end = toMinutes(day.end);
  if (!day.enabled || start === null || end === null) return 0;
  const span = end >= start ? end - start : end + 1440 - start;
  return Math.max(0, span - breakMinutes(day));
}

export const weekMinutes = (days: WorkScheduleDay[] | undefined) => (days || []).reduce((sum, day) => sum + dayMinutes(day), 0);

/** Mesmo texto que o cadastro de funcionários grava em workSchedule. */
export const scheduleText = (days: WorkScheduleDay[]) =>
  days.filter((day) => day.enabled).map((day) => `${day.day}: ${day.start || "--:--"} às ${day.end || "--:--"}`).join(" | ");

/** "Seg a Qui 07:00–16:30 · Sex 07:00–16:00" */
export function shortSchedule(days: WorkScheduleDay[] | undefined) {
  const groups: { from: string; to: string; hours: string }[] = [];
  let open = false;
  (days || []).forEach((day) => {
    if (!dayMinutes(day)) { open = false; return; }
    const label = day.day.slice(0, 3);
    const hours = `${day.start}–${day.end}`;
    const last = groups[groups.length - 1];
    if (open && last && last.hours === hours) last.to = label;
    else groups.push({ from: label, to: label, hours });
    open = true;
  });
  return groups.map((group) => `${group.from === group.to ? group.from : `${group.from} a ${group.to}`} ${group.hours}`).join(" · ");
}

export function scheduleKey(days: WorkScheduleDay[] | undefined) {
  return (days || []).filter((day) => dayMinutes(day)).map((day) => [day.day, day.start, day.breakStart, day.breakEnd, day.end].join("|")).join(";");
}

/** Pontos a resolver numa jornada, pela regra em vigor na data. */
export function journeyIssues(days: WorkScheduleDay[] | undefined, date: string): JourneyIssue[] {
  const step = legalStepOn(date);
  const worked = (days || []).filter((day) => dayMinutes(day) > 0);
  if (!worked.length) return [{ level: "warning", text: "Sem horário cadastrado" }];
  const issues: JourneyIssue[] = [];
  const total = weekMinutes(days);
  if (total > step.weeklyHours * 60) issues.push({ level: "danger", text: `${hoursLabel(total)} por semana, acima de ${step.weeklyHours}h` });
  if (step.weeklyHours < 44 && worked.length > 5) issues.push({ level: "danger", text: "Menos de 2 folgas na semana" });
  // Sem acordo coletivo, o STF admitiu 5 dias iguais de 8h24 só na etapa das 42h.
  const fiveEqual = step.weeklyHours === 42 && worked.length === 5 && worked.every((day) => dayMinutes(day) === 504);
  if (step.weeklyHours < 44 && !fiveEqual && worked.some((day) => dayMinutes(day) > 480)) issues.push({ level: "warning", text: "Dia acima de 8h: precisa de acordo coletivo" });
  if (worked.some((day) => dayMinutes(day) > 360 && breakMinutes(day) < 60)) issues.push({ level: "warning", text: "Intervalo menor que 1h" });
  return issues;
}

/**
 * Jornada aplicada a uma pessoa. Com keepBreak, o almoço dela é mantido e a saída
 * acompanha a duração do intervalo, para a carga do dia não mudar.
 */
export function daysForEmployee(journeyDays: WorkScheduleDay[], current: WorkScheduleDay[] | undefined, keepBreak: boolean) {
  return journeyDays.map((day) => {
    const own = current?.find((item) => item.day === day.day);
    if (!keepBreak || !dayMinutes(day) || !breakMinutes(day) || !own?.enabled || !breakMinutes(own)) return { ...day };
    const ownStart = toMinutes(own.breakStart)!;
    const end = toMinutes(day.end)! + breakMinutes(own) - breakMinutes(day);
    // Almoço fora do novo expediente: fica o da jornada.
    if (ownStart <= toMinutes(day.start)! || ownStart + breakMinutes(own) >= end) return { ...day };
    return { ...day, breakStart: own.breakStart, breakEnd: own.breakEnd, end: toTime(end) };
  });
}

function shiftDay(date: string, days: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
export const dayBefore = (date: string) => shiftDay(date, -1);
const dayAfter = (date: string) => shiftDay(date, 1);

/** Campos do funcionário com a jornada nova a partir de `since`, guardando a anterior. */
export function journeyPatch(employee: Employee, days: WorkScheduleDay[], since: string, journeyId: string) {
  const until = dayBefore(since);
  const history = employee.workSchedulePrevious || [];
  const before = scheduleDaysOn(employee, until) || [];
  // Jornada que valia na véspera: a do histórico ou, sem histórico depois dela, a atual.
  const beforeId = (history.filter((item) => item.until >= until).sort((a, b) => a.until.localeCompare(b.until))[0]
    || { journeyId: employee.workJourneyId }).journeyId || "";
  return {
    workScheduleDays: days,
    workSchedule: scheduleText(days),
    weeklyHours: Math.round((weekMinutes(days) / 60) * 100) / 100,
    workScheduleSince: since,
    workJourneyId: journeyId,
    workSchedulePrevious: [
      ...history.filter((item) => item.until < until),
      { until, days: before, journeyId: beforeId },
    ],
  };
}

/** Desfaz a última troca: a jornada anterior volta a valer desde o início dela. null = nunca trocou. */
export function previousJourneyPatch(employee: Employee) {
  const history = [...(employee.workSchedulePrevious || [])].sort((a, b) => a.until.localeCompare(b.until));
  const last = history.pop();
  if (!last) return null;
  return {
    workScheduleDays: last.days,
    workSchedule: scheduleText(last.days),
    weeklyHours: Math.round((weekMinutes(last.days) / 60) * 100) / 100,
    workScheduleSince: history.length ? dayAfter(history[history.length - 1].until) : "",
    workJourneyId: last.journeyId || "",
    workSchedulePrevious: history,
  };
}

/** Campos atuais, para desfazer (valores vazios explícitos: o cadastro grava por cima). */
export const journeyFieldsOf = (employee: Employee) => ({
  workScheduleDays: employee.workScheduleDays || [],
  workSchedule: employee.workSchedule || "",
  weeklyHours: Number(employee.weeklyHours || 0),
  workScheduleSince: employee.workScheduleSince || "",
  workJourneyId: employee.workJourneyId || "",
  workSchedulePrevious: employee.workSchedulePrevious || [],
});

const buildDays = (week: string[], friday: string): WorkScheduleDay[] => WEEK.map((day, index) => {
  const enabled = index < 5;
  return { day, enabled, start: enabled ? "07:00" : "", breakStart: enabled ? "12:00" : "", breakEnd: enabled ? "13:00" : "", end: enabled ? (index === 4 ? friday : week[0]) : "" };
});

// Escala oficial da Macro desde 16/12/2026 (comunicado do RH): 8h34 de seg a qui, 7h44 na sexta.
const macroDays = buildDays(["16:49"], "16:00").map((day, index) => (day.enabled ? { ...day, start: index === 4 ? "07:16" : "07:15" } : day));

export const JOURNEY_PRESETS = [
  { name: "Macro 42h", days: macroDays },
  { name: "42h: 5 dias de 8h24", days: buildDays(["16:24"], "16:24") },
  { name: "42h: seg a qui 8h30, sexta 8h", days: buildDays(["16:30"], "16:00") },
  { name: "42h: seg a qui 9h, sexta 6h", days: buildDays(["17:00"], "14:00") },
  { name: "40h: 5 dias de 8h", days: buildDays(["16:00"], "16:00") },
];
