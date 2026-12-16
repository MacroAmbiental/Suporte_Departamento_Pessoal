import type { Employee, WorkScheduleDay } from "@/types/domain";

// Jornada com data de início (16/12/2026, EC 141/2026).
// workScheduleDays = jornada em vigor a partir de workScheduleSince; as anteriores
// ficam em workSchedulePrevious, cada uma com o último dia em que valeu. Assim um
// dia antigo reaberto no ponto continua com a carga que tinha na época.

type JourneyFields = Pick<Employee, "workScheduleDays" | "workSchedulePrevious">;

/** Escala válida na data (sem data ou sem histórico = a atual). */
export function scheduleDaysOn(employee: JourneyFields | undefined, date?: string): WorkScheduleDay[] | undefined {
  if (!employee) return undefined;
  let found: { until: string; days: WorkScheduleDay[] } | undefined;
  if (date) {
    (employee.workSchedulePrevious || []).forEach((item) => {
      if (item.until >= date && (!found || item.until < found.until)) found = item;
    });
  }
  return found ? found.days : employee.workScheduleDays;
}

/** Etapas da EC 141/2026 (art. 6º) e divisores do Decreto 13.173/2026 (art. 5º). */
export const LEGAL_STEPS = [
  { from: "2027-12-16", weeklyHours: 40, divisor: 200 },
  { from: "2026-12-16", weeklyHours: 42, divisor: 210 },
  { from: "", weeklyHours: 44, divisor: 220 },
] as const;

export function legalStepOn(date: string) {
  return LEGAL_STEPS.find((step) => date >= step.from) || LEGAL_STEPS[LEGAL_STEPS.length - 1];
}

/** Divisor do salário para o valor da hora: 220 até 15/12/2026, depois 210 e 200. */
export function overtimeDivisor(date: string) {
  return legalStepOn(date).divisor;
}
