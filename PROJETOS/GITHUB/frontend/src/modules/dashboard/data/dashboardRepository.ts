import {
  collection,
  getCountFromServer,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { firestore } from "@/services/firebase";
import { todayISO } from "@/utils/format";

export type DashboardMetrics = {
  companies: number;
  employees: number;
  employeeDocuments: number;
  benefitPlans: number;
  benefits: number;
  talentCandidates: number;
  absences: number;
  /** Faltas confirmadas (status FALTA) por dia salvo do mês atual. */
  absencesByDate: Record<string, number>;
};

const emptyMetrics: DashboardMetrics = {
  companies: 0,
  employees: 0,
  employeeDocuments: 0,
  benefitPlans: 0,
  benefits: 0,
  talentCandidates: 0,
  absences: 0,
  absencesByDate: {},
};

let cachedMetrics: { value: DashboardMetrics; loadedAt: number } | null = null;
let pendingMetrics: Promise<DashboardMetrics> | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000;

async function collectionCount(name: string, filterField?: string, filterValue?: string) {
  if (!firestore) return 0;

  const baseQuery = filterField && filterValue !== undefined
    ? query(collection(firestore, name), where(filterField, "!=", filterValue))
    : query(collection(firestore, name));

  const snapshot = await getCountFromServer(baseQuery);
  return snapshot.data().count;
}

// Faltas do MÊS ATUAL (22/12/2026), no mesmo critério do card "Total de
// Faltas" do Controle RH: pontos com status FALTA (absence_confirmed) nos dias
// salvos. Conta direto no banco, um dia por vez, sem baixar o ponto inteiro.
// Fim de semana e feriado saem na tela (os feriados vêm do cadastro do ponto).
async function absencesByDate() {
  const db = firestore;
  if (!db) return {} as Record<string, number>;
  try {
    const hoje = todayISO();
    const dias = await getDocs(query(
      collection(db, "timekeepingDayTables"),
      where("date", ">=", `${hoje.slice(0, 7)}-01`),
      where("date", "<=", hoje),
    ));
    const datas = [...new Set(dias.docs.map((doc) => String(doc.get("date") || "")).filter(Boolean))];
    const contagens = await Promise.all(datas.map(async (date) => {
      const snap = await getCountFromServer(query(
        collection(db, "timeRecords", date, "employeePoints"),
        where("status", "==", "absence_confirmed"),
      ));
      return [date, snap.data().count] as const;
    }));
    return Object.fromEntries(contagens);
  } catch (error) {
    console.warn("Não foi possível contar as faltas do mês.", error);
    return {} as Record<string, number>;
  }
}

export async function loadDashboardMetrics(force = false): Promise<DashboardMetrics> {
  if (!force && cachedMetrics && Date.now() - cachedMetrics.loadedAt < CACHE_TTL_MS) {
    return cachedMetrics.value;
  }
  if (!force && pendingMetrics) return pendingMetrics;

  pendingMetrics = Promise.all([
    collectionCount("companies"),
    collectionCount("employees", "status", "terminated"),
    collectionCount("employeeDocuments"),
    collectionCount("benefitPlans"),
    collectionCount("talentCandidates"),
    absencesByDate(),
    // A tela de Benefícios lista benefitContracts (benefitPlans era o modelo antigo).
    collectionCount("benefitContracts"),
  ]).then(([companies, employees, employeeDocuments, benefitPlans, talentCandidates, faltasPorDia, benefits]) => {
    const value: DashboardMetrics = {
      companies,
      employees,
      employeeDocuments,
      benefitPlans,
      benefits,
      talentCandidates,
      absences: Object.values(faltasPorDia).reduce((total, n) => total + n, 0),
      absencesByDate: faltasPorDia,
    };
    cachedMetrics = { value, loadedAt: Date.now() };
    return value;
  }).catch((error) => {
    console.warn("Não foi possível carregar os indicadores do painel.", error);
    return cachedMetrics?.value || emptyMetrics;
  }).finally(() => {
    pendingMetrics = null;
  });

  return pendingMetrics;
}
