import type { PassoTour } from "./tipos";

export const roteiroClassificacao: PassoTour[][] = [
  [
    {
      titulo: "Processo de Classificação",
      texto: "Aqui você acompanha cada pedido de mudança de função, etapa por etapa, até o cadastro ser atualizado. O prazo de cada pedido é de 7 dias.",
    },
    {
      alvo: ".workspace .classification-code-box",
      titulo: "Link para pedir",
      texto: "O supervisor faz o pedido por este link. O código muda a cada 15 minutos. Copiar link copia o endereço para mandar a ele.",
    },
    {
      alvo: ".workspace .classification-indicators",
      titulo: "Resumo",
      texto: "Quantos pedidos chegaram no mês, quanto tempo levamos para responder e quantos passaram dos 7 dias.",
    },
    {
      alvo: ".workspace .classification-search",
      titulo: "Busca",
      texto: "Encontre um pedido pelo nome do colaborador, de quem pediu ou pela função.",
    },
    {
      alvo: ".workspace .classification-columns",
      titulo: "Etapas",
      texto: "Cada coluna é uma etapa, da solicitação até o card ao colaborador. Clique num pedido para ver os detalhes e passar para a próxima etapa.",
    },
    {
      alvo: ".workspace .classification-columns .abandonment-card.is-case",
      titulo: "Cada pedido",
      texto: "Mostra a função de hoje e a pedida, quem pediu e em que dia do prazo está. Pedido atrasado fica destacado.",
    },
    {
      alvo: ".workspace .classification-columns .abandonment-column.is-closed",
      titulo: "Concluídos",
      texto: "Os pedidos fechados nos últimos 30 dias.",
    },
  ],
];
