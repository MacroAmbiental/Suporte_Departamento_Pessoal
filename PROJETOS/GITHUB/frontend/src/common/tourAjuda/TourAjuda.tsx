import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { TelaTour } from "./roteiros";
import { Mascote } from "./Mascote";
import { NOME_MASCOTE, PASSOS_GERAIS, ROTEIROS, type PassoTour } from "./roteiros";
import { TourExplorar } from "./TourExplorar";
import { elementoDoAlvo, jaViuTour, marcarTourVisto } from "./explorarDados";
import "./TourAjuda.css";
import { useSaidaAnimada } from "../movimento/useSaidaAnimada";

interface TourAjudaProps {
  secao: TelaTour;
  nomeTela: string;
  onFechar: () => void;
}

interface Retangulo {
  top: number;
  left: number;
  width: number;
  height: number;
}

// Folga em volta do elemento destacado e distância do balão até ele.
const FOLGA = 8;
const DISTANCIA = 14;
const MARGEM_TELA = 16;
const MS_POR_LETRA = 16;

function alvoVisivel(alvo: string) {
  return Boolean(elementoDoAlvo(alvo));
}

function telaPequena() {
  return window.innerWidth <= 860;
}

function reduzirMovimento() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

// Monta a lista na abertura: só entra o que está visível agora (permissão,
// sub-tela aberta, etapa do assistente, celular). Usa a 1ª variante do
// roteiro que tem algum elemento na tela; se nenhuma tem (sub-tela ainda sem
// roteiro), cai no aviso genérico em vez de uma introdução que não bate com
// o que se vê.
function montarPassos(secao: TelaTour, nomeTela: string): PassoTour[] {
  const mobile = telaPequena();
  const cabe = (p: PassoTour) => (!p.sidebar || !mobile) && (!p.alvo || alvoVisivel(p.alvo));

  const roteiro = (ROTEIROS[secao] ?? [])
    .map((variante) => variante.filter(cabe))
    .find((variante) => variante.some((p) => p.alvo && !p.sidebar));
  const passosTela: PassoTour[] = roteiro ?? [
        {
          titulo: nomeTela,
          texto: `Opa! Eu sou a ${NOME_MASCOTE}. Ainda estou aprendendo esta parte, então por enquanto não sei explicar cada botão dela. Mas posso te mostrar o básico do sistema!`,
        },
      ];

  return [...passosTela, ...PASSOS_GERAIS.filter(cabe)];
}

