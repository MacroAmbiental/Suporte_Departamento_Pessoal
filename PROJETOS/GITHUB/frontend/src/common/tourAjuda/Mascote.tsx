import { useState } from "react";
import "./Mascote.css";

// Mascote do DP: a Lia, uma coruja de óculos, colete, camisa e gravata
// verde da Macro. Coruja porque o DP é quem sabe de tudo: prazo, cadastro,
// ponto. Cada setor do Sistema Macro tem o seu bicho (Suprimentos: Tigrão,
// RH: Caramelo, Qualidade: Capi, Contratos: Bia); o molde é o mesmo:
// 130x150, asa acenando, humores normal/feliz/bravo e um acessório
// clicável. Aqui o acessório é o cartão de ponto, que balança no clique.
// Desenho 100% em SVG.
export type HumorMascote = "normal" | "feliz" | "bravo";

export const NOME_MASCOTE = "Lia";

// Contorno claro e meio transparente atrás das partes escuras (tufos e
// asa): quase não aparece no fundo claro e separa do fundo escuro.
const CONTORNO = "rgba(255, 255, 255, 0.55)";
const CORES_NORMAL = {
  penas: "#8b5e3c",
  penasEscuro: "#6a4329",
  disco: "#f3e3c8",
  peito: "#ead2ad",
  bico: "#f2a516",
  bicoEscuro: "#c77f00",
  iris: "#f6b72a",
  escuro: "#2b2522",
  colete: "#1f3a5f",
  coleteEscuro: "#132841",
  gravata: "#14a38b",
};
const CORES_DOURADO = {
  ...CORES_NORMAL,
  penas: "#b8862f",
  penasEscuro: "#8a5f17",
  disco: "#fff1c9",
  peito: "#ffe29a",
  gravata: "#e0a100",
};

const TUFOS =
  "M40 42 Q31 34 22 31 Q29 28 35 29 Q30 24 27 18 Q37 21 46 33 Z M90 42 Q99 34 108 31 Q101 28 95 29 Q100 24 103 18 Q93 21 84 33 Z";
const ASA =
  "M96 130 C 98 116, 102 104, 108 96 L 112 92 L 114 98 L 119 96 L 119 102 L 124 102 L 122 108 L 126 110 L 121 115 C 116 124, 106 131, 96 133 Z";

interface MascoteProps {
  falando?: boolean;
  tamanho?: number;
  humor?: HumorMascote;
  onCliqueAcessorio?: () => void;
  dourado?: boolean;
  parado?: boolean;
}

