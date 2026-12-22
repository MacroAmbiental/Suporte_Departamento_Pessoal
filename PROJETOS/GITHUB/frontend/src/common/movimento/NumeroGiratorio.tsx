import "./movimento.css";

// Número que gira (18/12/2026 — padrão visual novo): cada dígito é uma fita
// 0–9 que rola até o valor novo quando ele muda. Recebe o texto JÁ formatado
// ("R$ 1.235,50", "12"), então serve pra moeda, contagem e porcentagem.
// Os dígitos são alinhados pela DIREITA (unidade com unidade), assim
// 99 → 100 rola certo. Leitor de tela lê só o texto final (aria-label).
// Sem animação para quem pediu menos movimento (CSS em movimento.css).

const DIGITOS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function NumeroGiratorio({ valor, className }: { valor: string | number; className?: string }) {
  const texto = String(valor);
  const chars = [...texto];
  return (
    <span className={`numero-giratorio${className ? ` ${className}` : ""}`} aria-label={texto} role="text">
      {chars.map((ch, i) => {
        // chave pela posição contada da direita: a casa das unidades é sempre
        // o mesmo elemento, e o CSS transiciona o translate dele.
        const chave = chars.length - i;
        const d = DIGITOS.indexOf(ch);
        if (d < 0) {
          return (
            <span key={`s${chave}`} className="numero-giratorio__simbolo" aria-hidden="true">
              {/* espaço comum some dentro de flex: vira espaço fixo */}
              {ch === " " ? "\u00A0" : ch}
            </span>
          );
        }
        return (
          <span key={`d${chave}`} className="numero-giratorio__casa" aria-hidden="true">
            <span className="numero-giratorio__fita" style={{ transform: `translateY(-${d * 10}%)` }}>
              {DIGITOS.map((x) => (
                <span key={x}>{x}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
