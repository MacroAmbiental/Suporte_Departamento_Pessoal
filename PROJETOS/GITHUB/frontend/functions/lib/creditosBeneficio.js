"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validarIntervalo = validarIntervalo;
exports.creditosBeneficio = creditosBeneficio;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const SITUACAO = { active: "ativo", cancelled: "cancelado", reversed: "estornado" };
function validarIntervalo(de, ate) {
    const ini = typeof de === "string" ? de : "";
    const fim = typeof ate === "string" ? ate : "";
    if ((ini && !DATA.test(ini)) || (fim && !DATA.test(fim)))
        return "Use de=AAAA-MM-DD e ate=AAAA-MM-DD.";
    if (ini && fim && ini > fim)
        return "A data 'de' é depois da data 'ate'.";
    return { de: ini, ate: fim };
}
async function creditosBeneficio(db, de, ate) {
    // Um filtro de intervalo só (periodoFim >= de): índice simples, sem índice composto.
    let consulta = db.collection("benefitCredits");
    if (de)
        consulta = consulta.where("periodEnd", ">=", de);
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
        };
    })
        .filter((c) => !ate || c.periodoInicio <= ate)
        .sort((a, b) => a.periodoInicio.localeCompare(b.periodoInicio) || a.beneficio.localeCompare(b.beneficio) || a.funcionario.localeCompare(b.funcionario));
}
//# sourceMappingURL=creditosBeneficio.js.map