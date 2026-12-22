import type { PassoTour } from "./tipos";

// Passos comuns a todas as telas, mostrados no fim do roteiro.
export const PASSOS_GERAIS: PassoTour[] = [
  {
    alvo: ".sidebar-nav",
    sidebar: true,
    titulo: "Menu",
    texto:
      "As telas ficam separadas por assunto: Pessoas, Ponto, Processos, Remuneração, Documentos, Gestão e Administração. Passe o mouse no nome do grupo para abrir. Só aparece o que você tem acesso.",
  },
  {
    alvo: ".sidebar-close",
    sidebar: true,
    titulo: "Esconder o menu",
    texto: "Este botão esconde o menu e a tela fica mais larga. Para trazer de volta, use o botão no alto da tela. Ctrl + Alt também esconde e mostra.",
  },
  {
    alvo: ".theme-row",
    sidebar: true,
    titulo: "Claro ou escuro",
    texto: "Troca o visual entre modo claro e escuro. Fica salvo neste navegador.",
  },
  {
    alvo: ".sidebar-footer .logout-button.is-quiet",
    sidebar: true,
    titulo: "Sua conta",
    texto: "Aqui você troca sua senha. Se entrou pelo portal, Meus sistemas leva para os outros sistemas da Macro sem precisar entrar de novo.",
  },
  {
    alvo: ".sidebar-ajuda",
    sidebar: true,
    titulo: "Me chame quando precisar",
    texto: `É só clicar em "Ajuda" que eu explico a tela em que você estiver. Na próxima vez, é só passar o mouse no que quiser saber. Até mais!`,
  },
];
