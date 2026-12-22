import type { PassoTour } from "./tipos";

export const roteiroControleRh: PassoTour[][] = [
  [
    {
      titulo: "Controle RH",
      texto: "Os números do ponto em gráficos: faltas, atestados, horas extras e CIDs, por grupo ou empresa e no período que você escolher.",
    },
    {
      alvo: ".workspace .hr-screen-tabs",
      titulo: "Abas",
      texto: "Geral traz o resumo. H extra mostra as horas extras. Tipos de Faltas separa cada tipo. Monitoramento lista quem está faltando muito. CID's agrupa os atestados por doença.",
    },
    {
      alvo: ".workspace .hr-scope-controls",
      titulo: "Grupo ou empresa",
      texto: "Escolha se os números são do grupo todo ou de uma empresa só.",
    },
    {
      alvo: ".workspace .hr-control-filters",
      titulo: "Período e filtros",
      texto: "Escolha a data inicial e a final. O calendário tem atalhos como Este Mês e Mês passado. Dá para filtrar por funcionário, função, estrutura e equipe do dia.",
    },
    {
      alvo: ".workspace .hr-load-badge",
      titulo: "Dias carregados",
      texto: "Quantos dias de ponto salvos entraram na conta. Se estiver atualizando, espere terminar.",
    },
    {
      alvo: ".workspace .hr-capitulo__frase",
      titulo: "A história do período",
      texto: "A aba Geral é lida de cima para baixo. Cada parte abre com uma frase que já resume o que os números mostram.",
    },
    {
      alvo: ".workspace .hr-metricas-principais",
      titulo: "Os 4 números principais",
      texto: "Faltas, atestados, absenteísmo e a perda em reais, comparados com o mesmo trecho do mês anterior. Os outros números ficam em Mais números do período. Dê dois cliques num card para escolher o que ele soma.",
    },
    {
      alvo: ".workspace .hr-general-dashboard .hr-chart-panel",
      titulo: "Mês a mês e equipes",
      texto: "Depois vêm a evolução dos meses e as equipes onde as ausências se concentram. Os gráficos com Personalizar deixam escolher os tipos que entram.",
    },
    {
      alvo: ".workspace .hr-atencao",
      titulo: "Quem precisa de atenção",
      texto: "Quantas pessoas estão com faltas seguidas e quem são. Clique numa faixa para abrir o Monitoramento já filtrado.",
    },
    {
      alvo: ".workspace .hr-cid-pie-grid",
      titulo: "Atestados por CID",
      texto: "Clique numa fatia para ver quem teve atestado daquele grupo de doença.",
    },
  ],
];
