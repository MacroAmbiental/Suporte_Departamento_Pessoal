import {
  Activity,
  CalendarClock,
  ClipboardList,
  Timer,
  UserMinus,
  Stethoscope,
  TrendingUp,
  Bell,
  Building2,
  ChartColumn,
  ChevronsUpDown,
  Clock,
  Files,
  Gift,
  HelpCircle,
  LayoutDashboard,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  Plane,
  RotateCcw,
  ShieldCheck,
  Sun,
  Toolbox,
  Users,
  UserX,
  Wallet,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { canNavigateAway } from "../../navGuard";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { VeuMascote } from "@/common/movimento/VeuMascote";
import { TourAjuda } from "@/common/tourAjuda/TourAjuda";
import { PilhaAvisos } from "@/common/movimento/PilhaAvisos";
import { JanelaPergunta } from "@/common/movimento/JanelaPergunta";
import { observarSaidaDeJanelas } from "@/common/movimento/observarSaidaDeJanelas";
import { useAuth } from "@/hooks/useAuth";
import { useDomainData } from "@/hooks/useDomainData";
import { useTheme } from "@/hooks/useTheme";
import { useNewVersionCheck } from "@/hooks/useNewVersionCheck";
import { screenFromPathname } from "@/core/routing/currentScreen";
import { employeeTabOf, screenHref } from "@/services/secureRoutes";
import type { AppScreen } from "@/types/domain";
import { todayISO } from "@/utils/format";
import { compareText } from "@/utils/sort";
import logo from "@/assets/images/logo-empresas.png";
import { URL_PORTAL, veioDoPortal } from "@/services/firebaseSession";
import TrocarSenhaModal from "./TrocarSenhaModal";
import "./layout.css";
import { alertsToNotify } from "@/modules/notifications/utils";

const navItems: {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  screen: AppScreen;
  end?: boolean;
  subpage?: string;
}[] = [
    { to: "/app", label: "Painel", icon: LayoutDashboard, screen: "dashboard", end: true },
    { to: "/app/companies", label: "Empresas", icon: Building2, screen: "companies" },
    { to: "/app/records", label: "Documentos", icon: Files, screen: "records" },
    { to: "/app/notifications", label: "Notificações", icon: Bell, screen: "notifications", subpage: "notificacoes" },
    { to: "/app/processo-aso", label: "ASO", icon: Stethoscope, screen: "aso", subpage: "processo-aso" },
    { to: "/app/employees", label: "Funcionários", icon: Users, screen: "employees" },
    { to: "/app/timekeeping", label: "Controle de ponto", icon: Clock, screen: "timekeeping", subpage: "controle-ponto" },
    { to: "/app/ferias", label: "Férias", icon: Plane, screen: "vacation", subpage: "ferias" },
    { to: "/app/afastados", label: "Afastados", icon: CalendarClock, screen: "afastados", subpage: "afastados" },
    { to: "/app/employees?tab=processos", label: "Processo de funcionário", icon: ClipboardList, screen: "employeeProcesses", subpage: "processos" },
    { to: "/app/benefits", label: "Benefícios", icon: Gift, screen: "benefits", subpage: "beneficios" },
    { to: "/app/employees?tab=demitidos", label: "Demitidos", icon: UserMinus, screen: "dismissed", subpage: "demitidos" },
    { to: "/app/employees?tab=tabela-salarial", label: "Tabela salarial", icon: Wallet, screen: "salaryTable", subpage: "tabela-salarial" },
    { to: "/app/employees?tab=jornada", label: "Jornada", icon: Timer, screen: "workJourney", subpage: "jornada" },
    { to: "/app/processo-abandono", label: "Abandono", icon: UserX, screen: "abandonment", subpage: "processo-abandono" },
    { to: "/app/processo-classificacao", label: "Classificação", icon: TrendingUp, screen: "classification", subpage: "processo-classificacao" },
    { to: "/app/hr-control", label: "Controle RH", icon: ChartColumn, screen: "hrControl" },
    { to: "/app/caixa-ferramentas", label: "Caixa de ferramentas", icon: Toolbox, screen: "toolbox" },
    { to: "/app/monitoring", label: "Monitoramento", icon: Activity, screen: "monitoring" },
    { to: "/app/permissions", label: "Permissões", icon: ShieldCheck, screen: "permissions" },
  ];

// Menu em grupos (21/12/2026, padrão visual novo). Antes, Funcionários e
// Registros abriam um submenu ao passar o mouse; agora todo item fica
// visível, separado por assunto. Item sem permissão some; grupo sem item
// visível também some. O nome no menu é curto; o título de cada tela continua
// o mesmo.
const CHAVE_MENU_RECOLHIDO = "sistemaMacroDP:menuRecolhido";
function lerMenuRecolhido() {
  try {
    return window.localStorage.getItem(CHAVE_MENU_RECOLHIDO) === "1";
  } catch {
    return false;
  }
}

const menuGroups: { title: string | null; screens: AppScreen[] }[] = [
  { title: null, screens: ["dashboard"] },
  { title: "Pessoas", screens: ["employees", "dismissed", "afastados", "vacation"] },
  { title: "Ponto", screens: ["timekeeping", "workJourney"] },
  { title: "Processos", screens: ["employeeProcesses", "aso", "abandonment", "classification"] },
  { title: "Remuneração", screens: ["benefits", "salaryTable"] },
  { title: "Documentos", screens: ["records", "notifications"] },
  { title: "Gestão", screens: ["hrControl", "monitoring", "toolbox"] },
  { title: "Administração", screens: ["companies", "permissions"] },
];

const employeeTabValues = new Set(Object.values(employeeTabOf));

// Grupos abrem ao passar o mouse e fecham ao sair, como era o submenu de
// Funcionários. O grupo da tela aberta fica sempre aberto. No celular (sem
// mouse) o toque no título abre e fecha.

const sortableTableSelector = "table.data-table, table.talent-table, table.schedule-table";
const ignoredSortableHeaderLabels = new Set(["acoes"]);

function normalizeSortableLabel(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function readHeaderLabel(header: HTMLTableCellElement) {
  return (header.textContent || header.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
}

function isPinnedSelectOption(option: HTMLOptionElement) {
  return option.value === "" || option.disabled || option.hidden || option.dataset.keepFirst === "true";
}

function optionLabel(option: HTMLOptionElement) {
  return (option.textContent || option.label || option.value).trim();
}

function sortNativeSelectOptions(select: HTMLSelectElement) {
  const options = Array.from(select.options);
  if (options.length < 2 || select.querySelector("optgroup")) return;

  const currentValue = select.value;
  const selectedValues = new Set(Array.from(select.selectedOptions).map((option) => option.value));
  const pinnedOptions = options.filter(isPinnedSelectOption);
  const sortedOptions = options
    .map((option, index) => ({ option, index, label: optionLabel(option) }))
    .filter(({ option }) => !isPinnedSelectOption(option))
    .sort((left, right) => compareText(left.label, right.label) || left.index - right.index)
    .map(({ option }) => option);
  const orderedOptions = [...pinnedOptions, ...sortedOptions];

  if (orderedOptions.every((option, index) => option === options[index])) return;

  const fragment = document.createDocumentFragment();
  orderedOptions.forEach((option) => fragment.appendChild(option));
  select.appendChild(fragment);

  if (select.multiple) {
    Array.from(select.options).forEach((option) => {
      option.selected = selectedValues.has(option.value);
    });
    return;
  }

  select.value = currentValue;
}

function alphabetizeNativeSelects(root: ParentNode) {
  root.querySelectorAll<HTMLSelectElement>("select").forEach((select) => {
    if (select !== document.activeElement) sortNativeSelectOptions(select);
  });
}

function markSortableTableHeaders(root: ParentNode) {
  root.querySelectorAll<HTMLTableElement>(sortableTableSelector).forEach((table) => {
    if (table.classList.contains("timekeeping-table")) return;

    const headers = Array.from(table.tHead?.querySelectorAll<HTMLTableCellElement>("th") || []);
    headers.forEach((header) => {
      const label = readHeaderLabel(header);
      const normalizedLabel = normalizeSortableLabel(label);

      if (!label || ignoredSortableHeaderLabels.has(normalizedLabel)) {
        header.removeAttribute("data-global-sortable");
        header.removeAttribute("aria-sort");
        header.removeAttribute("role");
        return;
      }

      header.dataset.globalSortable = "true";
      if (!header.hasAttribute("aria-sort")) header.setAttribute("aria-sort", "none");
      if (!header.hasAttribute("role")) header.setAttribute("role", "button");
      if (!header.hasAttribute("tabindex")) header.tabIndex = 0;
      if (!header.hasAttribute("title")) header.title = `Ordenar ${label}`;
    });
  });
}

function cellSortValue(cell: HTMLTableCellElement) {
  const select = cell.querySelector<HTMLSelectElement>("select");
  if (select) return select.selectedOptions[0]?.textContent || select.value;

  const input = cell.querySelector<HTMLInputElement>("input");
  if (input) return input.type === "checkbox" ? (input.checked ? "Sim" : "Nao") : input.value;

  const textarea = cell.querySelector<HTMLTextAreaElement>("textarea");
  if (textarea) return textarea.value;

  return cell.innerText.replace(/\s+/g, " ").trim();
}

function sortTableByHeader(header: HTMLTableCellElement) {
  const table = header.closest<HTMLTableElement>(sortableTableSelector);
  const head = table?.tHead;
  if (!table || !head || table.classList.contains("timekeeping-table")) return;

  const headers = Array.from(head.querySelectorAll<HTMLTableCellElement>("th"));
  const columnIndex = headers.indexOf(header);
  if (columnIndex < 0) return;

  const nextDirection = header.getAttribute("aria-sort") === "ascending" ? "desc" : "asc";
  const directionMultiplier = nextDirection === "asc" ? 1 : -1;

  headers.forEach((item) => {
    item.setAttribute("aria-sort", "none");
    delete item.dataset.sortDirection;
  });

  header.setAttribute("aria-sort", nextDirection === "asc" ? "ascending" : "descending");
  header.dataset.sortDirection = nextDirection;

  Array.from(table.tBodies).forEach((tbody) => {
    const rows = Array.from(tbody.rows);
    const sortableRows = rows
      .map((row, index) => ({ row, index, cell: row.cells[columnIndex] as HTMLTableCellElement | undefined }))
      .filter((item): item is { row: HTMLTableRowElement; index: number; cell: HTMLTableCellElement } => (
        item.row.cells.length > 1 && Boolean(item.cell) && item.cell?.colSpan === 1
      ));
    const sortableRowSet = new Set(sortableRows.map(({ row }) => row));
    const staticRows = rows.filter((row) => !sortableRowSet.has(row));

    sortableRows.sort((left, right) => {
      if (table.classList.contains("employee-table")) {
        const statusOrder = Number(left.row.dataset.employeeTerminated === "true") - Number(right.row.dataset.employeeTerminated === "true");
        if (statusOrder) return statusOrder;
      }
      const result = compareText(cellSortValue(left.cell), cellSortValue(right.cell)) * directionMultiplier;
      return result || left.index - right.index;
    });

    const fragment = document.createDocumentFragment();
    sortableRows.forEach(({ row }) => fragment.appendChild(row));
    staticRows.forEach((row) => fragment.appendChild(row));
    tbody.appendChild(fragment);
  });
}

function shouldIgnoreTableSortTarget(target: HTMLElement) {
  return Boolean(target.closest("button, a, input, textarea, select, label"));
}

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, can } = useAuth();
  const domain = useDomainData();
  const { tema, alternarTema, puxandoVeu } = useTheme();
  const hasNewVersion = useNewVersionCheck();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Computador: menu recolhido = só os ícones (padrão visual novo, igual
  // Qualidade/Almox, 22/12/2026). A escolha fica guardada neste navegador.
  const [menuRecolhido, setMenuRecolhido] = useState(lerMenuRecolhido);
  function alternarMenuRecolhido() {
    setMenuRecolhido((atual) => {
      try {
        window.localStorage.setItem(CHAVE_MENU_RECOLHIDO, atual ? "0" : "1");
      } catch {
        // sem localStorage: vale até recarregar
      }
      return !atual;
    });
  }
  const today = todayISO();
  const activeAlerts = alertsToNotify(domain.documentAlerts, domain.employeeDocuments, domain.employees, today).length;
  const visibleGroups = useMemo(
    () =>
      menuGroups
        .map((group) => ({
          title: group.title,
          items: group.screens
            .map((screen) => navItems.find((item) => item.screen === screen))
            .filter((item): item is (typeof navItems)[number] => Boolean(item) && can(item!.screen, "view")),
        }))
        .filter((group) => group.items.length > 0),
    [can],
  );
  const currentScreen = useMemo(() => screenFromPathname(location.pathname), [location.pathname]);
  const employeeTab = new URLSearchParams(location.search).get("tab");
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);
  const [tappedGroup, setTappedGroup] = useState<string | null>(null);

  // As abas de Funcionários (Processos, Demitidos, Tabela salarial, Jornada)
  // são telas próprias no menu; "Funcionários" só fica ativo na lista.
  function isNavItemActive(screen: AppScreen) {
    const tab = employeeTabOf[screen];
    if (tab) return currentScreen === "employees" && employeeTab === tab;
    if (screen === "employees") return currentScreen === "employees" && !employeeTabValues.has(employeeTab || "");
    return currentScreen === screen;
  }
  // Trilha do topo: "GRUPO › Tela" da tela aberta.
  const trilha = (() => {
    for (const group of visibleGroups) {
      const item = group.items.find((it) => isNavItemActive(it.screen));
      if (item) return { grupo: group.title, tela: item.label };
    }
    return null;
  })();

  const isWideWorkspace = currentScreen
    ? ["records", "employees", "permissions", "talentBank", "benefits", "timekeeping", "hrControl", "aso", "classification"].includes(currentScreen)
    : ["records", "employees", "permissions", "talent-bank", "benefits"].some((path) => location.pathname.includes(path));

  useEffect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if (event.ctrlKey && event.altKey && !event.shiftKey) {
        event.preventDefault();
        alternarMenuRecolhido();
        setMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, []);

  useEffect(() => {
    function handleTableRowDoubleClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;

      const table = target.closest("table.data-table, table.talent-table, table.schedule-table");
      const row = target.closest("tbody tr");
      if (!table || !row) return;

      const interactiveTarget = target.closest("button, a, input, textarea, select, label");
      if (interactiveTarget) return;

      const section = row.parentElement;
      if (!section) return;

      const isSelected = row.classList.contains("is-selected-row");
      Array.from(section.children).forEach((child) => {
        if (child instanceof HTMLTableRowElement) child.classList.remove("is-selected-row");
      });

      if (!isSelected) row.classList.add("is-selected-row");
    }

    window.addEventListener("dblclick", handleTableRowDoubleClick);
    return () => window.removeEventListener("dblclick", handleTableRowDoubleClick);
  }, []);

  useEffect(() => {
    const workspace = document.querySelector(".workspace");
    if (workspace) markSortableTableHeaders(workspace);
    // Sorting every native select synchronously delayed navigation on data-heavy pages.
    const idleWindow = window as Window & { requestIdleCallback?: (callback: () => void) => number; cancelIdleCallback?: (id: number) => void };
    const idleId = idleWindow.requestIdleCallback?.(() => {
      if (workspace) alphabetizeNativeSelects(workspace);
    });
    const timerId = idleId === undefined ? window.setTimeout(() => {
      if (workspace) alphabetizeNativeSelects(workspace);
    }, 0) : undefined;

    function handleSortableHeaderClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof HTMLElement) || shouldIgnoreTableSortTarget(target)) return;

      const header = target.closest<HTMLTableCellElement>("th[data-global-sortable='true']");
      if (!header) return;

      event.preventDefault();
      sortTableByHeader(header);
    }

    function handleSortableHeaderKeydown(event: KeyboardEvent) {
      if (event.key !== "Enter" && event.key !== " ") return;

      const target = event.target;
      if (!(target instanceof HTMLElement) || shouldIgnoreTableSortTarget(target)) return;

      const header = target.closest<HTMLTableCellElement>("th[data-global-sortable='true']");
      if (!header) return;

      event.preventDefault();
      sortTableByHeader(header);
    }

    window.addEventListener("click", handleSortableHeaderClick);
    window.addEventListener("keydown", handleSortableHeaderKeydown);

    return () => {
      if (idleId !== undefined) idleWindow.cancelIdleCallback?.(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
      window.removeEventListener("click", handleSortableHeaderClick);
      window.removeEventListener("keydown", handleSortableHeaderKeydown);
    };
  }, [location.pathname]);

  useEffect(() => observarSaidaDeJanelas(), []);

  // Item ativo do fim do menu (ex.: Empresas) ficava escondido na rolagem.
  useEffect(() => {
    document.querySelector(".sidebar-nav a.is-active")?.scrollIntoView({ block: "nearest" });
  }, [location.pathname, location.search]);

  const [trocarSenhaAberto, setTrocarSenhaAberto] = useState(false);

  // Cartão do usuário no pé do menu (padrão visual novo, igual aos outros
  // sistemas): clique abre Trocar senha, Meus sistemas e Sair. O painel vai
  // pro <body> (fora do zoom), posicionado acima do cartão.
  const cartaoUsuarioRef = useRef<HTMLButtonElement>(null);
  const painelUsuarioRef = useRef<HTMLDivElement>(null);
  const [usuarioAberto, setUsuarioAberto] = useState(false);
  const [posUsuario, setPosUsuario] = useState({ left: 0, bottom: 0, width: 0 });
  function alternarUsuario() {
    const r = cartaoUsuarioRef.current?.getBoundingClientRect();
    if (r) setPosUsuario({ left: r.left, bottom: window.innerHeight - r.top + 8, width: Math.max(r.width, 220) });
    setUsuarioAberto((aberto) => !aberto);
  }
  useEffect(() => {
    if (!usuarioAberto) return;
    function aoClicarFora(event: MouseEvent) {
      const alvo = event.target as Node;
      if (cartaoUsuarioRef.current?.contains(alvo) || painelUsuarioRef.current?.contains(alvo)) return;
      setUsuarioAberto(false);
    }
    function aoTeclar(event: KeyboardEvent) {
      if (event.key === "Escape") setUsuarioAberto(false);
    }
    window.addEventListener("mousedown", aoClicarFora);
    window.addEventListener("keydown", aoTeclar);
    return () => {
      window.removeEventListener("mousedown", aoClicarFora);
      window.removeEventListener("keydown", aoTeclar);
    };
  }, [usuarioAberto]);
  useEffect(() => setUsuarioAberto(false), [location.pathname, location.search]);
  const primeiroNome = (user?.name || user?.username || "").trim().split(/\s+/)[0] || "Usuário";
  const nomeCurto = primeiroNome.charAt(0).toUpperCase() + primeiroNome.slice(1).toLowerCase();
  const cargoUsuario = user?.position || user?.role || "Perfil";

  // Ajuda da Lia: a tela do tour é a tela aberta; nas abas de Funcionários
  // (Demitidos, Processos...) vale a aba.
  const [tourAberto, setTourAberto] = useState(false);
  const telaTour: AppScreen | null = useMemo(() => {
    if (currentScreen === "employees" && employeeTab) {
      const daAba = (Object.keys(employeeTabOf) as AppScreen[]).find((screen) => employeeTabOf[screen] === employeeTab);
      if (daAba) return daAba;
    }
    return currentScreen ?? null;
  }, [currentScreen, employeeTab]);
  const nomeTelaTour = navItems.find((item) => item.screen === telaTour)?.label ?? "Esta tela";
  useEffect(() => setTourAberto(false), [location.pathname, location.search]);

  function handleLogout() {
    logout();
    navigate("/", { replace: true });
  }

  return (
    <div className={`app-shell${sidebarCollapsed ? " sidebar-collapsed" : ""}${menuRecolhido ? " is-menu-recolhido" : ""}`}>
      <aside className={`app-sidebar ${menuOpen ? "is-open" : ""}`}>
        <div className="brand-block">
          <img src={logo} alt="Macro Ambiental" />
          <button
            className="icon-button sidebar-close"
            type="button"
            onClick={() => {
              setSidebarCollapsed(true);
              setMenuOpen(false);
            }}
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Navegação principal">
          {visibleGroups.map((group, groupIndex) => {
            const activeInGroup = group.items.some((item) => isNavItemActive(item.screen));
            // Recolhido: todos os ícones à mostra, sem abrir por grupo.
            const isOpen = menuRecolhido || !group.title || activeInGroup || hoveredGroup === group.title || tappedGroup === group.title;
            const links = group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.screen}
                  to={screenHref(item.screen)}
                  end={item.end}
                  tabIndex={isOpen ? undefined : -1}
                  className={() => (isNavItemActive(item.screen) ? "is-active" : "")}
                  title={menuRecolhido ? item.label : undefined}
                  onClick={(event) => {
                    if (!canNavigateAway()) {
                      event.preventDefault();
                      return;
                    }
                    setMenuOpen(false);
                  }}
                >
                  <Icon size={20} />
                  <span>{item.label}</span>
                  {item.screen === "notifications" && activeAlerts > 0 ? (
                    <span className="nav-count" title={`${activeAlerts} ${activeAlerts === 1 ? "alerta para avisar" : "alertas para avisar"}`}>
                      {activeAlerts > 9 ? "9+" : activeAlerts}
                    </span>
                  ) : null}
                </NavLink>
              );
            });
            if (!group.title) {
              return <div key={`grupo-${groupIndex}`} className="sidebar-nav-group">{links}</div>;
            }
            // Fechado, mas com Notificações pendentes: o número aparece no título.
            const hiddenAlerts = !isOpen && group.items.some((item) => item.screen === "notifications") ? activeAlerts : 0;
            return (
              <div
                key={group.title}
                className={`sidebar-nav-group${isOpen ? " is-open" : ""}${activeInGroup ? " is-active-group" : ""}`}
                onMouseEnter={() => setHoveredGroup(group.title)}
                onMouseLeave={() => {
                  setHoveredGroup((current) => (current === group.title ? null : current));
                  setTappedGroup((current) => (current === group.title ? null : current));
                }}
                onFocusCapture={() => setHoveredGroup(group.title)}
                onBlurCapture={() => setHoveredGroup((current) => (current === group.title ? null : current))}
              >
                <button
                  type="button"
                  className="sidebar-nav-title"
                  aria-expanded={isOpen}
                  disabled={activeInGroup}
                  onClick={() => setTappedGroup((current) => (current === group.title ? null : group.title))}
                >
                  <span>{group.title}</span>
                  {hiddenAlerts > 0 ? <span className="nav-count">{hiddenAlerts > 9 ? "9+" : hiddenAlerts}</span> : null}
                  <span className={`sidebar-caret${isOpen ? " is-rotated" : ""}`} aria-hidden="true">›</span>
                </button>
                <div className={`sidebar-submenu${isOpen ? " is-open" : ""}`}>
                  <div className="sidebar-submenu-inner">{links}</div>
                </div>
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-atalhos">
            <button
              className="sidebar-ajuda"
              type="button"
              disabled={!telaTour}
              title={menuRecolhido ? "Ajuda desta tela" : undefined}
              onClick={() => {
                setMenuOpen(false);
                setTourAberto(true);
              }}
            >
              <HelpCircle size={20} />
              <span>Ajuda</span>
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={tema === "escuro"}
              aria-label="Alternar modo escuro"
              title={tema === "escuro" ? "Voltar pro modo claro" : "Modo escuro"}
              className={`sidebar-tema${tema === "escuro" ? " is-on" : ""}`}
              onClick={alternarTema}
            >
              <span className="sidebar-tema-trilho">
                <Sun size={15} />
                <Moon size={15} />
                <span className="sidebar-tema-bolinha" />
              </span>
            </button>
          </div>
          <button
            type="button"
            ref={cartaoUsuarioRef}
            className={`sidebar-usuario${usuarioAberto ? " is-aberto" : ""}`}
            aria-haspopup="menu"
            aria-expanded={usuarioAberto}
            title={user?.name}
            onClick={alternarUsuario}
          >
            <span className="sidebar-avatar">{user?.initials || nomeCurto.charAt(0)}</span>
            <span className="sidebar-usuario-texto">
              <span className="sidebar-usuario-nome">{nomeCurto}</span>
              <span className="sidebar-usuario-cargo">{cargoUsuario}</span>
            </span>
            <ChevronsUpDown size={19} className="sidebar-usuario-seta" />
          </button>
          {usuarioAberto
            ? createPortal(
                <div
                  ref={painelUsuarioRef}
                  role="menu"
                  className="sidebar-usuario-painel"
                  style={{ left: posUsuario.left, bottom: posUsuario.bottom, width: posUsuario.width }}
                >
                  <div className="sidebar-usuario-painel-cabeca">
                    <span className="sidebar-usuario-nome">{user?.name}</span>
                    <span className="sidebar-usuario-cargo">{user?.position ? `${user.role} · ${user.position}` : user?.role}</span>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    className="sidebar-usuario-opcao"
                    onClick={() => {
                      setUsuarioAberto(false);
                      setTrocarSenhaAberto(true);
                    }}
                  >
                    <KeyRound size={16} />
                    Trocar senha
                  </button>
                  {veioDoPortal() ? (
                    <a role="menuitem" className="sidebar-usuario-opcao" href={URL_PORTAL}>
                      <LayoutDashboard size={16} />
                      Meus sistemas
                    </a>
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    className="sidebar-usuario-opcao is-sair"
                    onClick={() => {
                      setUsuarioAberto(false);
                      handleLogout();
                    }}
                  >
                    <LogOut size={16} />
                    Sair
                  </button>
                </div>,
                document.body,
              )
            : null}
        </div>
      </aside>

      {/* Fora da casca (que tem zoom): a Lia atravessa a tela no tamanho certo. */}
      {tourAberto && telaTour ? (
        <TourAjuda key={telaTour} secao={telaTour} nomeTela={nomeTelaTour} onFechar={() => setTourAberto(false)} />
      ) : null}
      <PilhaAvisos />
      <JanelaPergunta />
      {puxandoVeu ? createPortal(<VeuMascote />, document.body) : null}
      {trocarSenhaAberto ? <TrocarSenhaModal onClose={() => setTrocarSenhaAberto(false)} /> : null}

      <div className="app-content">
        <header className="topbar">
          <button
            type="button"
            className="topbar-recolher"
            onClick={alternarMenuRecolhido}
            aria-label={menuRecolhido ? "Expandir menu" : "Recolher menu"}
            title={menuRecolhido ? "Expandir menu (Ctrl+Alt)" : "Recolher menu (Ctrl+Alt)"}
          >
            {menuRecolhido ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
          {trilha ? (
            <div className="topbar-trilha" aria-label="Onde você está">
              {trilha.grupo ? (
                <>
                  <span className="topbar-trilha-grupo">{trilha.grupo}</span>
                  <span className="topbar-trilha-seta" aria-hidden="true">›</span>
                </>
              ) : null}
              <span className="topbar-trilha-tela">{trilha.tela}</span>
            </div>
          ) : null}
          <button
            className="icon-button mobile-menu"
            type="button"
            onClick={() => {
              setSidebarCollapsed(false);
              setMenuOpen(true);
            }}
            aria-label="Abrir menu"
          >
            <Menu size={18} />
          </button>
          {user ? (
            <div className="topbar-actions">
              {/* "Novos contratados" desceu para o cabeçalho de Funcionários (22/12/2026). */}
              {/* Nome e cargo saíram do topo (22/12/2026): já estão no cartão do menu. */}
              {/* Volta ao portal do login central, sempre à vista (22/12/2026): antes
                  ficava escondido no menu do nome e só para quem veio de lá. */}
              <a className="topbar-portal" href={URL_PORTAL}>
                <LayoutDashboard size={17} aria-hidden="true" />
                Meus sistemas
              </a>
            </div>
          ) : null}
        </header>
        <main className={`workspace ${isWideWorkspace ? "is-wide" : ""}${currentScreen === "records" || currentScreen === "timekeeping" || currentScreen === "benefits" || currentScreen === "employees" || currentScreen === "notifications" || currentScreen === "hrControl" || currentScreen === "abandonment" || currentScreen === "vacation" || currentScreen === "aso" || currentScreen === "classification" ? " is-fullwidth" : ""}${currentScreen === "employees" && ["processos", "demitidos"].includes(employeeTab || "") ? " employee-process-workspace" : ""}${currentScreen === "vacation" ? " vacation-workspace" : ""}`}>
          <Outlet />
        </main>
        {hasNewVersion ? (
          <div className="new-version-banner" role="status">
            <span>Saiu uma versão nova do sistema. Salve o que estiver fazendo e recarregue a página.</span>
            <button type="button" onClick={() => window.location.reload()}>
              <RotateCcw size={15} /> Recarregar
            </button>
          </div>
        ) : null}
        {domain.undoState ? (
          <div className="undo-toast" role="status">
            <span>{domain.undoState.message}</span>
            <button type="button" onClick={() => void domain.runUndo()}>
              <RotateCcw size={15} /> Desfazer alteracao
            </button>
            <button type="button" onClick={domain.dismissUndo}>Fechar</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
