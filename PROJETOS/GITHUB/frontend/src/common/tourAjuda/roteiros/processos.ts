import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroProcessos: PassoTour[][] = [
  [
    {
      titulo: "Processo de funcionário",
      texto: "Acompanha os desligamentos em andamento e os marcos do contrato de experiência, com o histórico do que já terminou.",
    },
    {
      alvo: ".workspace .employee-process-tabs",
      titulo: "Desligamentos ou experiência",
      texto: "Desligamentos mostra aviso prévio, desativação marcada e prazo da rescisão. Experiência mostra os marcos de 30 e 60 dias.",
    },
    {
      alvo: ".workspace .employee-process-summary",
      titulo: "Resumo",
      texto: "Cada card conta uma situação. Clique num card para ver só esses na lista e clique de novo para tirar.",
    },
    {
      alvo: ".workspace .employee-process-hint",
      titulo: "Entrada automática",
      texto: "Quem é admitido entra sozinho no acompanhamento de 60 dias.",
    },
    {
      alvo: ".workspace .employee-process-filters",
      titulo: "Filtros",
      texto: "Busque por funcionário, CPF ou empresa. Modelos utilizados abre os documentos modelo de cada tipo de desligamento.",
    },
    {
      alvo: ".workspace div.employee-process-list tbody tr:first-child .process-open-button",
      titulo: "Abrir o processo",
      texto: "Clique no nome para ver os detalhes, mudar o tipo, anotar e anexar documentos.",
    },
    {
      alvo: ".workspace div.employee-process-list footer .pagination-bar",
      titulo: "Páginas",
      texto: "A lista vem de 10 em 10.",
    },
    {
      alvo: ".workspace section.employee-process-list",
      titulo: "Histórico",
      texto: "Os processos que já terminaram. Passível de multa mostra só os que podem gerar multa.",
    },
  ],
];
