import { lazy, Suspense, type ComponentType, type LazyExoticComponent, type ReactElement } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";
import PermissionRoute from "@/app/router/PermissionRoute";
import PrivateRoute from "@/app/router/PrivateRoute";
import Layout from "@/common/layouts/AppLayout/Layout";
import Login from "@/modules/auth/pages/Login";
import NotFound from "@/pages/NotFound";
import { screenFromSecureToken, securePath } from "@/services/secureRoutes";
import type { AppScreen } from "@/types/domain";

const EmployeesPage = lazy(() => import("@/modules/employees/pages/EmployeesPage"));

const screenComponents: Record<AppScreen, LazyExoticComponent<ComponentType>> = {
  // Abas de Funcionários com permissão própria: o endereço normal é Funcionários + ?tab=.
  employeeProcesses: EmployeesPage,
  dismissed: EmployeesPage,
  salaryTable: EmployeesPage,
  workJourney: EmployeesPage,
  dashboard: lazy(() => import("@/modules/dashboard/pages/Dashboard")),
  companies: lazy(() => import("@/modules/companies/pages/CompaniesPage")),
  records: lazy(() => import("@/modules/records/pages/Records")),
  employees: EmployeesPage,
  benefits: lazy(() => import("@/modules/benefits/pages/BenefitsPage")),
  timekeeping: lazy(() => import("@/modules/timekeeping/pages/TimekeepingPage")),
  afastados: lazy(() => import("@/modules/afastados/pages/AfastadosPage")),
  hrControl: lazy(() => import("@/modules/hrControl/pages/HrControl")),
  abandonment: lazy(() => import("@/modules/hrControl/abandonment/AbandonmentPage")),
  talentBank: lazy(() => import("@/modules/talentBank/pages/TalentBank")),
  notifications: lazy(() => import("@/modules/notifications/pages/NotificationsPage")),
  monitoring: lazy(() => import("@/modules/monitoring/pages/Monitoring")),
  permissions: lazy(() => import("@/modules/permissions/pages/Permissions")),
  vacation: lazy(() => import("@/modules/vacation/pages/VacationManagementPage")),
  aso: lazy(() => import("@/modules/aso/AsoPage")),
  classification: lazy(() => import("@/modules/classification/ClassificationPage")),
  toolbox: lazy(() => import("@/modules/toolbox/ToolboxPage")),
};

// Página pública (sem login) do pedido de mudança de função, protegida por código.
const ClassificationRequestPage = lazy(() => import("@/modules/classification/ClassificationRequestPage"));

function ScreenLoading() {
  return (
    <section className="page" aria-busy="true" aria-live="polite">
      <div className="panel padded">
        <strong>Carregando módulo…</strong>
      </div>
    </section>
  );
}

function screen(screenName: AppScreen, element: ReactElement) {
  return <PermissionRoute screen={screenName}>{element}</PermissionRoute>;
}

function screenElement(screenName: AppScreen) {
  const Component = screenComponents[screenName];
  return screen(
    screenName,
    <Suspense fallback={<ScreenLoading />}>
      <Component />
    </Suspense>,
  );
}

function SecureScreenRoute() {
  const { routeToken } = useParams();
  const screenName = screenFromSecureToken(routeToken);

  if (!screenName) return <NotFound />;
  if (screenName === "talentBank") return <Navigate to="/app" replace />;

  return screenElement(screenName);
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/solicitacao-classificacao" element={<Suspense fallback={<ScreenLoading />}><ClassificationRequestPage /></Suspense>} />
      <Route path="/app" element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route index element={screenElement("dashboard")} />
        <Route path="s/:routeToken" element={<SecureScreenRoute />} />
        <Route path="companies" element={<Navigate to={securePath("companies")} replace />} />
        <Route path="empresas" element={<Navigate to={securePath("companies")} replace />} />
        <Route path="records" element={<Navigate to={securePath("records")} replace />} />
        <Route path="registros" element={<Navigate to={securePath("records")} replace />} />
        <Route path="employees" element={<Navigate to={securePath("employees")} replace />} />
        <Route path="funcionarios" element={<Navigate to={securePath("employees")} replace />} />
        <Route path="benefits" element={<Navigate to={securePath("benefits")} replace />} />
        <Route path="timekeeping" element={<Navigate to={securePath("timekeeping")} replace />} />
        <Route path="afastados" element={<Navigate to={securePath("afastados")} replace />} />
        <Route path="hr-control" element={<Navigate to={securePath("hrControl")} replace />} />
        <Route path="controle-rh" element={<Navigate to={securePath("hrControl")} replace />} />
        <Route path="processo-abandono" element={<Navigate to={securePath("abandonment")} replace />} />
        <Route path="processo-aso" element={<Navigate to={securePath("aso")} replace />} />
        <Route path="processo-classificacao" element={<Navigate to={securePath("classification")} replace />} />
        <Route path="talent-bank" element={<Navigate to="/app" replace />} />
        <Route path="banco-talentos" element={<Navigate to="/app" replace />} />
        <Route path="notifications" element={<Navigate to={securePath("notifications")} replace />} />
        <Route path="notificacoes" element={<Navigate to={securePath("notifications")} replace />} />
        <Route path="monitoring" element={<Navigate to={securePath("monitoring")} replace />} />
        <Route path="monitoramento" element={<Navigate to={securePath("monitoring")} replace />} />
        <Route path="permissions" element={<Navigate to={securePath("permissions")} replace />} />
        <Route path="permissoes" element={<Navigate to={securePath("permissions")} replace />} />
        <Route path="caixa-ferramentas" element={<Navigate to={securePath("toolbox")} replace />} />
        <Route path="ferias" element={<Navigate to={securePath("vacation")} replace />} />
        <Route path="vacation" element={<Navigate to={securePath("vacation")} replace />} />
      </Route>
      <Route path="/painel" element={<Navigate to="/app" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
