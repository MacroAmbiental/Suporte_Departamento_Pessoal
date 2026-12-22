import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroEmpresas: PassoTour[][] = [
  [
    {
      titulo: "Grupos empresariais",
      texto: "Nesta aba ficam os grupos, que juntam várias empresas.",
    },
    {
      alvo: ".workspace .groups-table",
      titulo: "Grupos cadastrados",
      texto: "Cada grupo com as empresas que fazem parte e quantos funcionários tem.",
    },
    {
      alvo: ".workspace .groups-table tbody tr:first-child .group-table-actions",
      titulo: "Ações do grupo",
      texto: "Editar, ver o histórico da estrutura, ativar ou desativar e excluir o grupo.",
    },
  ],
  [
    {
      titulo: "Empresas",
      texto: "Aqui ficam as empresas e os grupos, e a estrutura de cada empresa: departamentos, setores, equipes, benefícios e módulos.",
    },
    {
      alvo: ".workspace .companies-header-actions",
      titulo: "Cadastrar",
      texto: "Cadastrar Empresa abre o cadastro em etapas, com a estrutura. Criar grupo junta empresas num grupo.",
    },
    {
      alvo: ".workspace .companies-drafts-card",
      titulo: "Rascunhos",
      texto: "Cadastro que você começou e não terminou fica aqui. Continuar retoma de onde parou.",
    },
    {
      alvo: ".workspace .company-switcher",
      titulo: "Abas",
      texto: "Empresas e Grupos ficam sempre aqui. Ao escolher uma empresa aparecem as abas da estrutura dela.",
    },
    {
      alvo: ".workspace .companies-table",
      titulo: "Empresas cadastradas",
      texto: "Cada empresa com CNPJ, grupo, cidade e situação.",
    },
    {
      alvo: ".workspace .companies-table tbody tr:first-child .table-actions",
      titulo: "Ações da empresa",
      texto: "Ver os funcionários dessa empresa ou editar o cadastro.",
    },
  ],
];
