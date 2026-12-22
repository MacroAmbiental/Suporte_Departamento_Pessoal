import type { TelaTour } from "./roteiros";
import { PASSOS_GERAIS, ROTEIROS, type PassoTour } from "./roteiros";

// Dados do MODO PERGUNTA do mascote (ver TourExplorar.tsx).

// No DP o alvo é um seletor CSS (ex.: ".filters-panel"), pra não precisar
// marcar cada tela com data-tour; vale o 1º elemento VISÍVEL que bate.
export function elementoDoAlvo(alvo: string) {
  for (const el of document.querySelectorAll<HTMLElement>(alvo)) {
    if (el.closest(".tour, .fantasma-saida")) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

const CHAVE_VISTO = "sistemaMacroDP:lia:visto:";
export function jaViuTour(secao: TelaTour): boolean {
  try {
    return localStorage.getItem(CHAVE_VISTO + secao) === "1";
  } catch {
    return false;
  }
}
export function marcarTourVisto(secao: TelaTour) {
  try {
    localStorage.setItem(CHAVE_VISTO + secao, "1");
  } catch {
    // modo privado: só não lembra
  }
}

export interface Explicacao {
  alvo: string;
  titulo: string;
  texto: string;
}

// Todos os passos com alvo da tela (todas as variantes) + gerais; o mesmo
// alvo com mais de um passo vira uma explicação só, com os textos em sequência.
export function explicacoesDaTela(secao: TelaTour): Map<string, Explicacao> {
  const todos: PassoTour[] = [...(ROTEIROS[secao] ?? []).flat(), ...PASSOS_GERAIS];
  const m = new Map<string, Explicacao>();
  for (const p of todos) {
    if (!p.alvo) continue;
    const ja = m.get(p.alvo);
    if (!ja) m.set(p.alvo, { alvo: p.alvo, titulo: p.titulo, texto: p.texto });
    else if (!ja.texto.includes(p.texto)) m.set(p.alvo, { ...ja, titulo: ja.titulo, texto: `${ja.texto}\n\n${p.titulo}: ${p.texto}` });
  }
  return m;
}

