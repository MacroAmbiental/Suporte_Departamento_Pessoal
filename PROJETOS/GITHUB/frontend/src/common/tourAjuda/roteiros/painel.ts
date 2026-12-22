import type { PassoTour } from "./tipos";

export const roteiroPainel: PassoTour[][] = [
  [
    {
      titulo: "Painel do DP",
      texto: "Oi, eu sou a Lia! Aqui você vê, num lugar só, os números principais do Departamento Pessoal.",
    },
    {
      alvo: ".workspace .painel-dp__card.is-vermelho",
      titulo: "Alertas abertos",
      texto: "Documentos vencidos ou perto de vencer. Quando tem algum, o card fica vermelho. Clique para ver na tela de Notificações.",
    },
    {
      alvo: ".workspace .painel-dp__cards",
      titulo: "Os números",
      texto: "Faltas do mês, funcionários, documentos, benefícios e empresas. Embaixo de cada número diz o que ele conta. Clique num card para ir direto à tela dele.",
    },
  ],
];
