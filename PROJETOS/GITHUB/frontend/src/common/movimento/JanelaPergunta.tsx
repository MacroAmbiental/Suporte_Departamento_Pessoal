import { useEffect, useState } from "react";
import ModalPortal from "@/modules/shared/ModalPortal";
import { ouvirPerguntas, responderPergunta, type Pergunta } from "./perguntas";
import "./movimento.css";

// Desenha a pergunta da vez (ver perguntas.ts). Esc ou clique fora = Voltar.
export function JanelaPergunta() {
  const [atual, setAtual] = useState<(Pergunta & { id: number }) | null>(null);
  useEffect(() => ouvirPerguntas(setAtual), []);

  useEffect(() => {
    if (!atual) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") responderPergunta(atual.id, false);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [atual]);

  if (!atual) return null;
  const confirmar = atual.confirmar ?? (atual.soAviso ? "Entendi" : "Confirmar");

  return (
    <ModalPortal
      className="modal-backdrop janela-pergunta-fundo"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) responderPergunta(atual.id, false);
      }}
    >
      <div className="confirm-modal janela-pergunta" role="dialog" aria-modal="true" aria-labelledby="janela-pergunta-titulo">
        <h2 id="janela-pergunta-titulo">{atual.titulo}</h2>
        {atual.texto ? <p>{atual.texto}</p> : null}
        {atual.lista?.length ? (
          <ul className="janela-pergunta__lista">
            {atual.lista.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        ) : null}
        {atual.rodape ? <p className="janela-pergunta__rodape">{atual.rodape}</p> : null}
        <div className="form-actions">
          {atual.soAviso ? null : (
            <button className="btn btn-ghost" type="button" onClick={() => responderPergunta(atual.id, false)}>
              {atual.cancelar ?? "Voltar"}
            </button>
          )}
          <button
            className={`btn ${atual.perigo ? "btn-danger" : "btn-primary"}`}
            type="button"
            autoFocus
            onClick={() => responderPergunta(atual.id, true)}
          >
            {confirmar}
          </button>
        </div>
      </div>
    </ModalPortal>
  );
}
