import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import type { TelaTour } from "./roteiros";
import { Mascote, NOME_MASCOTE } from "./Mascote";
import { elementoDoAlvo, explicacoesDaTela } from "./explorarDados";
import { useSaidaAnimada } from "../movimento/useSaidaAnimada";

// MODO PERGUNTA do mascote (18/12/2026, pedido do usuário): depois que a
// pessoa já viu o passo a passo de uma tela, abrir a ajuda de novo deixa a
// tela PARADA (nada clica por baixo) e o mascote aparece explicando o que
// estiver debaixo do mouse — sem ficar em Voltar/Próximo. No celular, tocar
// no item faz o mesmo. Os textos são os MESMOS dos roteiros (data-tour).

interface Ret {
  top: number;
  left: number;
  width: number;
  height: number;
}

const FOLGA = 6;
const MARGEM = 16;
const DIST = 12;

function retDe(el: Element): Ret | null {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
}

function posicao(alvo: Ret, card: { w: number; h: number }) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const baixo = alvo.top + alvo.height + FOLGA + DIST;
  const cima = alvo.top - FOLGA - DIST - card.h;
  let top: number;
  let left = alvo.left + alvo.width / 2 - card.w / 2;
  if (vh - baixo >= card.h + MARGEM) top = baixo;
  else if (cima >= MARGEM) top = cima;
  else {
    top = alvo.top + alvo.height / 2 - card.h / 2;
    const direita = alvo.left + alvo.width + FOLGA + DIST;
    left = vw - direita >= card.w + MARGEM ? direita : alvo.left - FOLGA - DIST - card.w;
  }
  const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b));
  return { top: lim(top, MARGEM, vh - card.h - MARGEM), left: lim(left, MARGEM, vw - card.w - MARGEM) };
}

interface Props {
  secao: TelaTour;
  onFechar: () => void;
  onPassoAPasso: () => void;
}

export function TourExplorar({ secao, onFechar, onPassoAPasso }: Props) {
  const explicacoes = useMemo(() => explicacoesDaTela(secao), [secao]);
  const [atual, setAtual] = useState<string | null>(null);
  const [rets, setRets] = useState<Record<string, Ret>>({});
  const [card, setCard] = useState({ w: 0, h: 0 });
  const cardRef = useRef<HTMLDivElement>(null);
  const espera = useRef<number>(0);
  const camadaRef = useRef<HTMLDivElement>(null);
  useSaidaAnimada(camadaRef);
  const mobile = window.innerWidth <= 860;

  // Retângulos de tudo que o mascote sabe explicar e está visível agora
  // (acompanha rolagem/redimensionar a cada frame, como o passo a passo).
  useEffect(() => {
    let id = 0;
    const medir = () => {
      const novo: Record<string, Ret> = {};
      for (const alvo of explicacoes.keys()) {
        const el = elementoDoAlvo(alvo);
        const r = el && retDe(el);
        if (r) novo[alvo] = r;
      }
      setRets((ant) => (JSON.stringify(ant) === JSON.stringify(novo) ? ant : novo));
      const c = cardRef.current;
      if (c) setCard((ant) => (ant.w === c.offsetWidth && ant.h === c.offsetHeight ? ant : { w: c.offsetWidth, h: c.offsetHeight }));
      id = requestAnimationFrame(medir);
    };
    medir();
    return () => cancelAnimationFrame(id);
  }, [explicacoes]);

  // O que está debaixo do ponteiro: entre as áreas que a Lia sabe explicar e
  // contêm o ponto, a menor (a mais interna).
  function alvoNoPonto(x: number, y: number): string | null {
    let melhor: string | null = null;
    let menorArea = Infinity;
    for (const [alvo, q] of Object.entries(rets)) {
      if (x < q.left || x > q.left + q.width || y < q.top || y > q.top + q.height) continue;
      const area = q.width * q.height;
      if (area < menorArea) {
        menorArea = area;
        melhor = alvo;
      }
    }
    return melhor;
  }

  function aoMover(x: number, y: number, imediato = false) {
    const a = alvoNoPonto(x, y);
    window.clearTimeout(espera.current);
    // pequeno atraso: passar o mouse "de passagem" não fica trocando o balão
    if (imediato) setAtual(a);
    else espera.current = window.setTimeout(() => setAtual(a), a ? 110 : 350);
  }

  useEffect(() => () => window.clearTimeout(espera.current), []);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onFechar]);

  const exp = atual ? explicacoes.get(atual) : undefined;
  const r = atual ? rets[atual] : undefined;
  const pos = r ? posicao(r, card) : null;

  return (
    <div className="tour tour--explorar" ref={camadaRef} role="dialog" aria-modal="true" aria-label={`Ajuda da ${NOME_MASCOTE}: modo pergunta`}>
      <div
        className="tour__bloqueio tour__bloqueio--explorar"
        onPointerMove={(e) => e.pointerType === "mouse" && aoMover(e.clientX, e.clientY)}
        onPointerDown={(e) => aoMover(e.clientX, e.clientY, true)}
      />

      {/* Contorno leve em tudo que dá pra perguntar. */}
      {Object.entries(rets).map(([alvo, q]) => (
        <div
          key={alvo}
          className={`tour-explorar__marca${alvo === atual ? " is-ativa" : ""}`}
          style={{ top: q.top - FOLGA, left: q.left - FOLGA, width: q.width + FOLGA * 2, height: q.height + FOLGA * 2 }}
        />
      ))}

      <div className="tour-explorar__barra">
        <span>
          <strong>Modo pergunta:</strong> {mobile ? "toque" : "passe o mouse"} no que quiser saber.
        </span>
        <button type="button" className="btn btn-secondary" onClick={onPassoAPasso}>
          Ver passo a passo
        </button>
        <button type="button" className="tour__fechar" onClick={onFechar} aria-label="Fechar ajuda">
          <X size={16} />
        </button>
      </div>

      {exp && pos && (
        <div ref={cardRef} className="tour__card tour-explorar__card" style={{ top: pos.top, left: pos.left, visibility: card.w > 0 ? "visible" : "hidden" }}>
          <div className="tour__mascote">
            <Mascote tamanho={mobile ? 56 : 80} />
          </div>
          <div className="tour__balao" key={exp.alvo}>
            <div className="tour__balao-topo">
              <strong>{exp.titulo}</strong>
            </div>
            <p className="tour__texto tour-explorar__texto">{exp.texto}</p>
          </div>
        </div>
      )}
      {!exp && Object.keys(rets).length === 0 && (
        <div className="tour__card tour-explorar__card" style={{ top: "40%", left: "50%", transform: "translateX(-50%)" }}>
          <div className="tour__mascote">
            <Mascote tamanho={80} />
          </div>
          <div className="tour__balao">
            <p className="tour__texto">Nesta parte ainda não sei explicar cada item. Use “Ver passo a passo” para o básico do sistema.</p>
          </div>
        </div>
      )}
    </div>
  );
}
