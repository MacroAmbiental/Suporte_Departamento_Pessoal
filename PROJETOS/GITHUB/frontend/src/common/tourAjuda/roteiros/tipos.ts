import type { AppScreen } from "@/types/domain";

// Tela do tour: a mesma chave de tela do DP. As abas de Funcionários
// (Demitidos, Processos, Tabela salarial, Jornada) contam como tela própria.
export type TelaTour = AppScreen;

// Um passo do tour. `alvo` é um seletor CSS do elemento a destacar (no DP as
// áreas já têm classe própria, ex.: ".workspace .filters-panel"); sem alvo, o
// balão aparece no centro. Passo cujo alvo não está na tela (ex.: botão
// escondido por falta de permissão) é pulado.
export interface PassoTour {
  alvo?: string;
  titulo: string;
  texto: string;
  // Elemento do menu lateral: no celular ele fica fechado, então esses
  // passos são pulados lá.
  sidebar?: boolean;
}

export { NOME_MASCOTE } from "../Mascote";
