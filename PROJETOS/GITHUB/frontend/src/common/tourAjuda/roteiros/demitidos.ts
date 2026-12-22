import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroDemitidos: PassoTour[][] = [
  [
    {
      titulo: "Demitidos",
      texto: "Aqui ficam os funcionários já desligados, para consulta.",
    },
    {
      alvo: ".workspace .page-header-actions",
      titulo: "Exportar",
      texto: "Exportar Excel baixa a lista com os filtros que estiverem ligados.",
    },
    {
      alvo: ".workspace .filtros-func__busca",
      titulo: "Busca",
      texto: "Digite nome, matrícula, CPF, função, equipe ou username.",
    },
    {
      alvo: ".workspace .filters-panel",
      titulo: "Filtros",
      texto: "Filtre pela estrutura, pela pessoa, pelo tipo de desligamento e pelo tipo de contrato.",
    },
    {
      alvo: ".workspace .data-table.employee-table",
      titulo: "Lista",
      texto: "Cada desligado com a estrutura, a função, a jornada e o salário. Aqui é só consulta.",
    },
    {
      alvo: ".workspace .pagination-bar",
      titulo: "Páginas",
      texto: "Quantos batem com o filtro e a troca de página.",
    },
  ],
];
