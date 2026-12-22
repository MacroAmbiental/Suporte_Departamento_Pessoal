import "./movimento.css";

// Janela que some com animação (21/12/2026, padrão visual novo). O DP tem
// dezenas de janelas, cada tela com o seu jeito de abrir e fechar. Em vez de
// mexer em cada uma, um observador vê quando o fundo de uma janela sai da
// página e deixa no lugar, por ~220ms, uma CÓPIA visual fazendo a animação
// de saída (.fantasma-saida em movimento.css). A cópia não recebe clique nem
// foco e é removida em seguida. Quem pediu menos movimento não vê nada disso.
const FUNDOS = ".modal-backdrop, .modal-overlay, .hr-card-modal-backdrop, .models-modal-backdrop";
const DURACAO_MS = 240;

function deixarCopia(fundo: HTMLElement, zoom: number) {
  const fantasma = fundo.cloneNode(true) as HTMLElement;
  fantasma.classList.add("fantasma-saida");
  fantasma.setAttribute("aria-hidden", "true");
  fantasma.removeAttribute("id");
  fantasma.inert = true;
  // A janela podia estar dentro da casca do app (que tem zoom); a cópia vai
  // pro <body>, então leva o mesmo zoom pra ficar do mesmo tamanho.
  if (zoom !== 1) fantasma.style.zoom = String(zoom);
  document.body.appendChild(fantasma);
  window.setTimeout(() => fantasma.remove(), DURACAO_MS);
}

export function observarSaidaDeJanelas() {
  if (typeof MutationObserver === "undefined") return () => undefined;
  const menosMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const observador = new MutationObserver((registros) => {
    if (menosMovimento?.matches) return;
    for (const registro of registros) {
      const pai = registro.target as Element & { currentCSSZoom?: number };
      const zoom = pai.isConnected ? (pai.currentCSSZoom ?? 1) : 1;
      registro.removedNodes.forEach((no) => {
        if (!(no instanceof HTMLElement) || no.classList.contains("fantasma-saida")) return;
        const fundos = no.matches(FUNDOS) ? [no] : Array.from(no.querySelectorAll<HTMLElement>(FUNDOS));
        // Só a janela de cima: se uma página inteira saiu, não anima nada.
        if (fundos.length === 1) deixarCopia(fundos[0], zoom);
      });
    }
  });
  observador.observe(document.body, { childList: true, subtree: true });
  return () => observador.disconnect();
}
