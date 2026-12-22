import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroBeneficios: PassoTour[][] = [
  [
    {
      titulo: "Apuração",
      texto: "Nesta aba fica o cálculo do benefício de cada funcionário no período.",
    },
    {
      alvo: ".workspace .benefit-sheet",
      titulo: "Cálculo",
      texto: "Os valores de cada funcionário, seguindo a regra de cálculo do benefício.",
    },
  ],
  [
    {
      titulo: "Regra de cálculo",
      texto: "Nesta aba você define como o valor do benefício é calculado.",
    },
    {
      alvo: ".workspace .benefit-rule",
      titulo: "Regra",
      texto: "Os campos que definem o valor. A apuração usa o que estiver salvo aqui.",
    },
  ],
  [
    {
      titulo: "Créditos enviados",
      texto: "Nesta aba ficam os créditos já mandados para cada funcionário.",
    },
    {
      alvo: ".workspace .benefit-credits",
      titulo: "Créditos",
      texto: "O histórico dos créditos enviados, para conferir quem recebeu e quanto.",
    },
  ],
  [
    {
      titulo: "Benefícios",
      texto: "Aqui ficam os benefícios, quem recebe cada um, o cálculo dos valores e os créditos enviados.",
    },
    {
      alvo: ".workspace .benefits-header-controls",
      titulo: "Empresa, busca e novo",
      texto: "Escolha a empresa, busque um benefício pelo nome ou crie um novo.",
    },
    {
      alvo: ".workspace .benefits-navigation",
      titulo: "Lista de benefícios",
      texto: "Clique num benefício para abrir. Dá para recolher a lista e ganhar espaço.",
    },
    {
      alvo: ".workspace .benefits-detail-header",
      titulo: "Benefício aberto",
      texto: "O nome, a empresa e a última atualização. Ao lado, editar, visitar o site e excluir.",
    },
    {
      alvo: ".workspace .benefits-tabs",
      titulo: "Abas",
      texto: "Funcionários mostra quem recebe. Apuração calcula os valores. Regra de cálculo define a conta. Créditos enviados guarda o que já foi pago.",
    },
    {
      alvo: ".workspace .benefit-employees-chips",
      titulo: "Vinculados",
      texto: "Quantos recebem, quantos não recebem e quantos têm benefício que não combina.",
    },
    {
      alvo: ".workspace .benefit-employees-topbar .btn-primary",
      titulo: "Gerenciar funcionários",
      texto: "Coloca ou tira funcionários do benefício.",
    },
    {
      alvo: ".workspace .benefit-employees-table-wrap",
      titulo: "Funcionários do benefício",
      texto: "A lista de quem está vinculado. A busca acima filtra por nome, CPF, matrícula, função, setor ou equipe.",
    },
  ],
];
