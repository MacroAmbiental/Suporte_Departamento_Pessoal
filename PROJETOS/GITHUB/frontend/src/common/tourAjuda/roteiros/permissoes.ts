import type { PassoTour } from "./tipos";

// Variantes: vale a 1ª com algum alvo visível. As de aba vêm antes e só
// usam elementos que existem naquela aba.
export const roteiroPermissoes: PassoTour[][] = [
  [
    {
      titulo: "Pessoas",
      texto: "Nesta aba você vê o acesso de cada pessoa, somando todos os perfis que valem para ela.",
    },
    {
      alvo: ".workspace .people-search",
      titulo: "Escolha a pessoa",
      texto: "Busque pelo nome, login ou função. O aviso amarelo marca quem está com acesso diferente do perfil.",
    },
    {
      alvo: ".workspace .user-access-status",
      titulo: "Situação do acesso",
      texto: "Mostra se o acesso da pessoa bate com os perfis. Se não bater, Corrigir agora acerta.",
    },
  ],
  [
    {
      titulo: "Por tela",
      texto: "Nesta aba você escolhe uma tela e vê quem entra nela.",
    },
    {
      alvo: ".workspace .screen-list-group",
      titulo: "Telas",
      texto: "As telas do sistema, em grupos, com quantas pessoas entram em cada uma.",
    },
    {
      alvo: ".workspace .screen-tab-filters",
      titulo: "Quem entra",
      texto: "As pessoas separadas por nível de acesso. Clique numa pessoa para abrir o acesso dela.",
    },
  ],
  [
    {
      titulo: "Permissões do sistema",
      texto: "Aqui você define os perfis de acesso: o que cada perfil pode fazer e quem recebe. Cada pessoa fica com a soma dos perfis que valem para ela.",
    },
    {
      alvo: ".workspace .permissions-page .page-header .form-actions .btn",
      titulo: "Administrador",
      texto: "Cadastra um administrador da TI, com a chave de acesso.",
    },
    {
      alvo: ".workspace .permission-tabs",
      titulo: "Três jeitos de ver",
      texto: "Perfis mostra cada perfil e o que ele libera. Pessoas mostra o acesso de cada pessoa. Por tela mostra quem entra em cada tela.",
    },
    {
      alvo: ".workspace .saved-access-list",
      titulo: "Perfis",
      texto: "Clique num perfil para abrir. Novo cria um perfil do zero.",
    },
    {
      alvo: ".workspace .profile-editor-fields",
      titulo: "Nome do perfil",
      texto: "O nome e uma descrição curta para saber para que serve.",
    },
    {
      alvo: ".workspace .permission-matrix-panel .profile-section:nth-of-type(1)",
      titulo: "Quem recebe",
      texto: "Escolha por empresa, setor, equipe, função ou pessoa. Embaixo aparece quantas pessoas se encaixam.",
    },
    {
      alvo: ".workspace .permission-matrix-panel .profile-section:nth-of-type(2)",
      titulo: "O que pode fazer",
      texto: "Para cada tela, escolha o nível de acesso. Dá para mudar o grupo de telas todo de uma vez.",
    },
    {
      alvo: ".workspace .permission-matrix-panel .panel-header .action-row",
      titulo: "Salvar",
      texto: "Nada muda até você salvar. Descartar desfaz o que você mexeu.",
    },
  ],
];
