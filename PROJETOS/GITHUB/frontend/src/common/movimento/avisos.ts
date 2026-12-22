// Pilha de avisos (18/12/2026 — padrão visual novo). Qualquer tela chama
// `avisar({...})` sem precisar de contexto/Provider; a <PilhaAvisos/> montada
// no layout escuta e desenha. Use para o que NÃO fica na tela: "salvo",
// "registrado", "aprovado". Erro que a pessoa precisa corrigir continua no
// próprio formulário, perto do campo.

export type TipoAviso = "sucesso" | "erro" | "alerta" | "info";

export interface Aviso {
  id: number;
  tipo: TipoAviso;
  titulo: string;
  texto?: string;
  duracaoMs: number;
  criadoEm: number;
}

type Ouvinte = (lista: Aviso[]) => void;

const MAXIMO = 6;
let lista: Aviso[] = [];
let proximoId = 1;
const ouvintes = new Set<Ouvinte>();

function emitir() {
  for (const o of ouvintes) o(lista);
}

export function avisar(a: { tipo?: TipoAviso; titulo: string; texto?: string; duracaoMs?: number }): number {
  const tipo = a.tipo ?? "sucesso";
  const novo: Aviso = {
    id: proximoId++,
    tipo,
    titulo: a.titulo,
    texto: a.texto,
    // erro fica mais tempo na tela
    duracaoMs: a.duracaoMs ?? (tipo === "erro" ? 8000 : 4500),
    criadoEm: Date.now(),
  };
  lista = [novo, ...lista].slice(0, MAXIMO);
  emitir();
  return novo.id;
}

export function dispensarAviso(id: number) {
  const antes = lista.length;
  lista = lista.filter((a) => a.id !== id);
  if (lista.length !== antes) emitir();
}

export function ouvirAvisos(o: Ouvinte): () => void {
  ouvintes.add(o);
  o(lista);
  return () => {
    ouvintes.delete(o);
  };
}
