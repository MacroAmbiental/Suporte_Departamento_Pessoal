import { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, ChevronDown, ChevronRight, ReceiptText, RefreshCw, Undo2, X } from "lucide-react";
import ModalPortal from "@/modules/shared/ModalPortal";
import { useAuth } from "@/hooks/useAuth";
import { useDomainData } from "@/hooks/useDomainData";
import { formatCurrency, formatDate, formatDateTime } from "@/utils/format";
import type { BenefitContract } from "@/types/domain";
import {
  cancelBenefitOrder, loadBenefitOrders, loadOrderCredits, reverseBenefitCredit,
  type BenefitCredit, type BenefitCreditStatus, type BenefitOrder,
} from "../data/benefitCreditsRepository";
import "./benefitCredits.css";

const partLabel: Record<string, string> = { month: "Mês inteiro", first_half: "1ª quinzena", second_half: "2ª quinzena" };
const creditStatusLabel: Record<BenefitCreditStatus, string> = { active: "Ativo", cancelled: "Cancelado", reversed: "Estornado" };
const monthLabel = (start: string) => `${start.slice(5, 7)}/${start.slice(0, 4)}`;

type Pending =
  | { kind: "cancel"; order: BenefitOrder }
  | { kind: "reverse"; order: BenefitOrder; credit: BenefitCredit };

