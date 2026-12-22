import type { PassoTour } from "./tipos";

export const roteiroNotificacoes: PassoTour[][] = [
  [
    {
      titulo: "Notificações",
      texto: "Aqui ficam os alertas dos documentos dos funcionários que vencem, como contrato de trabalho e ficha de EPI, para cuidar deles a tempo.",
    },
    {
      alvo: ".workspace .notification-due-filter-grid",
      titulo: "Por prazo",
      texto: "Os que já venceram, os que vencem hoje ou amanhã e os que vencem em até 3 dias. Clique num cartão para filtrar.",
    },
    {
      alvo: ".workspace .notification-sections-tabs",
      titulo: "Avisar agora, Agendados e Histórico",
      texto: "Avisar agora: o alerta já entrou no prazo. Agendados: ainda vai entrar. Histórico: o que já foi avisado.",
    },
    {
      alvo: ".workspace .notification-filter-row",
      titulo: "Filtros da tabela",
      texto: "Filtre por prioridade, situação do alerta e se o documento já tem arquivo.",
    },
    {
      alvo: ".workspace .notification-alert-row:first-of-type .notification-actions-inline",
      titulo: "Ver e concluir",
      texto: "Ver abre o documento. Realizado / concluir dá baixa no alerta, que sai de Avisar agora e vai para o Histórico.",
    },
  ],
];
