import type { PassoTour } from "./tipos";

export const roteiroPonto: PassoTour[][] = [
  [
    {
      titulo: "Controle de ponto",
      texto: "Aqui ficam as batidas de cada funcionário, dia a dia. Os horários vêm do Secullum ou são lançados à mão.",
    },
    {
      alvo: ".workspace .page-header .form-actions",
      titulo: "Botões do ponto",
      texto: "Secullum traz as batidas de lá. Painel de cálculo define a hora útil, as regras de hora extra e as cores de cada status. Exportar relatório baixa o ponto do período. Adicionar coluna cria uma coluna nova na tabela.",
    },
    {
      alvo: ".workspace .filters-panel",
      titulo: "Busca, dia e filtros",
      texto: "Em cima, busque um funcionário pelo nome e escolha o dia. Embaixo, filtre por empresa, estrutura, equipe, funcionário, CPF ou situação. Limpar filtros volta tudo e traz o dia de hoje.",
    },
    {
      alvo: ".workspace .tk-view-tabs",
      titulo: "Dia ou período",
      texto: "Dia mostra a tabela de um dia só. Por período junta vários dias, com total por funcionário.",
    },
    {
      alvo: ".workspace .secullum-legend",
      titulo: "De onde veio o horário",
      texto: "Quantas batidas do dia vieram pelo celular, pelo computador, à mão ou de forma automática.",
    },
    {
      alvo: ".workspace .timekeeping-table-scroll",
      titulo: "Tabela do dia",
      texto: "Uma linha por funcionário, com entradas, saídas, horas normais, faltas, extras e status. As mudanças ficam em rascunho até você salvar.",
    },
    {
      alvo: ".workspace .timekeeping-save-day-action",
      titulo: "Salvar o dia",
      texto: "Grava o que você mudou na tabela. Enquanto não salvar, nada vai para o sistema.",
    },
    {
      alvo: ".workspace .timekeeping-folders",
      titulo: "Pontos salvos",
      texto: "Os dias já salvos, em pastas por ano e mês. Clique num dia para abrir.",
    },
  ],
];
