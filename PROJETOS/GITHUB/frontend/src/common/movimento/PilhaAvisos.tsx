import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Info, X, XCircle } from "lucide-react";
import { dispensarAviso, ouvirAvisos, type Aviso } from "./avisos";
import { CheckDesenhado } from "./CheckDesenhado";
import "./movimento.css";

// Pilha de avisos (18/12/2026 — padrão visual novo): os avisos chegam pelo
// canto, ficam EMPILHADOS (o mais novo na frente, os outros espiando atrás,
// menores) e se ABREM em lista quando o mouse passa por cima — nessa hora o
// tempo para de correr. Cada um some sozinho com animação de saída (ou no X).
// Sucesso traz o check que se desenha.

const SAIDA_MS = 220;
const VISIVEIS_FECHADA = 3;
const GAP = 10;
const PASSO_FECHADA = 14;

function Icone({ tipo }: { tipo: Aviso["tipo"] }) {
  if (tipo === "sucesso") return <CheckDesenhado tamanho={22} />;
  if (tipo === "erro") return <XCircle size={22} aria-hidden="true" />;
  if (tipo === "alerta") return <AlertTriangle size={22} aria-hidden="true" />;
  return <Info size={22} aria-hidden="true" />;
}

export function PilhaAvisos() {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [aberta, setAberta] = useState(false);
  const [saindo, setSaindo] = useState<Set<number>>(new Set());
  const [alturas, setAlturas] = useState<Record<number, number>>({});
  const restante = useRef(new Map<number, number>());
  const refs = useRef(new Map<number, HTMLLIElement>());

  useEffect(() => ouvirAvisos(setAvisos), []);

  function fechar(id: number) {
    setSaindo((s) => (s.has(id) ? s : new Set(s).add(id)));
    window.setTimeout(() => {
      dispensarAviso(id);
      restante.current.delete(id);
      setSaindo((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    }, SAIDA_MS);
  }

  // Relógio único: desconta o tempo de cada aviso, menos com a pilha aberta
  // (a pessoa está lendo).
  useEffect(() => {
    if (avisos.length === 0) return;
    let ultimo = Date.now();
    const id = window.setInterval(() => {
      const agora = Date.now();
      const passou = agora - ultimo;
      ultimo = agora;
      if (aberta) return;
      for (const a of avisos) {
        const r = (restante.current.get(a.id) ?? a.duracaoMs) - passou;
        restante.current.set(a.id, r);
        if (r <= 0 && !saindo.has(a.id)) fechar(a.id);
      }
    }, 150);
    return () => window.clearInterval(id);
  }, [avisos, aberta, saindo]);

  // Altura de cada cartão, pra abrir a lista sem sobrepor.
  useLayoutEffect(() => {
    const novo: Record<number, number> = {};
    for (const a of avisos) novo[a.id] = refs.current.get(a.id)?.offsetHeight ?? 64;
    setAlturas((ant) => (JSON.stringify(ant) === JSON.stringify(novo) ? ant : novo));
  }, [avisos]);

  // Sem avisos, a pilha fecha (senão o próximo já chegaria aberto).
  useEffect(() => {
    if (avisos.length === 0) setAberta(false);
  }, [avisos.length]);

  if (avisos.length === 0) return null;

  let acumulado = 0;
  return createPortal(
    <section
      className={`pilha-avisos${aberta ? " is-aberta" : ""}`}
      aria-label="Notificações"
      onMouseEnter={() => setAberta(true)}
      onMouseLeave={() => setAberta(false)}
      onFocus={() => setAberta(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setAberta(false)}
    >
      <ol style={{ height: aberta ? avisos.reduce((t, a) => t + (alturas[a.id] ?? 64) + GAP, 0) : (alturas[avisos[0].id] ?? 64) + PASSO_FECHADA * Math.min(avisos.length - 1, VISIVEIS_FECHADA - 1) }}>
        {avisos.map((a, i) => {
          const y = aberta ? -acumulado : -i * PASSO_FECHADA;
          acumulado += (alturas[a.id] ?? 64) + GAP;
          const escala = aberta ? 1 : Math.max(0.88, 1 - i * 0.04);
          const escondido = !aberta && i >= VISIVEIS_FECHADA;
          return (
            <li
              key={a.id}
              ref={(el) => {
                if (el) refs.current.set(a.id, el);
                else refs.current.delete(a.id);
              }}
              className="pilha-avisos__item"
              style={{
                transform: `translateY(${y}px) scale(${escala})`,
                zIndex: avisos.length - i,
                opacity: escondido ? 0 : 1,
                pointerEvents: escondido ? "none" : undefined,
              }}
              aria-hidden={escondido || undefined}
            >
              <div
                className={`pilha-avisos__cartao pilha-avisos__cartao--${a.tipo}${saindo.has(a.id) ? " is-saindo" : ""}${!aberta && i > 0 ? " is-atras" : ""}`}
                role={a.tipo === "erro" ? "alert" : "status"}
              >
                <span className="pilha-avisos__icone">
                  <Icone tipo={a.tipo} />
                </span>
                <div className="pilha-avisos__textos">
                  <strong>{a.titulo}</strong>
                  {a.texto && <span>{a.texto}</span>}
                </div>
                <button type="button" className="pilha-avisos__fechar" onClick={() => fechar(a.id)} aria-label="Fechar aviso">
                  <X size={15} />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      {!aberta && avisos.length > 1 && <span className="pilha-avisos__contagem">{avisos.length} avisos</span>}
    </section>,
    document.body,
  );
}
