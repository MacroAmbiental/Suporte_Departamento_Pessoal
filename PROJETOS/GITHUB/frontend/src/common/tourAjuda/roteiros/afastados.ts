import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroAfastados: PassoTour[][] = [
  [
    {
      titulo: "Afastados",
      texto: "Aqui ficam os afastamentos do INSS, atestados de vários dias, licenças e suspensões. Esses dias já aparecem no Controle de ponto.",
    },
    {
      alvo: ".workspace .afastados-page > .page-header .btn-primary",
      titulo: "Novo afastamento",
      texto: "Registra um afastamento com o período e o motivo.",
    },
    {
      alvo: ".workspace .afastados-secullum",
      titulo: "Conferir com o Secullum",
      texto: "Abra para buscar os afastamentos do Secullum num período e trazer para cá o que faltar.",
    },
    {
      alvo: ".workspace .afastados-filters",
      titulo: "Filtros",
      texto: "Busque pelo nome e filtre pela situação e pela empresa.",
    },
    {
      alvo: ".workspace .afastados-card:first-child",
      titulo: "Cada funcionário",
      texto: "Os períodos de afastamento da pessoa, com datas, motivo e se já está no Secullum.",
    },
    {
      alvo: ".workspace .afastados-card:first-child .afastados-followup",
      titulo: "Acompanhamento",
      texto: "Conversas, ligações e documentos de quem está afastado.",
    },
    {
      alvo: ".workspace .afastados-card:first-child .afastados-entry-actions",
      titulo: "Ações do período",
      texto: "Encerrar antes da data, enviar ao Secullum ou excluir.",
    },
  ],
];