export function Mascote({
  falando = false,
  tamanho = 96,
  humor = "normal",
  onCliqueAcessorio,
  dourado = false,
  parado = false,
}: MascoteProps) {
  const cor = dourado ? CORES_DOURADO : CORES_NORMAL;
  // Incrementa a cada clique pra reiniciar a animação do cartão.
  const [batidas, setBatidas] = useState(0);

  return (
    <svg
      className={`mascote${falando ? " is-falando" : ""}${parado ? " is-parado" : ""}`}
      width={tamanho}
      height={tamanho * (150 / 130)}
      viewBox="0 0 130 150"
      aria-hidden="true"
    >
      {/* Tufos de penas na cabeça */}
      <g className="mascote__tufos">
        <path d={TUFOS} fill={CONTORNO} stroke={CONTORNO} strokeWidth="3.5" strokeLinejoin="round" />
        <path d={TUFOS} fill={cor.penasEscuro} />
      </g>

      {/* Corpo e roupa: colete azul-marinho, camisa branca e gravata verde */}
      <path d="M26 150 Q24 106 65 102 Q106 106 104 150 Z" fill={cor.penas} />
      <path d="M34 150 Q33 118 50 108 L65 131 L80 108 Q97 118 96 150 Z" fill={cor.colete} />
      <path d="M50 108 Q65 103 80 108 L65 131 Z" fill="#ffffff" />
      <path d="M62.8 110.5 L67.2 110.5 L66.1 113.5 L68 127 L65 131 L62 127 L63.9 113.5 Z" fill={cor.gravata} />
      <path d="M50 108 L65 131 L80 108" stroke={cor.coleteEscuro} strokeWidth="1.6" fill="none" strokeLinejoin="round" />
      <circle cx="65" cy="138" r="1.6" fill={cor.coleteEscuro} />
      <circle cx="65" cy="145" r="1.6" fill={cor.coleteEscuro} />

      {/* Cabeça com o disco do rosto em forma de coração */}
      <ellipse cx="65" cy="70" rx="40" ry="37" fill={cor.penas} />
      <path d="M65 52 C 56 40, 30 44, 31 68 C 32 90, 52 98, 65 96 C 78 98, 98 90, 99 68 C 100 44, 74 40, 65 52 Z" fill={cor.disco} />
      <path d="M58 50 L65 58 L72 50" stroke={cor.penasEscuro} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />

      {/* Olhos grandes cor de âmbar */}
      <g className="mascote__olhos">
        <circle cx="49" cy="70" r="11.5" fill="#ffffff" />
        <circle cx="81" cy="70" r="11.5" fill="#ffffff" />
        <circle cx="50" cy="71" r="7.5" fill={cor.iris} />
        <circle cx="80" cy="71" r="7.5" fill={cor.iris} />
        <circle cx="50" cy="71" r="4.6" fill={cor.escuro} />
        <circle cx="80" cy="71" r="4.6" fill={cor.escuro} />
        <circle cx="52" cy="68.6" r="1.8" fill="#ffffff" />
        <circle cx="82" cy="68.6" r="1.8" fill="#ffffff" />
      </g>

      {/* Óculos redondos */}
      <circle cx="49" cy="70" r="13.5" fill="none" stroke={cor.escuro} strokeWidth="2.4" />
      <circle cx="81" cy="70" r="13.5" fill="none" stroke={cor.escuro} strokeWidth="2.4" />
      <path d="M62 68 Q65 65.5 68 68" stroke={cor.escuro} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M35.5 67 L31 64 M94.5 67 L99 64" stroke={cor.escuro} strokeWidth="2.2" strokeLinecap="round" />

      {/* Sobrancelhas */}
      {humor === "bravo" ? (
        <path d="M38 53 L58 60 M92 53 L72 60" stroke={cor.escuro} strokeWidth="3.6" strokeLinecap="round" />
      ) : (
        <path d="M40 54 Q49 50 58 54 M72 54 Q81 50 90 54" stroke={cor.penasEscuro} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      )}

      {/* Bico: aberto quando feliz; a parte de baixo mexe quando fala */}
      {humor === "feliz" ? (
        <>
          <path d="M59 84 L71 84 L65 92 Z" fill={cor.bico} stroke={cor.bicoEscuro} strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M60 91 Q65 101 70 91 Z" fill="#7a2c24" />
          <path d="M62 91.5 L68 91.5 L65 95 Z" fill={cor.bicoEscuro} />
        </>
      ) : (
        <>
          <path className="mascote__boca" d="M61.5 88 L68.5 88 L65 93 Z" fill={cor.bicoEscuro} />
          <path d="M59 83 L71 83 L65 91 Z" fill={cor.bico} stroke={cor.bicoEscuro} strokeWidth="0.8" strokeLinejoin="round" />
        </>
      )}

      {/* Bochechas */}
      <ellipse cx="40" cy="87" rx="5.5" ry="3.5" fill="#f59e8b" opacity="0.6" />
      <ellipse cx="90" cy="87" rx="5.5" ry="3.5" fill="#f59e8b" opacity="0.6" />

      {/* Asa acenando, com as pontas das penas */}
      <g className="mascote__pata">
        <path d={ASA} fill={CONTORNO} stroke={CONTORNO} strokeWidth="3" strokeLinejoin="round" />
        <path d={ASA} fill={cor.penasEscuro} />
        <path d="M104 118 L114 101 M107 122 L118 107 M110 125 L120 113" stroke={cor.peito} strokeWidth="1.5" strokeLinecap="round" opacity="0.75" />
      </g>

      {/* Cartão de ponto com relógio: o acessório clicável. */}
      <g
        key={batidas}
        className={`mascote__cartao${batidas > 0 ? " is-batido" : ""}`}
        onClick={
          onCliqueAcessorio
            ? () => {
                setBatidas((n) => n + 1);
                onCliqueAcessorio();
              }
            : undefined
        }
      >
        <rect x="30" y="116" width="25" height="32" rx="2" fill="#fffdf6" stroke="#b9a78a" strokeWidth="1" />
        <rect x="30" y="116" width="25" height="6" rx="2" fill="#14a38b" />
        <circle cx="42.5" cy="131" r="5.5" fill="none" stroke="#7d8a96" strokeWidth="1.4" />
        <path d="M42.5 128 L42.5 131 L45 132.5" stroke="#7d8a96" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        <path d="M34 140 L51 140 M34 144 L46 144" stroke="#c9cfd6" strokeWidth="1.5" strokeLinecap="round" />
      </g>
      {/* Asa que segura o cartão */}
      <path d="M24 128 C 26 120, 32 116, 37 118 C 35 126, 33 134, 30 140 C 26 138, 23 134, 24 128 Z" fill={cor.penasEscuro} />
    </svg>
  );
}
