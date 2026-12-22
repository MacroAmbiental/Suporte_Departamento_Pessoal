import "./movimento.css";
import { useLayoutEffect, type RefObject } from "react";

// "Sumir ao fechar" (18/12/2026 — padrão visual novo). O React tira o
// elemento da tela na hora; para ele SAIR com animação sem mudar quem abre e
// fecha (onFechar continua igual em todo lugar), na desmontagem uma CÓPIA
// visual do elemento fica no lugar por ~220ms fazendo a animação de saída
// (classe .fantasma-saida em movimento.css) e depois é removida. A cópia não
// recebe clique nem foco. Use no elemento de topo de camadas temporárias
// (janela, ajuda, tela cheia) — de preferência `position: fixed`.
const DURACAO_MS = 240;

export function useSaidaAnimada(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    return () => {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      if (!el.isConnected) return;
      const fantasma = el.cloneNode(true) as HTMLElement;
      fantasma.classList.add("fantasma-saida");
      fantasma.setAttribute("aria-hidden", "true");
      fantasma.removeAttribute("id");
      fantasma.inert = true;
      // mantém a rolagem interna onde estava (senão a cópia "pula" pro topo)
      const rolaveis = el.querySelectorAll<HTMLElement>("*");
      const copias = fantasma.querySelectorAll<HTMLElement>("*");
      rolaveis.forEach((r, i) => {
        if (r.scrollTop) copias[i].dataset.rolagem = String(r.scrollTop);
      });
      document.body.appendChild(fantasma);
      fantasma.querySelectorAll<HTMLElement>("[data-rolagem]").forEach((c) => (c.scrollTop = Number(c.dataset.rolagem)));
      window.setTimeout(() => fantasma.remove(), DURACAO_MS);
    };
  }, [ref]);
}