function mesmoRetangulo(a: Retangulo | null, b: Retangulo | null) {
  if (!a || !b) return a === b;
  return (
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

function limitar(valor: number, min: number, max: number) {
  return Math.max(min, Math.min(valor, max));
}

// Balão embaixo do alvo; sem espaço, em cima; sem espaço nenhum dos dois
// (alvo alto, ex. menu inteiro), ao lado. Sempre dentro da tela.
function posicaoDoCard(alvo: Retangulo | null, card: { w: number; h: number }, vw: number, vh: number) {
  if (!alvo) return { top: (vh - card.h) / 2, left: (vw - card.w) / 2 };

  let top: number;
  let left: number | null = null;
  const baixo = alvo.top + alvo.height + FOLGA + DISTANCIA;
  const cima = alvo.top - FOLGA - DISTANCIA - card.h;

  if (vh - baixo >= card.h + MARGEM_TELA) top = baixo;
  else if (cima >= MARGEM_TELA) top = cima;
  else {
    top = alvo.top + alvo.height / 2 - card.h / 2;
    const direita = alvo.left + alvo.width + FOLGA + DISTANCIA;
    left = vw - direita >= card.w + MARGEM_TELA ? direita : alvo.left - FOLGA - DISTANCIA - card.w;
  }
  if (left === null) left = alvo.left + alvo.width / 2 - card.w / 2;

  return {
    top: limitar(top, MARGEM_TELA, vh - card.h - MARGEM_TELA),
    left: limitar(left, MARGEM_TELA, vw - card.w - MARGEM_TELA),
  };
}

// 18/12/2026: 1ª vez numa tela = passo a passo (Voltar/Próximo); das
// próximas = MODO PERGUNTA (TourExplorar). "Ver passo a passo" volta pro guiado.
export function TourAjuda(props: TourAjudaProps) {
  const [modo, setModo] = useState<"guiado" | "explorar">(() => (jaViuTour(props.secao) ? "explorar" : "guiado"));
  const fecharGuiado = () => {
    marcarTourVisto(props.secao);
    props.onFechar();
  };
  if (modo === "explorar") {
    return createPortal(
      <TourExplorar
        secao={props.secao}
        onFechar={props.onFechar}
        onPassoAPasso={() => setModo("guiado")}
      />,
      document.body,
    );
  }
  return <TourGuiado {...props} onFechar={fecharGuiado} />;
}

function TourGuiado({ secao, nomeTela, onFechar }: TourAjudaProps) {
  const [passos] = useState(() => montarPassos(secao, nomeTela));
  const [indice, setIndice] = useState(0);
  const [alvo, setAlvo] = useState<Retangulo | null>(null);
  const [card, setCard] = useState({ w: 0, h: 0 });
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [letras, setLetras] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const tourRef = useRef<HTMLDivElement>(null);
  useSaidaAnimada(tourRef);

  const passo = passos[indice];
  const ultimo = indice === passos.length - 1;
  const digitando = letras < passo.texto.length;

  // Leva o alvo pra área visível (a tela rola dentro de .app-content).
  useEffect(() => {
    if (!passo.alvo) return;
    elementoDoAlvo(passo.alvo)?.scrollIntoView({
      block: "center",
      inline: "nearest",
      behavior: reduzirMovimento() ? "auto" : "smooth",
    });
  }, [passo]);

  // Acompanha posição do alvo e tamanho do balão a cada frame: cobre a
  // rolagem suave, redimensionar a janela e tabela que carrega depois.
  useEffect(() => {
    let id = 0;
    const medir = () => {
      const r = passo.alvo ? elementoDoAlvo(passo.alvo)?.getBoundingClientRect() : undefined;
      const novo = r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
      setAlvo((ant) => (mesmoRetangulo(ant, novo) ? ant : novo));
      const c = cardRef.current;
      if (c) setCard((ant) => (ant.w === c.offsetWidth && ant.h === c.offsetHeight ? ant : { w: c.offsetWidth, h: c.offsetHeight }));
      setViewport((ant) =>
        ant.w === window.innerWidth && ant.h === window.innerHeight ? ant : { w: window.innerWidth, h: window.innerHeight },
      );
      id = requestAnimationFrame(medir);
    };
    medir();
    return () => cancelAnimationFrame(id);
  }, [passo]);

  // Texto "digitado" enquanto o mascote mexe a boca.
  useEffect(() => {
    if (reduzirMovimento()) {
      setLetras(passo.texto.length);
      return;
    }
    setLetras(0);
    const id = window.setInterval(() => {
      setLetras((n) => {
        if (n >= passo.texto.length) {
          window.clearInterval(id);
          return n;
        }
        return n + 1;
      });
    }, MS_POR_LETRA);
    return () => window.clearInterval(id);
  }, [passo]);

  function avancar() {
    if (ultimo) onFechar();
    else setIndice((i) => i + 1);
  }

  function voltar() {
    setIndice((i) => Math.max(0, i - 1));
  }

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") onFechar();
      else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        if (ultimo) onFechar();
        else setIndice((i) => i + 1);
      } else if (e.key === "ArrowLeft") setIndice((i) => Math.max(0, i - 1));
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [ultimo, onFechar]);

  const pos = posicaoDoCard(alvo, card, viewport.w, viewport.h);
  const foco = alvo
    ? {
        top: alvo.top - FOLGA,
        left: alvo.left - FOLGA,
        width: alvo.width + FOLGA * 2,
        height: alvo.height + FOLGA * 2,
      }
    : { top: viewport.h / 2, left: viewport.w / 2, width: 0, height: 0 };

  return createPortal(
    <div className="tour" ref={tourRef} role="dialog" aria-modal="true" aria-label={`Ajuda: ${passo.titulo}`}>
      <div className="tour__bloqueio" />
      <div className={`tour__foco${alvo ? "" : " is-sem-alvo"}`} style={foco} />
      <div
        ref={cardRef}
        className="tour__card"
        style={{ top: pos.top, left: pos.left, visibility: card.w > 0 ? "visible" : "hidden" }}
      >
        <div className="tour__mascote">
          <Mascote
            falando={digitando}
            tamanho={viewport.w <= 600 ? 64 : 96}
          />
        </div>
        <div className="tour__balao" key={indice} onClick={() => setLetras(passo.texto.length)}>
          <div className="tour__balao-topo">
            <strong>{passo.titulo}</strong>
            <button type="button" className="tour__fechar" onClick={onFechar} aria-label="Fechar ajuda">
              <X size={16} />
            </button>
          </div>
          {/* O resto do texto fica invisível ocupando espaço, pra o balão
              não mudar de altura enquanto "digita". */}
          <p className="tour__texto">
            {passo.texto.slice(0, letras)}
            <span className="tour__texto-resto">{passo.texto.slice(letras)}</span>
          </p>
          <div className="tour__rodape">
            <span className="tour__contador">
              {indice + 1} de {passos.length}
            </span>
            <div className="tour__botoes">
              {indice > 0 && (
                <button type="button" className="btn btn-secondary" onClick={voltar}>
                  Voltar
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={avancar} autoFocus>
                {ultimo ? "Entendi!" : "Próximo"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
