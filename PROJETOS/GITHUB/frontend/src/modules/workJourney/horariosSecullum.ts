import { getFunctions, httpsCallable } from "firebase/functions";
import { firebaseApp } from "@/services/firebase";
import { exigirSessaoServidor } from "@/services/firebaseSession";
import type { WorkScheduleDay } from "@/types/domain";
import { WEEK } from "./workJourneyModel";

export type HorariosSecullum = {
  horarios: { numero: string; descricao: string; detalhes: string }[];
  funcionarios: { cpf: string; nome: string; horario: string }[];
  camposFuncionario: string[];
};

/**
 * Dias do horário do Secullum no formato do DP. DiaSemana 0 = segunda; dia com
 * carga zero é folga mesmo tendo horário preenchido (ex.: sábado do escritório).
 * null = formato que a tela não sabe ler.
 */
export function diasDoHorario(detalhes: string): WorkScheduleDay[] | null {
  try {
    const dias = (JSON.parse(detalhes) as { Dias?: Record<string, unknown>[] }).Dias;
    if (!Array.isArray(dias) || !dias.length) return null;
    const hora = (valor: unknown) => (/^\d{2}:\d{2}$/.test(String(valor ?? "")) ? String(valor) : "");
    return WEEK.map((day, index) => {
      const dia = dias.find((item) => item.DiaSemana === index);
      const enabled = Boolean(dia && Number(dia.Carga) > 0 && hora(dia.Entrada1));
      if (!dia || !enabled) return { day, enabled: false, start: "", breakStart: "", breakEnd: "", end: "" };
      const twoShifts = Boolean(hora(dia.Entrada2) && hora(dia.Saida2));
      return {
        day, enabled, start: hora(dia.Entrada1),
        breakStart: twoShifts ? hora(dia.Saida1) : "",
        breakEnd: twoShifts ? hora(dia.Entrada2) : "",
        end: twoShifts ? hora(dia.Saida2) : hora(dia.Saida1),
      };
    });
  } catch {
    return null;
  }
}

/** Horários do Secullum e o de cada funcionário (só leitura). */
export async function listarHorariosSecullum(userId: string | undefined) {
  if (!firebaseApp) throw new Error("Firebase não inicializado.");
  await exigirSessaoServidor(userId);
  const callable = httpsCallable<Record<string, never>, HorariosSecullum>(
    getFunctions(firebaseApp, "southamerica-east1"),
    "listarHorariosSecullum",
    { timeout: 60000 },
  );
  return (await callable({})).data;
}
