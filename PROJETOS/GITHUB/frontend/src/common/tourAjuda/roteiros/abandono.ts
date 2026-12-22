import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroAbandono: PassoTour[][] = [
  [
    {
      titulo: "Processo de abandono",
      texto: "Acompanha quem está faltando muitos dias seguidos, do primeiro contato até o encerramento do caso.",
    },
    {
      alvo: ".workspace .abandonment-column.is-flagged",
      titulo: "Sinalizado",
      texto: "Quem chegou no número de faltas seguidas e ainda não tem responsável. Assumir caso abre o caso no seu nome.",
    },
    {
      alvo: ".workspace .abandonment-columns",
      titulo: "Etapas",
      texto: "Contato direto, família ou encarregado, convocação formal, aguardando prazo e encerrado. Clique num caso para registrar contatos e mudar de etapa.",
    },
    {
      alvo: ".workspace .abandonment-card.is-case",
      titulo: "Cada caso",
      texto: "Caso sem registro há 2 dias ou mais fica destacado.",
    },
    {
      alvo: ".workspace .abandonment-column.is-closed",
      titulo: "Encerrados",
      texto: "Os casos fechados nos últimos 7 dias. Dá para ver os dos últimos 45.",
    },
  ],
];
