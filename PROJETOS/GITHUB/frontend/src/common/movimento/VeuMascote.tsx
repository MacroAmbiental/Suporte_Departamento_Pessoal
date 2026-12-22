import { Mascote } from "../tourAjuda/Mascote";
import "./movimento.css";

// Véu do mascote (mesmo efeito do Tigrão no Suprimentos e do Caramelo no RH; aqui é a
// Lia, a coruja do DP): ao trocar claro/escuro, o mascote atravessa a tela da esquerda
// pra direita puxando uma cortina; atrás dele já está o tema novo. Só existe
// durante a View Transition (ver useTheme): a faixa tem view-transition-name
// próprio e anda junto com o recorte do tema novo (keyframes em
// movimento.css, mesma duração e curva).
export function VeuMascote() {
  return (
    <div className="veu-mascote" aria-hidden="true">
      <span className="veu-mascote__barra" />
      <span className="veu-mascote__corda" />
      <span className="veu-mascote__mascote">
        <Mascote tamanho={120} humor="feliz" />
      </span>
    </div>
  );
}
