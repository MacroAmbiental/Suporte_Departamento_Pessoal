import { AlertTriangle, ArrowUpRight, Building2, CalendarX2, Files, Gift, Users, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useDomainData } from "@/hooks/useDomainData";
import { useDashboardMetrics } from "@/modules/dashboard/hooks/useDashboardMetrics";
import { securePath } from "@/services/secureRoutes";
import { todayISO } from "@/utils/format";
import { alertsToNotify } from "@/modules/notifications/utils";
import { NumeroGiratorio } from "@/common/movimento/NumeroGiratorio";
import { buildHrTimekeepingSettingsByCompanyId } from "@/modules/hrControl/domain/hrControlModel";
import "./Dashboard.css";

// Painel refeito (22/12/2026): saudação curta, cards maiores com o que cada
// número conta, e contas corrigidas (alertas carregados, benefícios da
// coleção certa, faltas só do mês).
type Card = {
  label: string;
  value: number;
  ajuda: string;
  icon: LucideIcon;
  to: string;
  tom: "azul" | "verde" | "amarelo" | "vermelho" | "roxo";
  destaque?: boolean;
};

function saudacao(hora: number) {
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

function primeiroNome(nome: string) {
  const p = nome.trim().split(/\s+/)[0] || nome;
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
}

export default function Dashboard() {
  const data = useDomainData();
  const { user } = useAuth();
  const today = todayISO();
  const activeAlerts = alertsToNotify(data.documentAlerts, data.employeeDocuments, data.employees, today);
  const { metrics, loading } = useDashboardMetrics(activeAlerts);
  // Mesmo critério do Controle RH: só segunda a sexta e fora dos feriados do ponto.
  const feriados = new Set([...buildHrTimekeepingSettingsByCompanyId(data.timekeepingColumns).values()].flatMap((s) => s.holidays));
  const faltasDoMes = Object.entries(metrics.absencesByDate).reduce((total, [date, n]) => {
    const dia = new Date(`${date}T12:00:00`).getDay();
    return dia >= 1 && dia <= 5 && !feriados.has(date) ? total + n : total;
  }, 0);
  const agora = new Date();
  const mes = agora.toLocaleDateString("pt-BR", { month: "long" });
  const dataExtenso = agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  const cards: Card[] = [
    {
      label: "Alertas abertos", value: activeAlerts.length, icon: AlertTriangle, to: securePath("notifications"), tom: "vermelho",
      ajuda: activeAlerts.length ? "Documentos vencidos ou perto de vencer" : "Nenhum documento para avisar", destaque: activeAlerts.length > 0,
    },
    { label: `Faltas em ${mes}`, value: faltasDoMes, icon: CalendarX2, to: securePath("hrControl"), tom: "amarelo", ajuda: "Dias úteis com FALTA no ponto" },
    { label: "Funcionários", value: metrics.employees, icon: Users, to: securePath("employees"), tom: "verde", ajuda: "Ativos, afastados e em aviso" },
    { label: "Documentos", value: metrics.employeeDocuments, icon: Files, to: securePath("records"), tom: "azul", ajuda: "Nas pastas dos funcionários" },
    { label: "Benefícios", value: metrics.benefits, icon: Gift, to: securePath("benefits"), tom: "roxo", ajuda: "Cadastrados no sistema" },
    { label: "Empresas", value: metrics.companies, icon: Building2, to: securePath("companies"), tom: "azul", ajuda: "Cadastradas no sistema" },
  ];

  return (
    <section className="page painel-dp">
      <header className="painel-dp__topo">
        <span className="painel-dp__data">{dataExtenso}</span>
        <h1>{saudacao(agora.getHours())}, {primeiroNome(user?.name || user?.username || "Usuário")}</h1>
        <p>Os números do DP num lugar só. Clique num card para abrir a tela.</p>
      </header>

      <div className="painel-dp__cards">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} to={card.to} className={`painel-dp__card is-${card.tom}${card.destaque ? " is-destaque" : ""}`}>
              <span className="painel-dp__icone"><Icon size={22} aria-hidden="true" /></span>
              <ArrowUpRight className="painel-dp__seta" size={18} aria-hidden="true" />
              <span className="painel-dp__rotulo">{card.label}</span>
              <strong className="painel-dp__valor">{loading ? "…" : <NumeroGiratorio valor={card.value.toLocaleString("pt-BR")} />}</strong>
              <span className="painel-dp__ajuda">{card.ajuda}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
