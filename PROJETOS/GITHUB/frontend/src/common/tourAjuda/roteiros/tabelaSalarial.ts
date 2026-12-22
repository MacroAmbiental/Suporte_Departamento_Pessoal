import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroTabelaSalarial: PassoTour[][] = [
  [
    {
      titulo: "Salário por pessoa",
      texto: "Nesta aba você compara o salário de cada funcionário com o valor da tabela.",
    },
    {
      alvo: ".workspace .salary-person-filters",
      titulo: "Filtros",
      texto: "Busque por nome ou função e filtre por empresa, departamento, vínculo, situação e se segue a CCT. Exportar Excel baixa o que estiver na tela.",
    },
    {
      alvo: ".workspace .salary-person-summary",
      titulo: "Resumo",
      texto: "Quantos funcionários, a soma dos salários e quantos estão acima, abaixo ou igual à tabela.",
    },
    {
      alvo: ".workspace .salary-person-table",
      titulo: "Comparação",
      texto: "O salário de hoje, o valor da tabela e a diferença de cada pessoa.",
    },
  ],
  [
    {
      titulo: "Tabela salarial",
      texto: "Esta tela é protegida. Ela abre só com a chave de acesso do DP.",
    },
    {
      alvo: ".workspace .salary-table-locked",
      titulo: "Informar a chave",
      texto: "Clique em Informar chave de acesso e digite a chave para ver os salários.",
    },
  ],
  [
    {
      titulo: "Tabela salarial",
      texto: "O salário de cada função em cada nível. Cada nível é o anterior mais uma porcentagem, como manda a CCT.",
    },
    {
      alvo: ".workspace .salary-table-actions",
      titulo: "Importar e criar",
      texto: "Importar planilha traz a tabela de uma planilha. Nova função cria uma função na tabela.",
    },
    {
      alvo: ".workspace .salary-table-tabs",
      titulo: "Abas",
      texto: "Tabela por função mostra os valores. Salário por pessoa compara cada funcionário com a tabela.",
    },
    {
      alvo: ".workspace .salary-table-page > .salary-table-toolbar",
      titulo: "Busca",
      texto: "Encontre uma função ou categoria. Mostrar inativas traz também as funções desligadas.",
    },
    {
      alvo: ".workspace .salary-table-group:first-of-type",
      titulo: "Categorias",
      texto: "As funções vêm separadas por categoria. Valor marcado com um ponto foi digitado à mão.",
    },
    {
      alvo: ".workspace .salary-table-group:first-of-type tbody tr:first-child .salary-table-row-actions",
      titulo: "Editar função",
      texto: "O lápis abre a função para mudar o salário e a porcentagem.",
    },
  ],
];
