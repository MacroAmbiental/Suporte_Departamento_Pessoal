import "./movimento.css";

// Check que se desenha (18/12/2026 — padrão visual novo): círculo e depois o
// "✓" são traçados quando algo dá certo. Toda vez que o componente monta, o
// desenho roda de novo (para repetir, troque a `key` de quem usa).
export function CheckDesenhado({ tamanho = 20, className }: { tamanho?: number; className?: string }) {
  return (
    <svg
      className={`check-desenhado${className ? ` ${className}` : ""}`}
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle className="check-desenhado__circulo" cx="12" cy="12" r="10" pathLength={1} />
      <path className="check-desenhado__marca" d="M7 12.5l3.2 3.2L17 9" pathLength={1} />
    </svg>
  );
}
