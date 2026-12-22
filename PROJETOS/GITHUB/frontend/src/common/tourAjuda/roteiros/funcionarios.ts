import type { PassoTour } from "./tipos";

export const roteiroFuncionarios: PassoTour[][] = [
  [
    {
      titulo: "Funcionários",
      texto: "Aqui fica o cadastro de cada funcionário: dados pessoais, estrutura, função, jornada, salário e situação.",
    },
    {
      alvo: ".workspace .page-header-actions .new-hires",
      titulo: "Novos contratados",
      texto: "Quem o RH contratou e ainda falta cadastrar aqui. Quando tem alguém esperando, o botão fica verde com o número. Dá para começar o cadastro já com os dados que vieram do RH.",
    },
    {
      alvo: ".workspace .page-header-actions",
      titulo: "Cadastrar e exportar",
      texto: "Novo funcionário abre o cadastro em etapas. Exportar Excel baixa a lista com os filtros que estiverem ligados. Importar contas traz as contas bancárias de uma planilha.",
    },
    {
      alvo: ".workspace .filtros-func__busca",
      titulo: "Busca",
      texto: "Digite nome, matrícula, CPF, função, equipe ou username. A lista vai filtrando enquanto você digita.",
    },
    {
      alvo: ".workspace .filters-panel",
      titulo: "Filtros",
      texto: "A linha Estrutura filtra por empresa até função. A linha Pessoa filtra por funcionário, CPF, situação e tipo de contrato. Dá para escolher várias opções em cada filtro. Limpar filtros mostra quantos estão ligados e desliga todos.",
    },
    {
      alvo: ".workspace .data-table tbody tr:first-child .table-actions",
      titulo: "Ações de cada funcionário",
      texto: "Editar o cadastro, registrar mudança de cargo, agendar a desativação ou excluir.",
    },
    {
      alvo: ".workspace .pagination-bar",
      titulo: "Páginas",
      texto: "A lista vem em páginas. Aqui você vê quantos funcionários batem com o filtro e troca de página.",
    },
    {
      alvo: ".workspace .dashboard-grid > :first-child",
      titulo: "Rascunhos",
      texto: "Cadastro que começou e não terminou fica aqui, com a etapa em que parou. Clique para continuar ou apague se não for mais usar.",
    },
    {
      alvo: ".workspace .dashboard-grid > :nth-child(2)",
      titulo: "Trajetória na empresa",
      texto: "O histórico de mudanças de cargo, salário e carga horária, com a data de cada uma.",
    },
  ],
];
