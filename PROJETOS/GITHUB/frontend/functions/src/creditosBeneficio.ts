import type { Firestore } from "firebase-admin/firestore";

// Créditos de benefício para a Performance (fatia 3, 15/12/2026).
// GET .../pontoPerformance/creditosBeneficio?de=AAAA-MM-DD&ate=AAAA-MM-DD
// Devolve uma linha por crédito (benefitCredits, gravados ao exportar o pedido
// em Benefícios › Apuração), em TODAS as situações: a Performance usa
// "cancelado"/"estornado" + ultimaAlteracao para tirar o que deixou de valer.
// de/até filtram pelo PERÍODO do benefício (entra quem cruza o intervalo);
// sem eles, vem tudo.

export interface CreditoBeneficio {
  id: string;
  pedidoId: string;
  // mesmo id do funcionário no ponto (timeRecords/{dia}/employeePoints.employeeId)
  funcionarioId: string;
  funcionario: string;
  beneficioId: string;
  beneficio: string;
  valor: number;
  dataCredito: string;
  periodoInicio: string;
  periodoFim: string;
  periodicidade: "mensal" | "quinzenal";
  diasUteis: number;
  diasPagos: number;
  situacao: "ativo" | "cancelado" | "estornado";
  motivo: string;
  ultimaAlteracao: string;
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const SITUACAO: Record<string, CreditoBeneficio["situacao"]> = { active: "ativo", cancelled: "cancelado", reversed: "estornado" };

export function validarIntervalo(de: unknown, ate: unknown): { de: string; ate: string } | string {
  const ini = typeof de === "string" ? de : "";
  const fim = typeof ate === "string" ? ate : "";
  if ((ini && !DATA.test(ini)) || (fim && !DATA.test(fim))) return "Use de=AAAA-MM-DD e ate=AAAA-MM-DD.";
  if (ini && fim && ini > fim) return "A data 'de' é depois da data 'ate'.";
  return { de: ini, ate: fim };
}

export async function creditosBeneficio(db: Firestore, de: string, ate: string): Promise<CreditoBeneficio[]> {
  // Um filtro de intervalo só (periodoFim >= de): índice simples, sem índice composto.
  let consulta: FirebaseFirestore.Query = db.collection("benefitCredits");
  if (de) consulta = consulta.where("periodEnd", ">=", de);
  const snapshot = await consulta.get();
  return snapshot.docs
    .map((doc) => {
      const c = doc.data();
      return {
        id: doc.id,
        pedidoId: String(c.orderId || ""),
        funcionarioId: String(c.employeeId || ""),
        funcionario: String(c.employeeName || ""),
        beneficioId: String(c.benefitId || ""),
        beneficio: String(c.benefitName || ""),
        valor: Number(c.value) || 0,
        dataCredito: String(c.creditDate || ""),
        periodoInicio: String(c.periodStart || ""),
        periodoFim: String(c.periodEnd || ""),
        periodicidade: c.periodicity === "biweekly" ? "quinzenal" : "mensal",
        diasUteis: Number(c.businessDays) || 0,
        diasPagos: Number(c.payableDays) || 0,
        situacao: SITUACAO[String(c.status)] || "ativo",
        motivo: String(c.statusReason || ""),
        ultimaAlteracao: String(c.updatedAt || c.createdAt || ""),
      } satisfies CreditoBeneficio;
    })
    .filter((c) => !ate || c.periodoInicio <= ate)
    .sort((a, b) => a.periodoInicio.localeCompare(b.periodoInicio) || a.beneficio.localeCompare(b.beneficio) || a.funcionario.localeCompare(b.funcionario));
}
