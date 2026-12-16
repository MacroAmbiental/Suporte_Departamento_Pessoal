import {
  Activity,
  CalendarClock,
  Stethoscope,
  TrendingUp,
  Bell,
  Building2,
  ChartColumn,
  Clock,
  Files,
  Gift,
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
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { canNavigateAway } from "../../navGuard";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useDomainData } from "@/hooks/useDomainData";
import { useTheme } from "@/hooks/useTheme";
import { useNewVersionCheck } from "@/hooks/useNewVersionCheck";
import { screenFromPathname } from "@/core/routing/currentScreen";
import { employeeTabOf, screenHref, securePath } from "@/services/secureRoutes";
import type { AppScreen } from "@/types/domain";
import { todayISO } from "@/utils/format";
import { compareText } from "@/utils/sort";
import logo from "@/assets/images/logo-empresas.png";
import NewHiresMenu from "./NewHiresMenu";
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
    { to: "/app/records", label: "Registros", icon: Files, screen: "records" },
    { to: "/app/notifications", label: "Notificações", icon: Bell, screen: "notifications", subpage: "notificacoes" },
    { to: "/app/processo-aso", label: "Processo de ASO", icon: Stethoscope, screen: "aso", subpage: "processo-aso" },
    { to: "/app/employees", label: "Funcionários", icon: Users, screen: "employees" },
    { to: "/app/timekeeping", label: "Controle de ponto", icon: Clock, screen: "timekeeping", subpage: "controle-ponto" },
    { to: "/app/ferias", label: "Férias", icon: Plane, screen: "vacation", subpage: "ferias" },
    { to: "/app/afastados", label: "Afastados", icon: CalendarClock, screen: "afastados", subpage: "afastados" },
    { to: "/app/employees?tab=processos", label: "Processo de Funcionário", icon: CalendarClock, screen: "employeeProcesses", subpage: "processos" },
    { to: "/app/benefits", label: "Benefícios", icon: Gift, screen: "benefits", subpage: "beneficios" },
    { to: "/app/employees?tab=demitidos", label: "Demitidos", icon: X, screen: "dismissed", subpage: "demitidos" },
    { to: "/app/employees?tab=tabela-salarial", label: "Tabela Salarial", icon: Wallet, screen: "salaryTable", subpage: "tabela-salarial" },
    { to: "/app/employees?tab=jornada", label: "Jornada", icon: Clock, screen: "workJourney", subpage: "jornada" },
    { to: "/app/processo-abandono", label: "Processo de Abandono", icon: UserX, screen: "abandonment", subpage: "processo-abandono" },
    { to: "/app/processo-classificacao", label: "Processo de Classificação", icon: TrendingUp, screen: "classification", subpage: "processo-classificacao" },
    { to: "/app/hr-control", label: "Controle RH", icon: ChartColumn, screen: "hrControl" },
    { to: "/app/caixa-ferramentas", label: "Caixa de ferramentas", icon: Toolbox, screen: "toolbox" },
    { to: "/app/monitoring", label: "Monitoramento", icon: Activity, screen: "monitoring" },
    { to: "/app/permissions", label: "Permissões do sistema", icon: ShieldCheck, screen: "permissions" },
  ];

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
  const { tema, alternarTema } = useTheme();
  const hasNewVersion = useNewVersionCheck();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const today = todayISO();
  const activeAlerts = alertsToNotify(domain.documentAlerts, domain.employeeDocuments, domain.employees, today).length;
  const visibleNavItems = useMemo(() => navItems.filter((item) => can(item.screen, "view") || (item.screen === "employees" && !item.subpage && (["vacation", "afastados", "benefits", "timekeeping", "abandonment", "classification", "employeeProcesses", "dismissed", "salaryTable", "workJourney"] as AppScreen[]).some((screen) => can(screen, "view"))) || (item.screen === "records" && !item.subpage && (can("notifications", "view") || can("aso", "view")))), [can]);
  const currentScreen = useMemo(() => screenFromPathname(location.pathname), [location.pathname]);
  const employeeSubItems = useMemo(() => visibleNavItems.filter((item) => item.subpage && ["employees", "vacation", "afastados", "benefits", "timekeeping", "abandonment", "classification", "employeeProcesses", "dismissed", "salaryTable", "workJourney"].includes(item.screen)), [visibleNavItems]);
  const recordSubItems = useMemo(() => visibleNavItems.filter((item) => item.subpage && (item.screen === "notifications" || item.screen === "aso")), [visibleNavItems]);
  const employeeTab = new URLSearchParams(location.search).get("tab");
  const isEmployeeProcessActive = currentScreen === "employees" && employeeTab === "processos";
  const isEmployeeDismissedActive = currentScreen === "employees" && employeeTab === "demitidos";
  const [employeesMenuOpen, setEmployeesMenuOpen] = useState(false);
  const [recordsMenuOpen, setRecordsMenuOpen] = useState(false);
  const isEmployeesGroupActive = ["employees", "vacation", "afastados", "benefits", "timekeeping", "abandonment", "classification"].includes(currentScreen || "");
  const isRecordsGroupActive = currentScreen === "records" || currentScreen === "notifications" || currentScreen === "aso";
  const isEmployeesMenuOpen = employeesMenuOpen || isEmployeesGroupActive;
  const isRecordsMenuOpen = recordsMenuOpen || isRecordsGroupActive;
  const isWideWorkspace = currentScreen
    ? ["records", "employees", "permissions", "talentBank", "benefits", "timekeeping", "hrControl", "aso", "classification"].includes(currentScreen)
    : ["records", "employees", "permissions", "talent-bank", "benefits"].some((path) => location.pathname.includes(path));

  useEffect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if (event.ctrlKey && event.altKey && !event.shiftKey) {
        event.preventDefault();
        setSidebarCollapsed((current) => !current);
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

  const [trocarSenhaAberto, setTrocarSenhaAberto] = useState(false);

  function handleLogout() {
    logout();
    navigate("/", { replace: true });
  }

  return (
    <div className={`app-shell${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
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
          {visibleNavItems
            .filter((item) => !item.subpage)
            .map((item) => {
              const Icon = item.icon;

              if (item.screen === "employees" || item.screen === "records") {
                const isEmployeeGroup = item.screen === "employees";
                const subItems = isEmployeeGroup ? employeeSubItems : recordSubItems;
                const isGroupActive = isEmployeeGroup ? isEmployeesGroupActive : isRecordsGroupActive;
                const isGroupOpen = isEmployeeGroup ? isEmployeesMenuOpen : isRecordsMenuOpen;
                const setGroupOpen = isEmployeeGroup ? setEmployeesMenuOpen : setRecordsMenuOpen;
                const parentScreen: AppScreen = isEmployeeGroup
                  ? (can("employees", "view") ? "employees" : subItems[0]?.screen || "employees")
                  : (can("records", "view") ? "records" : subItems[0]?.screen || "records");
                return (
                  <div
                    key={item.to}
                    className={`sidebar-nav-group${isGroupOpen ? " is-open" : ""}${isGroupActive ? " is-active-group" : ""}`}
                    onMouseEnter={() => setGroupOpen(true)}
                    onMouseLeave={() => setGroupOpen(false)}
                    onFocusCapture={() => setGroupOpen(true)}
                    onBlurCapture={() => setGroupOpen(false)}
                  >
                    <NavLink
                      to={screenHref(parentScreen)}
                      end={item.end}
                      className={() => ["sidebar-parent", isGroupActive ? "is-active" : ""].filter(Boolean).join(" ")}
                      onClick={(event) => {
                        if (!canNavigateAway()) {
                          event.preventDefault();
                          return;
                        }
                        setMenuOpen(false);
                      }}
                    >
                      <Icon size={17} />
                      <span>{item.label}</span>
                      <span className={`sidebar-caret${isGroupOpen ? " is-rotated" : ""}`} aria-hidden="true">›</span>
                    </NavLink>

                    {subItems.length > 0 ? (
                      <div className={`sidebar-submenu${isGroupOpen ? " is-open" : ""}`}>
                        <div className="sidebar-submenu-inner">
                          {subItems.map((subItem) => {
                            const SubIcon = subItem.icon;
                            const subItemTab = employeeTabOf[subItem.screen];
                            const isSubItemActive = subItemTab ? currentScreen === "employees" && employeeTab === subItemTab : currentScreen === subItem.screen;
                            return <NavLink
                            key={subItem.to}
                            to={screenHref(subItem.screen)}
                            className={() => ["sidebar-subpage", isSubItemActive ? "is-active" : ""].filter(Boolean).join(" ")}
                            onClick={(event) => {
                              if (!canNavigateAway()) {
                                event.preventDefault();
                                return;
                              }
                              setMenuOpen(false);
                              setGroupOpen(true);
                            }}
                          >
                            <SubIcon size={15} />
                            <span>{subItem.label}</span>
                            {subItem.screen === "notifications" && activeAlerts > 0 ? <span className="nav-count">{activeAlerts > 9 ? "9+" : activeAlerts}</span> : null}
                          </NavLink>;
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              }

              return (
                <NavLink
                  key={item.to}
                  to={`${securePath(item.screen)}${item.subpage ? `?tab=${item.subpage}` : ""}`}
                  end={item.end}
                  className={({ isActive }) => [item.subpage ? "sidebar-subpage" : "", isActive && (item.screen !== "employees" || ["processos", "demitidos"].includes(employeeTab || "") === Boolean(item.subpage)) ? "is-active" : ""].filter(Boolean).join(" ")}
                  onClick={(event) => {
                    if (!canNavigateAway()) {
                      event.preventDefault();
                      return;
                    }
                    setMenuOpen(false);
                  }}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
        </nav>

        <div className="sidebar-footer">
          <div className="theme-row">
            <Sun size={15} aria-hidden="true" />
            <button
              type="button"
              role="switch"
              aria-checked={tema === "escuro"}
              aria-label="Alternar modo escuro"
              title={tema === "escuro" ? "Modo escuro" : "Modo claro"}
              className={`theme-switch${tema === "escuro" ? " is-on" : ""}`}
              onClick={alternarTema}
            >
              <span />
            </button>
            <Moon size={15} aria-hidden="true" />
          </div>
          <div className="brand-status"><span /><strong>{user?.position || user?.role || "Perfil"}</strong></div>
          {veioDoPortal() ? (
            <a className="logout-button is-quiet" href={URL_PORTAL} style={{ textDecoration: "none" }}><LayoutDashboard size={17} />Meus sistemas</a>
          ) : null}
          <button className="logout-button is-quiet" type="button" onClick={() => setTrocarSenhaAberto(true)}><KeyRound size={17} />Trocar senha</button>
          <button className="logout-button" type="button" onClick={handleLogout}><LogOut size={17} />Sair</button>
        </div>
      </aside>

      {trocarSenhaAberto ? <TrocarSenhaModal onClose={() => setTrocarSenhaAberto(false)} /> : null}

      <div className="app-content">
        <header className="topbar">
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
              {/* Só na lista de Funcionários (não em Processos/Demitidos). */}
              {currentScreen === "employees" && !employeeTab && can("employees", "create") ? <NewHiresMenu /> : null}
              <div className="user-chip">
                <div>{user.initials}</div>
                <span><strong>{user.name}</strong><small>{user.position ? `${user.role} · ${user.position}` : user.role}</small></span>
              </div>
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
