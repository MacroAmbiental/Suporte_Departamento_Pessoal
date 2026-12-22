// Janela de pergunta (21/12/2026, padrão visual novo). Troca o confirm() e o
// alert() longos do navegador por uma janela no visual do DP, sem precisar
// de contexto: qualquer tela chama `await perguntar({...})` (true = confirmou)
// ou `await informar({...})` (só "Entendi"). A <JanelaPergunta/> montada no
// Layout desenha. Uma pergunta por vez; se vier outra, entra na fila.

export interface Pergunta {
  titulo: string;
  texto?: string;
  // Uma linha por item (ex.: "Fulano: motivo"); vira lista com rolagem.
  lista?: string[];
  rodape?: string;
  confirmar?: string;
  cancelar?: string;
  perigo?: boolean;
  // Só um botão (informar).
  soAviso?: boolean;
}

interface Pendente extends Pergunta {
  id: number;
  responder: (ok: boolean) => void;
}

type Ouvinte = (atual: Pendente | null) => void;

let fila: Pendente[] = [];
let proximoId = 1;
const ouvintes = new Set<Ouvinte>();

function emitir() {
  for (const o of ouvintes) o(fila[0] ?? null);
}

export function perguntar(p: Pergunta): Promise<boolean> {
  return new Promise((resolve) => {
    fila = [...fila, { ...p, id: proximoId++, responder: resolve }];
    emitir();
  });
}

export async function informar(p: Omit<Pergunta, "soAviso" | "cancelar" | "perigo">): Promise<void> {
  await perguntar({ ...p, soAviso: true });
}

export function responderPergunta(id: number, ok: boolean) {
  const atual = fila.find((p) => p.id === id);
  if (!atual) return;
  fila = fila.filter((p) => p.id !== id);
  atual.responder(ok);
  emitir();
}

export function ouvirPerguntas(o: Ouvinte): () => void {
  ouvintes.add(o);
  o(fila[0] ?? null);
  return () => {
    ouvintes.delete(o);
  };
}

// Lista longa: mostra até `max` itens e diz quantos ficaram de fora.
export function resumirLista(itens: string[], max = 10): string[] {
  return itens.length > max ? [...itens.slice(0, max), `e mais ${itens.length - max}`] : itens;
}
