import { Link } from "react-router-dom";
import { MapPinOff } from "lucide-react";
import "./NotFound.css";

// Cartão próprio (22/12/2026): antes usava o .login-card e o título ficava
// escuro em cima do azul, quase sem leitura.
export default function NotFound() {
  return (
    <main className="nao-encontrada">
      <section className="nao-encontrada-cartao">
        <span className="nao-encontrada-icone" aria-hidden="true">
          <MapPinOff size={28} />
        </span>
        <h1>Página não encontrada</h1>
        <p>Esse endereço não existe no sistema. Pode ter sido digitado errado ou a tela mudou de lugar.</p>
        <Link className="btn btn-primary" to="/app">
          Voltar ao painel
        </Link>
      </section>
    </main>
  );
}
