import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroDocumentos: PassoTour[][] = [
  [
    {
      titulo: "Documentos dos funcionários",
      texto: "A pasta de cada funcionário, com os documentos e os avisos de vencimento.",
    },
    {
      alvo: ".workspace .records-page .page-header .form-actions .btn",
      titulo: "Documentos padrões",
      texto: "Define quais documentos todo funcionário precisa ter.",
    },
    {
      alvo: ".workspace .records-page > .filters-panel",
      titulo: "Filtros",
      texto: "Filtre por grupo, empresa, estrutura, funcionário ou CPF.",
    },
    {
      alvo: ".workspace .folders-panel",
      titulo: "Pastas",
      texto: "As empresas e, dentro delas, a pasta de cada funcionário. O número vermelho mostra documentos sem aviso de vencimento.",
    },
    {
      alvo: ".workspace .selected-employee-panel",
      titulo: "Funcionário escolhido",
      texto: "Os dados de quem você abriu e quantos avisos tem. Adicionar documento sobe um arquivo novo para a pasta.",
    },
    {
      alvo: ".workspace .employee-document-cards",
      titulo: "Documentos",
      texto: "Separados em ativos, de demissão e antigos. Clique no título para abrir ou fechar cada bloco.",
    },
    {
      alvo: ".workspace .employee-document-card:nth-child(1) .data-table tbody tr:first-child .table-actions",
      titulo: "Ações do documento",
      texto: "Abrir o arquivo, trocar o anexo, editar o aviso de vencimento, desativar ou excluir.",
    },
  ],
];
