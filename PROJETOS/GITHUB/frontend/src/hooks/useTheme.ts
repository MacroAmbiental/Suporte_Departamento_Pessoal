import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import "@/common/movimento/movimento.css";

export type Tema = "claro" | "escuro";

const CHAVE_STORAGE = "sistemaMacroDP:tema";

function temaInicial(): Tema {
  try {
    const salvo = localStorage.getItem(CHAVE_STORAGE);
    if (salvo === "claro" || salvo === "escuro") return salvo;
  } catch {
    // localStorage indisponível (ex.: modo privado)
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

export function useTheme() {
  const [tema, setTema] = useState<Tema>(temaInicial);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", tema);
    try {
      localStorage.setItem(CHAVE_STORAGE, tema);
    } catch {
      // ignora
    }
  }, [tema]);

  // Troca de tema (21/12/2026, padrão visual novo): a Lia atravessa a tela
  // puxando um véu com o tema novo (View Transitions API + VeuMascote, que o
  // Layout mostra enquanto `puxandoVeu`). Navegador sem suporte ou "menos
  // movimento" ligado: troca direto, como antes.
  const [puxandoVeu, setPuxandoVeu] = useState(false);
  function alternarTema() {
    const proximo: Tema = tema === "claro" ? "escuro" : "claro";
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    const menosMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || menosMovimento || puxandoVeu) {
      setTema(proximo);
      return;
    }
    const transicao = doc.startViewTransition(() => {
      document.documentElement.setAttribute("data-theme", proximo);
      flushSync(() => {
        setTema(proximo);
        setPuxandoVeu(true);
      });
    });
    transicao.finished.finally(() => setPuxandoVeu(false));
  }

  return { tema, alternarTema, puxandoVeu };
}
