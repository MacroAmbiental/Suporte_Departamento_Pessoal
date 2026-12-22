import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroAso: PassoTour[][] = [
  [
    {
      titulo: "Processo de ASO",
      texto: "Acompanha a renovação do exame periódico de cada funcionário, do aviso de vencimento até o envio à SERTRAS.",
    },
    {
      alvo: ".workspace .aso-header-actions .btn-primary",
      titulo: "Adicionar funcionário",
      texto: "Coloca no quadro alguém que não entrou sozinho pelo vencimento.",
    },
    {
      alvo: ".workspace .aso-search",
      titulo: "Busca",
      texto: "Encontre pelo nome do funcionário ou da empresa.",
    },
    {
      alvo: ".workspace .aso-page .abandonment-columns",
      titulo: "Etapas",
      texto: "Cada coluna é uma etapa, do aviso até o envio à SERTRAS. Clique num card para ver os detalhes e passar para a próxima etapa.",
    },
    {
      alvo: ".workspace .abandonment-card.is-case",
      titulo: "Cada funcionário",
      texto: "Mostra empresa, equipe, quando o ASO vence e em que etapa está. Atrasado fica destacado. Ver ASO atual abre o exame que vale hoje.",
    },
  ],
];
