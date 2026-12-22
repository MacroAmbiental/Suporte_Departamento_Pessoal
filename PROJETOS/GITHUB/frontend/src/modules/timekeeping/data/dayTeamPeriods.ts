// Equipe do dia por período (pedido da Sofia, 22/12/2026).
// Ex.: a equipe real de alguém está de férias e a pessoa vai trabalhar com outra equipe
// de 26/12 a 09/01. O período fica salvo em dayTeamPeriods e vale para os dias que
// ainda não têm ponto salvo; os dias já salvos dentro do período são atualizados na hora.
// Ajuste feito depois num dia específico, direto na tabela, continua valendo.
import { useEffect, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { firestore } from "@/services/firebase";
import type { TimeRecord } from "@/types/domain";
import { patchCachedTimeRecords } from "./timeRecordsRepository";

export type DayTeamPeriod = {
  id: string;
  employeeIds: string[];
  teamId: string;
  teamName: string;
  startDate: string;
  endDate: string;
  notes?: string;
  createdAt: string;
  createdBy?: string;
};

const COLLECTION = "dayTeamPeriods";
let periods: DayTeamPeriod[] = [];
let unsubscribe: Unsubscribe | null = null;
const listeners = new Set<(items: DayTeamPeriod[]) => void>();

function safeIdPart(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function startListening() {
  if (unsubscribe || !firestore) return;
  unsubscribe = onSnapshot(collection(firestore, COLLECTION), (snapshot) => {
    periods = snapshot.docs
      .map((item) => ({ ...(item.data() as DayTeamPeriod), id: item.id }))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    listeners.forEach((listener) => listener(periods));
  }, (error) => console.warn("Equipe do dia por período não carregou.", error));
}

/** Lista viva dos períodos; a tela re-renderiza quando muda. */
export function useDayTeamPeriods() {
  const [items, setItems] = useState<DayTeamPeriod[]>(periods);
  useEffect(() => {
    startListening();
    listeners.add(setItems);
    setItems(periods);
    return () => { listeners.delete(setItems); };
  }, []);
  return items;
}

/** Equipe do dia vinda de um período, para quem ainda não tem ponto salvo na data. O mais recente vence. */
export function dayTeamFromPeriods(employeeId: string, date: string): string | undefined {
  for (let index = periods.length - 1; index >= 0; index -= 1) {
    const period = periods[index];
    if (period.startDate <= date && date <= period.endDate && period.employeeIds.includes(employeeId)) return period.teamId;
  }
  return undefined;
}

async function savedDatesBetween(startDate: string, endDate: string) {
  if (!firestore) return [];
  const tables = await getDocs(query(collection(firestore, "timekeepingDayTables"),
    where("date", ">=", startDate), where("date", "<=", endDate)));
  return [...new Set(tables.docs.map((item) => String(item.data()?.date || "")).filter(Boolean))].sort();
}

/** Troca a equipe do dia nos pontos já salvos. `onlyIf` decide quais pontos mudam. */
async function patchSavedPoints(
  employeeIds: string[],
  startDate: string,
  endDate: string,
  next: (current: TimeRecord, date: string) => { teamId: string; teamName: string } | null,
) {
  const db = firestore;
  if (!db) return 0;
  const dates = await savedDatesBetween(startDate, endDate);
  const now = new Date().toISOString();
  const changed: TimeRecord[] = [];
  for (const date of dates) {
    const snapshots = await Promise.all(employeeIds.map((employeeId) => getDoc(
      doc(db, "timeRecords", safeIdPart(date), "employeePoints", safeIdPart(employeeId)),
    )));
    const batch = writeBatch(db);
    let count = 0;
    snapshots.forEach((snapshot) => {
      if (!snapshot.exists()) return;
      const current = snapshot.data() as TimeRecord;
      const target = next(current, date);
      if (!target || current.dayTeamId === target.teamId) return;
      const patch = { dayTeamId: target.teamId, dayTeamName: target.teamName, updatedAt: now };
      batch.set(snapshot.ref, patch, { merge: true });
      changed.push({ ...current, ...patch });
      count += 1;
    });
    if (!count) continue;
    batch.set(doc(db, "timeRecords", safeIdPart(date)), { updatedAt: now }, { merge: true });
    await batch.commit();
  }
  patchCachedTimeRecords(changed);
  return changed.length;
}

export async function createDayTeamPeriod(input: Omit<DayTeamPeriod, "id" | "createdAt">) {
  const db = firestore;
  if (!db) throw new Error("Banco indisponível.");
  const createdAt = new Date().toISOString();
  const id = `periodo-${Date.now().toString(36)}`;
  const period: DayTeamPeriod = { ...input, id, createdAt };
  await setDoc(doc(db, COLLECTION, id), period);
  const updatedPoints = await patchSavedPoints(input.employeeIds, input.startDate, input.endDate,
    () => ({ teamId: input.teamId, teamName: input.teamName }));
  return { period, updatedPoints };
}

/**
 * Apaga o período. Nos dias já salvos que estavam com a equipe dele, volta para outro
 * período que ainda cubra o dia ou, se não houver, para a equipe real.
 */
export async function removeDayTeamPeriod(period: DayTeamPeriod) {
  const db = firestore;
  if (!db) throw new Error("Banco indisponível.");
  const others = periods.filter((item) => item.id !== period.id);
  await deleteDoc(doc(db, COLLECTION, period.id));
  return patchSavedPoints(period.employeeIds, period.startDate, period.endDate, (current, date) => {
    if (current.dayTeamId !== period.teamId) return null;
    const other = [...others].reverse().find((item) => item.startDate <= date && date <= item.endDate
      && item.employeeIds.includes(current.employeeId));
    return other
      ? { teamId: other.teamId, teamName: other.teamName }
      : { teamId: current.realTeamId || "", teamName: current.realTeamName || "" };
  });
}
