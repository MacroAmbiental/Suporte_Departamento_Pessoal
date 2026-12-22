import type { PassoTour } from "./tipos";

export const roteiroFerramentas: PassoTour[][] = [
  [
    {
      titulo: "Caixa de ferramentas",
      texto: "Atalhos para tarefas do DP com arquivos. Tudo roda no seu computador, os arquivos não são enviados para lugar nenhum.",
    },
    {
      alvo: ".workspace .toolbox-grid .toolbox-card:nth-child(1)",
      titulo: "Conferência de folha e ponto",
      texto: "Compara o Extrato Mensal com o Cartão-Ponto: horas extras, faltas, insalubridade e a relação de pagamentos.",
    },
    {
      alvo: ".workspace .toolbox-grid .toolbox-card:nth-child(2)",
      titulo: "Juntar recibos",
      texto: "Junta o recibo de pagamento com o de adiantamento de cada funcionário e separa o Cartão-Ponto por equipe.",
    },
    {
      alvo: ".workspace .toolbox-grid .toolbox-card:nth-child(3)",
      titulo: "Contracheques e comprovantes",
      texto: "Junta o contracheque de cada funcionário com o comprovante da transferência dele.",
    },
    {
      alvo: ".workspace .toolbox-back",
      titulo: "Voltar",
      texto: "Volta para a lista de ferramentas.",
    },
  ],
];
