// Totais das colunas do ponto (16/12/2026): usados na aba "Por período" e no Excel.

export type TotalKind = "hours" | "number";

const HOUR_TOTAL_KEYS = ["normais", "faltas", "extras", "carga", "ajuste", "abono"];

// Horários de entrada/saída e % HE não somam.
export function columnTotalKind(column: { key: string; type?: string }): TotalKind | undefined {
  if (HOUR_TOTAL_KEYS.includes(column.key)) return "hours";
  return column.type === "number" && column.key !== "overtimePercent" ? "number" : undefined;
}

// "07:30" → 450; aceita sinal e mais de 24 h; vazio ou texto = null (não soma)
export function hoursToMinutes(value: string | number | undefined): number | null {
  const match = /^\s*([-−+]?)(\d+):([0-5]\d)/.exec(String(value ?? ""));
  if (!match) return null;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "-" || match[1] === "−" ? -minutes : minutes;
}

export function minutesToHours(total: number) {
  const abs = Math.abs(total);
  return `${total < 0 ? "-" : ""}${Math.floor(abs / 60).toLocaleString("pt-BR").padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

export function parseNumber(value: string | number | undefined): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = Number(text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text);
  return Number.isFinite(parsed) ? parsed : null;
}