// Créditos enviados (fatia 2, 15/12/2026): os pedidos registrados ao exportar
// (Apuração › Exportar pedido), com os funcionários de cada um. Cancelar = o pedido
// não valeu; estornar = o crédito de um funcionário foi devolvido. A Performance
// lê a situação de cada linha.
export default function BenefitCreditsTab({ benefit }: { benefit: BenefitContract }) {
  const { user } = useAuth();
  const data = useDomainData();
  const [orders, setOrders] = useState<BenefitOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [credits, setCredits] = useState<Record<string, BenefitCredit[]>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const person = { id: user?.id || "", name: user?.name || user?.username || "" };

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setOrders(await loadBenefitOrders(benefit.id));
    } catch (error) {
      console.error(error);
      setLoadError("Não foi possível carregar os pedidos. Recarregue a página.");
    } finally {
      setLoading(false);
    }
  }, [benefit.id]);

  useEffect(() => { void reload(); }, [reload]);

  async function toggle(order: BenefitOrder) {
    if (openId === order.id) { setOpenId(null); return; }
    setOpenId(order.id);
    if (!credits[order.id]) {
      try {
        const list = await loadOrderCredits(order.id);
        setCredits((current) => ({ ...current, [order.id]: list }));
      } catch (error) {
        console.error(error);
        setCredits((current) => ({ ...current, [order.id]: [] }));
      }
    }
  }

  function ask(next: Pending) {
    setPending(next);
    setReason("");
    setActionError("");
  }

  async function confirmAction() {
    if (!pending || busy) return;
    const text = reason.trim();
    if (text.length < 5) { setActionError("Escreva o motivo (pelo menos 5 letras)."); return; }
    setBusy(true);
    setActionError("");
    try {
      const ok = await data.confirmAccessKey({
        title: pending.kind === "cancel" ? "Cancelar pedido de benefício" : "Estornar crédito",
        description: "Informe a chave de acesso para confirmar.",
        confirmLabel: "Confirmar",
      });
      if (!ok) return;
      if (pending.kind === "cancel") {
        const result = await cancelBenefitOrder(pending.order, text, person);
        setNotice(`Pedido cancelado: ${result.cancelled} crédito(s) marcados como cancelados.`);
      } else {
        await reverseBenefitCredit(pending.credit, text, person);
        setNotice(`Crédito de ${pending.credit.employeeName} estornado.`);
      }
      const orderId = pending.order.id;
      setPending(null);
      await reload();
      const list = await loadOrderCredits(orderId);
      setCredits((current) => ({ ...current, [orderId]: list }));
    } catch (error) {
      console.error(error);
      setActionError(error instanceof Error ? error.message : "Não foi possível concluir.");
    } finally {
      setBusy(false);
    }
  }

  const totals = useMemo(() => {
    const active = orders.filter((order) => order.status === "active");
    return { count: active.length, total: active.reduce((sum, order) => sum + (order.total || 0), 0) };
  }, [orders]);

  return (
    <section className="benefit-credits">
      <div className="benefit-credits-heading">
        <div>
          <h3>Créditos enviados</h3>
          <p>Pedidos registrados ao exportar o pedido na Apuração. Cancele um pedido que não valeu ou estorne o crédito de um funcionário que foi devolvido.</p>
        </div>
        <button className="btn btn-secondary" type="button" disabled={loading} onClick={() => void reload()}><RefreshCw size={15} /> Atualizar</button>
      </div>

      {notice ? <div className="benefits-compact-alert is-success"><span>{notice}</span><button className="icon-button" type="button" aria-label="Fechar aviso" onClick={() => setNotice("")}><X size={14} /></button></div> : null}
      {loadError ? <p className="benefit-sheet-error">{loadError}</p> : null}

      {!loading && orders.length ? (
        <p className="benefit-credits-summary">{orders.length} pedido(s) · {totals.count} ativo(s) somando <strong>{formatCurrency(totals.total)}</strong></p>
      ) : null}

      {loading ? <p className="benefits-empty-state">Carregando pedidos…</p> : null}
      {!loading && !orders.length && !loadError ? (
        <div className="benefit-credits-empty">
          <ReceiptText size={28} aria-hidden />
          <strong>Nenhum pedido registrado ainda.</strong>
          <p>Na Apuração, use “Exportar pedido” com “Registrar como crédito enviado” marcado.</p>
        </div>
      ) : null}

      <div className="benefit-credits-list">
        {orders.map((order) => {
          const open = openId === order.id;
          const list = credits[order.id];
          const cancelled = order.status === "cancelled";
          return (
            <article className={`benefit-credit-order${cancelled ? " is-cancelled" : ""}${open ? " is-open" : ""}`} key={order.id}>
              <button type="button" className="benefit-credit-order-head" aria-expanded={open} onClick={() => void toggle(order)}>
                {open ? <ChevronDown size={18} aria-hidden /> : <ChevronRight size={18} aria-hidden />}
                <div className="benefit-credit-order-period">
                  <strong>{monthLabel(order.periodStart)}</strong>
                  <small>{partLabel[order.periodPart] || order.periodPart}</small>
                </div>
                <div className="benefit-credit-order-info">
                  <span>Crédito em <strong>{formatDate(order.creditDate)}</strong> · {order.employeeCount} funcionário(s)</span>
                  <small>Exportado em {formatDateTime(order.createdAt)} por {order.createdBy?.name || "—"}{order.replacedCredits ? ` · substituiu ${order.replacedCredits} crédito(s) anteriores` : ""}</small>
                </div>
                <div className="benefit-credit-order-total">
                  <strong>{formatCurrency(order.total || 0)}</strong>
                  <span className={`benefit-credit-status is-${cancelled ? "cancelled" : "active"}`}>{cancelled ? "Cancelado" : "Ativo"}</span>
                  {order.reversedCredits ? <span className="benefit-credit-status is-reversed">{order.reversedCredits} estorno(s)</span> : null}
                </div>
              </button>

              {open ? (
                <div className="benefit-credit-order-body">
                  {cancelled ? (
                    <p className="benefit-credit-reason">Cancelado em {formatDateTime(order.cancelledAt || order.updatedAt)} por {order.cancelledBy?.name || "—"}: {order.statusReason || "sem motivo"}</p>
                  ) : (
                    <div className="benefit-credit-order-actions">
                      <button className="btn btn-secondary benefit-credit-danger" type="button" onClick={() => ask({ kind: "cancel", order })}><Ban size={15} /> Cancelar pedido</button>
                    </div>
                  )}
                  {!list ? <p className="benefits-empty-state">Carregando funcionários…</p> : (
                    <div className="benefit-credit-table-wrap">
                      <table className="benefit-credit-table">
                        <thead><tr><th>Funcionário</th><th className="is-number">Dias pagos</th><th className="is-number">Valor</th><th>Situação</th><th aria-label="Ações" /></tr></thead>
                        <tbody>
                          {list.map((credit) => (
                            <tr key={credit.id} className={credit.status === "active" ? "" : "is-muted"}>
                              <td><strong>{credit.employeeName}</strong>{credit.statusReason && credit.status !== "active" ? <small>{credit.statusReason}</small> : null}</td>
                              <td className="is-number">{credit.payableDays} de {credit.businessDays}</td>
                              <td className="is-number">{formatCurrency(credit.value)}</td>
                              <td><span className={`benefit-credit-status is-${credit.status}`}>{creditStatusLabel[credit.status]}</span>{credit.status !== "active" ? <small>{formatDateTime(credit.updatedAt)} · {credit.updatedBy?.name || "—"}</small> : null}</td>
                              <td className="is-actions">
                                {credit.status === "active" && !cancelled ? (
                                  <button className="btn btn-ghost" type="button" onClick={() => ask({ kind: "reverse", order, credit })}><Undo2 size={15} /> Estornar</button>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                          {!list.length ? <tr><td colSpan={5} className="benefits-empty-state">Nenhum crédito neste pedido.</td></tr> : null}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      {pending ? (
        <ModalPortal className="modal-backdrop">
          <div className="modal-panel benefit-credit-modal" role="dialog" aria-modal="true" aria-labelledby="benefit-credit-modal-title">
            <header className="modal-header">
              <div>
                <h2 id="benefit-credit-modal-title">{pending.kind === "cancel" ? "Cancelar pedido" : "Estornar crédito"}</h2>
                <p>
                  {pending.kind === "cancel"
                    ? `${benefit.name} · ${monthLabel(pending.order.periodStart)} (${partLabel[pending.order.periodPart]}) · ${pending.order.employeeCount} funcionário(s) · ${formatCurrency(pending.order.total || 0)}`
                    : `${pending.credit.employeeName} · ${formatCurrency(pending.credit.value)} · ${monthLabel(pending.order.periodStart)} (${partLabel[pending.order.periodPart]})`}
                </p>
              </div>
              {!busy ? <button className="icon-button" type="button" aria-label="Fechar" onClick={() => setPending(null)}><X size={18} /></button> : null}
            </header>
            <div className="benefit-credit-modal-body">
              <p className="muted">
                {pending.kind === "cancel"
                  ? "Use quando o pedido não foi enviado ao fornecedor ou foi feito errado. Todos os créditos ativos deste pedido passam a “Cancelado”."
                  : "Use quando o crédito foi feito e depois devolvido. Só este funcionário passa a “Estornado”; o resto do pedido continua valendo."}
              </p>
              <label className="field">
                <span>Motivo *</span>
                <textarea rows={3} maxLength={300} value={reason} autoFocus onChange={(event) => setReason(event.target.value)} placeholder={pending.kind === "cancel" ? "ex.: pedido refeito com os dias corrigidos" : "ex.: funcionário desligado antes do crédito"} />
              </label>
              {actionError ? <p className="benefit-sheet-error">{actionError}</p> : null}
            </div>
            <footer className="modal-footer">
              <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => setPending(null)}>Voltar</button>
              <button className="btn btn-primary benefit-credit-danger-solid" type="button" disabled={busy} onClick={() => void confirmAction()}>
                {busy ? "Gravando…" : pending.kind === "cancel" ? "Cancelar pedido" : "Estornar crédito"}
              </button>
            </footer>
          </div>
        </ModalPortal>
      ) : null}
    </section>
  );
}
