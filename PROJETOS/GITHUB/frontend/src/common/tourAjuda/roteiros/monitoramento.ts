import type { PassoTour } from "./tipos";

export const roteiroMonitoramento: PassoTour[][] = [
  [
    {
      titulo: "Monitoramento",
      texto: "O registro do que foi feito no sistema: quem criou, editou, excluiu ou desativou alguma coisa, e quando.",
    },
    {
      alvo: ".workspace .page-header > .btn",
      titulo: "Atualizar",
      texto: "Traz as últimas 150 movimentações.",
    },
    {
      alvo: ".workspace .filters-panel",
      titulo: "Filtros",
      texto: "Filtre por quem fez, pelo tipo de movimentação, pela tela ou por quem foi afetado. A busca procura no nome do funcionário, na tela e na descrição.",
    },
    {
      alvo: ".workspace .table-panel .data-table",
      titulo: "Movimentações",
      texto: "Uma linha por ação, com data, quem fez, o que fez, em qual tela e quais campos mudaram. Aqui é só consulta.",
    },
    {
      alvo: ".workspace .pagination-bar",
      titulo: "Páginas",
      texto: "Quantas movimentações batem com o filtro e a troca de página.",
    },
  ],
];
