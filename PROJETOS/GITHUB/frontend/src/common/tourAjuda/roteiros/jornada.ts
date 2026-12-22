import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroJornada: PassoTour[][] = [
  [
    {
      titulo: "Jornada",
      texto: "Confere as horas por semana de cada funcionário com o limite da lei e cuida das jornadas e da troca de jornada.",
    },
    {
      alvo: ".workspace .journey-page .page-header > .btn",
      titulo: "Nova jornada",
      texto: "Cria uma jornada com nome, horário e a data em que começa a valer.",
    },
    {
      alvo: ".workspace .journey-tabs",
      titulo: "Abas",
      texto: "Funcionários mostra a jornada de cada um. Jornadas lista as jornadas criadas. Secullum compara com os horários de lá.",
    },
    {
      alvo: ".workspace .journey-summary",
      titulo: "Resumo",
      texto: "Quantos estão acima do limite e quantos já têm troca marcada.",
    },
    {
      alvo: ".workspace .journey-toolbar",
      titulo: "Busca e ações",
      texto: "Busque e filtre por empresa e horário. Marque funcionários na lista e use Trocar jornada para mudar todos de uma vez.",
    },
    {
      alvo: ".workspace .journey-table",
      titulo: "Lista",
      texto: "Cada linha mostra o horário, as horas da semana e se está dentro do limite.",
    },
  ],
];
