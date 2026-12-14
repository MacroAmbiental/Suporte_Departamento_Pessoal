import { collection, doc, getDocs, query, where, writeBatch } from "firebase/firestore";
import { firestore } from "@/services/firebase";
import type { BenefitContract, Employee } from "@/types/domain";
import { periodKey, periodRange, type BenefitPeriodPart } from "../calculation/benefitCalculation";

// Créditos de benefício (14/12/2026, pedido da Performance): ao exportar o pedido
// do fornecedor, o DP registra o que foi creditado a cada funcionário. Antes nada
// ficava gravado (a Apuração é recalculada do ponto a cada abertura).
//  - benefitOrders: um documento por exportação (o "pedido");
//  - benefitCredits: uma linha por funcionário do pedido (é o que a Performance lê).
// Exportar de novo o mesmo benefício + período substitui a linha ativa anterior
// do mesmo funcionário (a antiga fica "cancelled", com replacedByOrderId).
export const BENEFIT_ORDERS_COLLECTION = "benefitOrders";
export const BENEFIT_CREDITS_COLLECTION = "benefitCredits";

export type BenefitCreditStatus = "active" | "cancelled" | "reversed";
export type BenefitPeriodicity = "monthly" | "biweekly";
export type BenefitPerson = { id: string; name: string };

export type BenefitCredit = {
  id: string;
  orderId: string;
  benefitId: string;
  benefitName: string;
  companyId: string;
  // Mesmo id do funcionário no ponto (timeRecords/{dia}/employeePoints.employeeId).
  employeeId: string;
  employeeName: string;
  value: number;
  creditDate: string;
  periodStart: string;
  periodEnd: string;
  periodKey: string;
  periodPart: BenefitPeriodPart;
  periodicity: BenefitPeriodicity;
  // Dias úteis do período (calendário ou corrigido pelo DP) e dias pagos ao funcionário.
  businessDays: number;
  payableDays: number;
  status: BenefitCreditStatus;
  replacedByOrderId?: string;
  statusReason?: string;
  createdAt: string;
  createdBy: BenefitPerson;
  updatedAt: string;
  updatedBy: BenefitPerson;
};

export type BenefitOrder = {
  id: string;
  benefitId: string;
  benefitName: string;
  companyId: string;
  creditDate: string;
  periodStart: string;
  periodEnd: string;
  periodKey: string;
  periodPart: BenefitPeriodPart;
  periodicity: BenefitPeriodicity;
  businessDays: number;
  employeeCount: number;
  total: number;
  replacedCredits: number;
  status: "active" | "cancelled";
  createdAt: string;
  createdBy: BenefitPerson;
  updatedAt: string;
};

export const periodicityOf = (part: BenefitPeriodPart): BenefitPeriodicity => (part === "month" ? "monthly" : "biweekly");

const round2 = (value: number) => Math.round(value * 100) / 100;

function requireFirestore() {
  if (!firestore) throw new Error("Firebase/Firestore não configurado.");
  return firestore;
}

// Linhas ativas do mesmo benefício e período (para avisar e substituir).
// Duas igualdades: o Firestore resolve com os índices simples, sem índice composto.
export async function loadActivePeriodCredits(benefitId: string, month: string, part: BenefitPeriodPart) {
  const db = requireFirestore();
  const snapshot = await getDocs(query(
    collection(db, BENEFIT_CREDITS_COLLECTION),
    where("benefitId", "==", benefitId),
    where("periodKey", "==", periodKey(month, part)),
  ));
  return snapshot.docs
    .map((item) => ({ id: item.id, ...(item.data() as Omit<BenefitCredit, "id">) }))
    .filter((credit) => credit.status === "active");
}

export async function saveBenefitOrder(params: {
  benefit: BenefitContract;
  month: string;
  part: BenefitPeriodPart;
  businessDays: number;
  creditDate: string;
  rows: { employee: Employee; value: number; payableDays: number }[];
  person: BenefitPerson;
}) {
  const db = requireFirestore();
  const { benefit, month, part, businessDays, creditDate, rows, person } = params;
  const { start, end } = periodRange(month, part);
  const key = periodKey(month, part);
  const periodicity = periodicityOf(part);
  const now = new Date().toISOString();

  const employeeIds = new Set(rows.map((row) => row.employee.id));
  const replaced = (await loadActivePeriodCredits(benefit.id, month, part)).filter((credit) => employeeIds.has(credit.employeeId));

  const orderRef = doc(collection(db, BENEFIT_ORDERS_COLLECTION));
  const order: Omit<BenefitOrder, "id"> = {
    benefitId: benefit.id,
    benefitName: benefit.name,
    companyId: benefit.companyId || "",
    creditDate,
    periodStart: start,
    periodEnd: end,
    periodKey: key,
    periodPart: part,
    periodicity,
    businessDays,
    employeeCount: rows.length,
    total: round2(rows.reduce((sum, row) => sum + row.value, 0)),
    replacedCredits: replaced.length,
    status: "active",
    createdAt: now,
    createdBy: person,
    updatedAt: now,
  };

  // Um lote aceita 500 gravações: quebra em partes (pedido grande + substituições).
  type Write = (batch: ReturnType<typeof writeBatch>) => void;
  const writes: Write[] = [
    (batch) => batch.set(orderRef, order),
    ...replaced.map<Write>((credit) => (batch) => batch.update(doc(db, BENEFIT_CREDITS_COLLECTION, credit.id), {
      status: "cancelled",
      replacedByOrderId: orderRef.id,
      statusReason: "Substituído por novo pedido do mesmo período.",
      updatedAt: now,
      updatedBy: person,
    })),
    ...rows.map<Write>(({ employee, value, payableDays }) => (batch) => {
      const credit: Omit<BenefitCredit, "id"> = {
        orderId: orderRef.id,
        benefitId: benefit.id,
        benefitName: benefit.name,
        companyId: benefit.companyId || "",
        employeeId: employee.id,
        employeeName: employee.name,
        value: round2(value),
        creditDate,
        periodStart: start,
        periodEnd: end,
        periodKey: key,
        periodPart: part,
        periodicity,
        businessDays,
        payableDays,
        status: "active",
        createdAt: now,
        createdBy: person,
        updatedAt: now,
        updatedBy: person,
      };
      batch.set(doc(collection(db, BENEFIT_CREDITS_COLLECTION)), credit);
    }),
  ];
  for (let index = 0; index < writes.length; index += 450) {
    const batch = writeBatch(db);
    writes.slice(index, index + 450).forEach((write) => write(batch));
    await batch.commit();
  }
  return { orderId: orderRef.id, replaced: replaced.length };
}
