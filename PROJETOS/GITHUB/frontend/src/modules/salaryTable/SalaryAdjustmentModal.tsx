import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, TrendingUp, X } from "lucide-react";
import ModalPortal from "@/modules/shared/ModalPortal";
import { formatCurrency, formatDate, todayISO } from "@/utils/format";
import type { SalaryAdjustmentChange, SalaryAdjustmentPlan } from "./salaryTableModel";

export interface AdjustmentResult { applied: number; failed: { name: string; message: string }[] }

const percentOf = (from: number, to: number) => (from ? `${((to / from - 1) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2, signDisplay: "always" })}%` : "");
// "Ganhava acima da tabela: mesmo % do nível (+5%)" → "Ganhava acima da tabela: mesmo % do nível"
const ruleText = (rule: string) => rule.replace(/\s*\([+−-][^)]*%\)\s*$/, "");

// Prévia do reajuste da CCT (2026-12-15): quem muda (de → para), quem fica para
// conferência, data de vigência. Nada é gravado antes de confirmar.
export default function SalaryAdjustmentModal({ plan, canAdjust, onCancel, onSaveTableOnly, onApply }: {
  plan: SalaryAdjustmentPlan;
  canAdjust: boolean;
  onCancel: () => void;
  onSaveTableOnly: () => Promise<void>;
  onApply: (effectiveDate: string, onProgress: (done: number) => void) => Promise<AdjustmentResult>;
}) {
  const [effectiveDate, setEffectiveDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AdjustmentResult | null>(null);
  const today = todayISO();
  const totalFrom = plan.changes.reduce((sum, item) => sum + item.from, 0);
  const totalTo = plan.changes.reduce((sum, item) => sum + item.to, 0);
  const hasChanges = plan.changes.length > 0;
  const groups = useMemo(() => {
    const map = new Map<string, SalaryAdjustmentChange[]>();
    plan.changes.forEach((item) => map.set(item.roleName, [...(map.get(item.roleName) || []), item]));
    return Array.from(map.entries());
  }, [plan.changes]);

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (runError) {
      console.error(runError);
      setError(runError instanceof Error ? runError.message : "Não foi possível concluir.");
    } finally {
      setBusy(false);
    }
  }

  const apply = () => run(async () => {
    if (!effectiveDate) throw new Error("Informe a data de vigência.");
    if (effectiveDate > today) throw new Error(`O reajuste vale a partir de ${formatDate(effectiveDate)}. Aplique nesse dia (o salário do cadastro é o de hoje).`);
    setResult(await onApply(effectiveDate, setProgress));
  });

  return (
    <ModalPortal className="modal-backdrop">
      <div className="modal-panel salary-adjust-modal" role="dialog" aria-modal="true" aria-labelledby="salary-adjust-title">
        <header className="modal-header">
          <span className="salary-adjust-icon" aria-hidden><TrendingUp size={22} /></span>
          <div>
            <h2 id="salary-adjust-title">Reajuste de salários pela CCT</h2>
            <p>{plan.roles.join(" · ")}</p>
            <small>Só funcionários CLT ativos. Contrato e diarista não mudam.</small>
          </div>
          {!busy && !result ? <button className="icon-button" type="button" aria-label="Fechar" onClick={onCancel}><X size={18} /></button> : null}
        </header>

        {result ? (
          <>
            <div className="salary-adjust-body">
              <div className="salary-adjust-done">
                <CheckCircle2 size={28} aria-hidden />
                <div>
                  <strong>{result.applied} salário(s) reajustado(s)</strong>
                  <p>A tabela foi salva e cada mudança ficou no histórico de salário do funcionário.</p>
                </div>
              </div>
              {result.failed.length ? (
                <div className="salary-adjust-alert">
                  <AlertTriangle size={18} aria-hidden />
                  <div>
                    <strong>{result.failed.length} não foram gravados — ajuste no cadastro de cada um:</strong>
                    <ul>{result.failed.map((item) => <li key={item.name}>{item.name}: {item.message}</li>)}</ul>
                  </div>
                </div>
              ) : null}
            </div>
            <footer className="modal-footer"><div /><div className="salary-adjust-buttons"><button className="btn btn-primary" type="button" onClick={onCancel}>Fechar</button></div></footer>
          </>
        ) : (
          <>
            <div className="salary-adjust-body">
              {hasChanges ? <div className="salary-adjust-stats">
                <div><small>Salários que mudam</small><strong>{plan.changes.length}</strong></div>
                <div><small>Folha dessas pessoas hoje</small><strong>{formatCurrency(totalFrom)}</strong></div>
                <div><small>Folha depois do reajuste</small><strong>{formatCurrency(totalTo)}</strong></div>
                <div className="is-highlight"><small>Aumento por mês</small><strong>+{formatCurrency(totalTo - totalFrom)}</strong><span>{percentOf(totalFrom, totalTo)}</span></div>
              </div> : null}

              {hasChanges ? (
                <div className="salary-adjust-table-wrap">
                  <table className="salary-adjust-table">
                    <thead>
                      <tr><th>Funcionário</th><th>Nível</th><th className="is-number">Salário hoje</th><th className="is-number">Salário novo</th><th className="is-number">Diferença</th></tr>
                    </thead>
                    {groups.map(([roleName, items]) => (
                      <tbody key={roleName}>
                        <tr className="salary-adjust-group"><th colSpan={5}>{roleName} <small>{items.length} pessoa(s)</small></th></tr>
                        {items.map((item) => (
                          <tr key={item.employee.id}>
                            <td>
                              <strong>{item.employee.name}</strong>
                              <small>{item.employee.position || item.employee.role} · {ruleText(item.rule)}</small>
                            </td>
                            <td>{item.level || "—"}</td>
                            <td className="is-number is-old">{formatCurrency(item.from)}</td>
                            <td className="is-number"><strong>{formatCurrency(item.to)}</strong></td>
                            <td className="is-number"><span className="salary-adjust-delta">+{formatCurrency(item.to - item.from)} <small>{percentOf(item.from, item.to)}</small></span></td>
                          </tr>
                        ))}
                      </tbody>
                    ))}
                  </table>
                </div>
              ) : (
                <div className="salary-adjust-empty">
                  <strong>Nenhum salário muda com esta alteração.</strong>
                  <p>Não há CLT ativo nesta função, ou todos já estão no valor novo. Para gravar os valores, use “Salvar só a tabela”.</p>
                </div>
              )}

              {plan.review.length ? (
                <details className="salary-adjust-alert">
                  <summary><AlertTriangle size={18} aria-hidden /> <strong>{plan.review.length} funcionário(s) para conferir</strong>. Eles não serão alterados</summary>
                  <ul>{plan.review.map((item) => <li key={item.employee.id}><strong>{item.employee.name}</strong> · {item.employee.position || item.employee.role} · {formatCurrency(Number(item.employee.salary) || 0)} — {item.reason}</li>)}</ul>
                </details>
              ) : null}

              {hasChanges ? <p className="salary-adjust-note">“Reajustar” salva a tabela e grava o salário novo de cada pessoa, com a vigência, no histórico. “Salvar só a tabela” mantém os salários de hoje: essas pessoas passam a aparecer como “Abaixo da tabela” e não são reajustadas depois por aqui.</p> : null}
              {hasChanges && !canAdjust ? <p className="salary-table-error">Você não tem permissão para editar funcionários: dá para salvar só a tabela.</p> : null}
              {error ? <p className="salary-table-error">{error}</p> : null}
            </div>

            <footer className="modal-footer">
              {hasChanges && canAdjust ? (
                <label className="salary-adjust-date">
                  <span>Vigência</span>
                  <input type="date" value={effectiveDate} max={today} disabled={busy} onChange={(event) => setEffectiveDate(event.target.value)} />
                </label>
              ) : <div />}
              <div className="salary-adjust-buttons">
                {busy && progress ? <span className="salary-adjust-progress">Gravando {progress} de {plan.changes.length}…</span> : null}
                <button className="btn btn-secondary" type="button" disabled={busy} onClick={onCancel}>Cancelar</button>
                <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => void run(onSaveTableOnly)}
                  title={hasChanges ? "Grava os valores da função e mantém os salários de hoje: essas pessoas ficam “Abaixo da tabela” e não serão reajustadas depois por aqui." : undefined}>
                  Salvar só a tabela
                </button>
                {hasChanges && canAdjust ? (
                  <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void apply()}>
                    {busy ? "Gravando…" : `Reajustar ${plan.changes.length} salário(s)`}
                  </button>
                ) : null}
              </div>
            </footer>
          </>
        )}
      </div>
    </ModalPortal>
  );
}
