import type { PassoTour } from "./tipos";

export const roteiroFerias: PassoTour[][] = [
  [
    {
      titulo: "Férias",
      texto: "Aqui você registra as férias, acompanha os vencimentos e manda para o Controle de ponto.",
    },
    {
      alvo: '[data-testid="vacation-search"]',
      titulo: "Procurar",
      texto: "Digite o nome do funcionário. Ao lado dá para ver só um tipo de contrato.",
    },
    {
      alvo: '[data-tour="ferias-importar"]',
      titulo: "Relatório da contabilidade",
      texto: "Traz as férias que a contabilidade já calculou, direto do relatório dela.",
    },
    {
      alvo: '[data-testid="vacation-report-btn"]',
      titulo: "Relatório de férias",
      texto: "Monta a programação de férias de um período para imprimir.",
    },
    {
      alvo: '[data-tour="ferias-cartoes"]',
      titulo: "Situação das férias",
      texto: "Quantos estão perto do limite, já começaram, venceram, estão afastados ou em dia. Clique num cartão para ver só essas pessoas.",
    },
    {
      alvo: '[data-tour="ferias-lista"]',
      titulo: "Lista",
      texto: "Clique num funcionário para ver os períodos, registrar férias ou editar o que já foi lançado.",
    },
  ],
];
