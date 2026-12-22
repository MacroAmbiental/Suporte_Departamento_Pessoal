import "./employeeStructure.css";
import ModalPortal from "@/modules/shared/ModalPortal";
import { resolveTeamHierarchy, teamsForDepartment } from "@/modules/companies/utils/teamHierarchy";
import { EXPERIENCE_DURATION_DAYS } from "@/modules/employeeProcesses/utils/experience";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Save,
  Search,
  Trash2,
  UserPlus,
  UserCheck,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { where } from "firebase/firestore";
import { loadCollection } from "@/core/firestore/domainRepository";
import { timekeepingTeamStructure } from "@/modules/timekeeping/utils/teamStructure";
import { applyRealTeamChangeFromDate } from "@/modules/timekeeping/data/timeRecordsRepository";
import useCreateShortcut from "@/hooks/useCreateShortcut";
import { useDomainData } from "@/hooks/useDomainData";
import { employeeKindOf, employeeKindLabels } from "@/common/utils/employeeKind";
import "@/common/movimento/filtrosPainel.css";
import ConfirmModal from "@/common/components/ConfirmModal";
import type { DeleteImpact } from "@/common/components/DeleteImpactModal";
import { buildDomainDeletionImpact } from "@/common/utils/deletionImpact";
import {
  companyGroupForCompany as resolveCompanyGroupForCompany,
  primaryCompanyGroup,
  structureItemsForGroup,
  structureScopePayload,
} from "@/common/utils/groupStructure";
import EmployeesPagination from "../components/EmployeesPagination";
import ScheduleDeactivationModal from "@/modules/employeeProcesses/components/ScheduleDeactivationModal";
import { isEmployeeTerminated } from "@/modules/employees/utils/employeeStatus";
import MultiSelect from "../../../common/components/MultiSelect";
import { employeeStandardDocumentNames } from "@/modules/records/utils/recordsDocuments";
import { createUsernameFromName, normalizeUsername, storedScreenActions, systemScreens, withInheritedScreens } from "@/services/accessControl";
import { conferirSenhaServidor } from "@/services/firebaseSession";
import VerSenhaLogin from "../components/VerSenhaLogin";
import ImportarContasPagamento from "../components/ImportarContasPagamento";
import { uploadEmployeeDocumentFile } from "@/services/documentStorage";
import type {
  AppScreen,
  CompanyGroupEmployeeAssignment,
  CompanyGroupUnit,
  CompanyGroupUnitLink,
  CompanyGroupUnitType,
  Employee,
  EmployeeComplement,
  EmployeeDocument,
  EmployeeDraft,
  EmployeeStatus,
  PermissionAction,
  PermissionProfile,
  SystemPermission,
  SystemUser,
  WorkScheduleDay,
} from "@/types/domain";
import { badgeClass, formatCurrency, formatDate, labelStatus, todayISO } from "@/utils/format";
import { parseEmployeePdf } from "@/utils/pdfEmployeeImport";
import { isInExperience, processModalities, terminationModes } from "@/modules/employeeProcesses/utils/experience";
import { loadNewHireRh, markNewHireRhRegistered, newHireRhDocumentKind, newHireRhEmployeeDraft } from "@/modules/employees/data/newHiresRh";
import { effectivePermissions } from "@/services/permissionProfiles";
import SalaryTableHint from "@/modules/salaryTable/SalaryTableHint";
import { formatSalaryInput } from "@/modules/salaryTable/salaryTableModel";
import { avisar } from "@/common/movimento/avisos";
import NewHiresMenu from "@/common/layouts/AppLayout/NewHiresMenu";

type UndoState = { message: string; undo: () => Promise<void> } | null;
type EmployeeKind = "contract" | "company" | "diarist";
type BirthdayFilterMode = "month" | "year" | "full";

interface EmployeeWizardForm extends Partial<Employee> {
  employeeKind: EmployeeKind;
  createLogin: boolean;
  username: string;
  password: string;
  permissionProfileId: string;
  diaristUseStructure: boolean;
  diaristDailyRate: number;
  diaristBankDetails: string;
  diaristResponsible: string;
  diaristWorkplace: string;
  salaryPeriod: "mês" | "dia" | "hora" | "semana";
  experienceDays: number;
  experienceAlertDays: number;
}

type EmployeeGroupUnitSelection = {
  departmentUnitId: string;
  sectorUnitId: string;
  subsectorUnitId: string;
  teamUnitId: string;
};

type EmployeeFormGroupUnit = Pick<CompanyGroupUnit, "id" | "name" | "type" | "active"> & {
  parentUnitId: string;
  links: Array<Pick<CompanyGroupUnitLink, "companyId" | "sourceId" | "sourceType">>;
};

type EmployeeFormGroup = {
  id: string;
  name: string;
  active: boolean;
  companyIds: string[];
  units: EmployeeFormGroupUnit[];
  employeeAssignments: CompanyGroupEmployeeAssignment[];
};

const emptyComplement: EmployeeComplement = {
  email: "",
  emergencyContact: "",
  transportVoucher: false,
  mealVoucher: false,
  foodVoucher: false,
  healthPlan: false,
  dentalPlan: false,
  customBenefits: {},
  notes: "",
};

const emptyGroupUnitSelection: EmployeeGroupUnitSelection = {
  departmentUnitId: "",
  sectorUnitId: "",
  subsectorUnitId: "",
  teamUnitId: "",
};

// Escala da Macro a partir de 16/12/2026 (42h, comunicado do RH).
const scheduleTemplate: WorkScheduleDay[] = [
  { day: "Segunda", enabled: true, start: "07:15", breakStart: "12:00", breakEnd: "13:00", end: "16:49" },
  { day: "Terça", enabled: true, start: "07:15", breakStart: "12:00", breakEnd: "13:00", end: "16:49" },
  { day: "Quarta", enabled: true, start: "07:15", breakStart: "12:00", breakEnd: "13:00", end: "16:49" },
  { day: "Quinta", enabled: true, start: "07:15", breakStart: "12:00", breakEnd: "13:00", end: "16:49" },
  { day: "Sexta", enabled: true, start: "07:16", breakStart: "12:00", breakEnd: "13:00", end: "16:00" },
  { day: "Sábado", enabled: false, start: "", breakStart: "", breakEnd: "", end: "" },
  { day: "Domingo", enabled: false, start: "", breakStart: "", breakEnd: "", end: "" },
];

const blankScheduleTemplate: WorkScheduleDay[] = scheduleTemplate.map((day) => ({
  ...day,
  enabled: false,
  start: "",
  breakStart: "",
  breakEnd: "",
  end: "",
}));
const SCREEN_WRITE_EFFECTS_ENABLED = import.meta.env.VITE_ENABLE_SCREEN_WRITE_EFFECTS === "true";

const defaultStandardDocumentNames = [
  "PGR",
  "PCMSO",
  "Ficha de EPI",
  "DDS",
  "Ordem de Serviço",
  "ASO",
  "CNH",
  "Contratos",
  "Certificados",
  "Treinamentos NR",
];

function normalizeDocumentName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

function getCompanyStandardDocumentNames(
  company?: { standardDocumentNames?: string[]; standardDocumentNamesByRole?: Record<string, string[]> },
  employee?: Pick<Employee, "role">,
) {
  if (employee) return employeeStandardDocumentNames(company, employee);

  const names = company?.standardDocumentNames?.map((name) => name.trim()).filter(Boolean) || [];
  return names.length ? names : defaultStandardDocumentNames;
}

const employeeImportFields = [
  { key: "registration", label: "Matrícula eSocial", aliases: ["registration", "matricula", "matrícula", "matricula esocial"] },
  { key: "employeeNumber", label: "Nº", aliases: ["registro", "registro nº", "numero registro", "nº", "numero"] },
  { key: "company", label: "Empregador", aliases: ["company", "empresa", "empregador", "razão social", "razao social"] },
  { key: "companyDocument", label: "CNPJ", aliases: ["cnpj", "cnpj empresa"] },
  { key: "companyAddress", label: "Endereço", aliases: ["endereco empresa", "endereço empresa", "endereço"] },
  { key: "department", label: "Departamento", aliases: ["department", "departamento"] },
  { key: "sector", label: "Setor", aliases: ["sector", "setor"] },
  { key: "subsector", label: "Subsetor", aliases: ["subsector", "subsetor", "sub-setor"] },
  { key: "name", label: "Empregado", aliases: ["name", "nome", "empregado", "funcionario", "funcionário"] },
  { key: "beneficiaries", label: "Beneficiários", aliases: ["beneficiarios", "beneficiários"] },
  { key: "residence", label: "Residência", aliases: ["residencia", "residência", "endereco", "endereço"] },
  { key: "birthDate", label: "Data de nascimento", aliases: ["data de nascimento", "nascimento", "birthdate"] },
  { key: "birthPlace", label: "Local do nascimento", aliases: ["local nascimento", "local do nascimento", "naturalidade"] },
  { key: "nationality", label: "País da nacionalidade", aliases: ["pais nacionalidade", "país da nacionalidade", "nacionalidade"] },
  { key: "maritalStatus", label: "Estado civil", aliases: ["estado civil"] },
  { key: "fatherName", label: "Pai", aliases: ["pai", "nome do pai"] },
  { key: "motherName", label: "Mãe", aliases: ["mae", "mãe", "nome da mae", "nome da mãe"] },
  { key: "color", label: "Cor", aliases: ["cor"] },
  { key: "sex", label: "Sexo", aliases: ["sexo"] },
  { key: "educationLevel", label: "Grau de instrução", aliases: ["grau de instrucao", "grau de instrução", "escolaridade"] },
  { key: "homePhone", label: "Telefone Residencial", aliases: ["telefone residencial"] },
  { key: "mobilePhone", label: "Telefone Celular", aliases: ["phone", "telefone", "celular", "telefone celular"] },
  { key: "disability", label: "Deficiência", aliases: ["deficiencia", "deficiência", "pcd"] },
  { key: "rg", label: "Cédula de Identidade", aliases: ["rg", "identidade", "cedula de identidade", "cédula de identidade"] },
  { key: "rgIssueDate", label: "Data de emissão", aliases: ["data emissao", "data de emissão", "emissao rg"] },
  { key: "rgIssuer", label: "Órgão/UF emissor", aliases: ["orgao emissor", "órgão emissor", "orgao uf emissor"] },
  { key: "voterTitle", label: "Título Eleitoral", aliases: ["titulo eleitoral", "título eleitoral"] },
  { key: "voterZone", label: "Zona", aliases: ["zona", "zona eleitoral"] },
  { key: "voterSection", label: "Seção", aliases: ["secao", "seção", "seção eleitoral"] },
  { key: "professionalCouncil", label: "Inscr. Órgão de Classe", aliases: ["inscr orgao de classe", "órgão de classe"] },
  { key: "ctpsNumber", label: "CTPS", aliases: ["ctps"] },
  { key: "ctpsSeries", label: "Série", aliases: ["serie", "série", "serie ctps"] },
  { key: "ctpsIssueDate", label: "Data de expedição da CTPS", aliases: ["data expedicao ctps", "data de expedição da ctps"] },
  { key: "ctpsUf", label: "UF CTPS", aliases: ["uf ctps"] },
  { key: "cpf", label: "CPF", aliases: ["cpf"] },
  { key: "driversLicense", label: "Cart. Nac. Habilitação", aliases: ["cnh", "cart nac habilitacao", "habilitação"] },
  { key: "employeeCategory", label: "Categoria", aliases: ["categoria"] },
  { key: "militaryDocument", label: "Doc. militar", aliases: ["doc militar", "documento militar"] },
  { key: "militaryCategory", label: "Categoria", aliases: ["categoria militar"] },
  { key: "position", label: "Cargo", aliases: ["position", "cargo"] },
  { key: "role", label: "Função", aliases: ["role", "função", "funcao"] },
  { key: "cbo", label: "C.B.O", aliases: ["cbo", "c.b.o"] },
  { key: "admissionDate", label: "Data de Admissão", aliases: ["admissiondate", "admissao", "admissão", "data de admissão"] },
  { key: "salary", label: "Salário", aliases: ["salario", "salário"] },
  { key: "salaryPeriod", label: "Por", aliases: ["salario por", "por"] },
  { key: "workHours", label: "Horário de Trabalho", aliases: ["horario de trabalho", "horário de trabalho"] },
  { key: "breakHours", label: "Horário de Intervalo", aliases: ["horario de intervalo", "intervalo"] },
  // Conta onde o salário é pago (não confundir com bankAccount/bankNumber, que são FGTS/PIS da ficha).
  { key: "paymentBank", label: "Banco", aliases: ["banco do salario", "banco do salário", "banco pagamento"] },
  { key: "paymentAgency", label: "Agência", aliases: ["agencia do salario", "agência do salário", "agencia pagamento"] },
  { key: "paymentAccount", label: "Conta", aliases: ["conta do salario", "conta do salário", "conta pagamento", "conta salario"] },
  { key: "paymentAccountType", label: "Tipo de conta", aliases: ["tipo de conta", "tipo da conta"] },
  { key: "paymentPixKey", label: "Chave PIX", aliases: ["chave pix", "pix"] },
  { key: "fgts", label: "FGTS", aliases: ["fgts"] },
  { key: "fgtsDate", label: "Opção em", aliases: ["fgts", "opcao fgts", "opção em"] },
  { key: "bankAccount", label: "Conta vinculada no banco", aliases: ["conta vinculada", "conta bancaria", "conta bancária"] },
  { key: "rectificationDate", label: "Data da Retificação", aliases: ["data da retificacao", "retificação"] },
  { key: "pisNumber", label: "PIS", aliases: ["pis", "sob nº", "sob n", "numero pis"] },
  { key: "pisRegisteredAt", label: "Cadastrado em", aliases: ["pis cadastrado em", "cadastrado em"] },
  { key: "bankDomicile", label: "Domicílio bancário", aliases: ["domicilio bancario", "domicílio bancário"] },
  { key: "bankNumber", label: "Nº banco", aliases: ["nº banco", "numero banco", "banco"] },
  { key: "bankAgencyCode", label: "Agência código", aliases: ["agencia codigo", "agência código", "agencia"] },
  { key: "bankAgencyAddress", label: "End. da agência", aliases: ["end da agencia", "endereço agência"] },
  { key: "salaryRoleChanges", label: "alterações de salário/cargo", aliases: ["alterações de salário", "alteracoes cargo"] },
  { key: "vacationHistory", label: "férias", aliases: ["férias", "ferias"] },
  { key: "annotations", label: "anotações", aliases: ["anotações", "anotacoes", "obs"] },
  { key: "workAccidents", label: "acidentes de trabalho", aliases: ["acidentes de trabalho", "doenças profissionais"] },
  { key: "termination", label: "rescisão", aliases: ["rescisão", "rescisao"] },
  { key: "resignationDate", label: "Data da saída", aliases: ["data da saida", "data de saída"] },
  { key: "noticeDate", label: "Data aviso ind.", aliases: ["data aviso", "aviso indenizado"] },
  { key: "projectionDate", label: "Data projeção", aliases: ["data projecao", "data projeção"] },
  { key: "terminationType", label: "Tipo do desligamento", aliases: ["tipo desligamento", "tipo do desligamento"] },
  { key: "unionContribution", label: "contribuição sindical", aliases: ["contribuição sindical", "contribuicao sindical"] },
  { key: "notes", label: "observações", aliases: ["observacoes", "observações", "obs"] },
  { key: "email", label: "E-mail", aliases: ["email", "e-mail"] },
  { key: "emergencyContact", label: "Contato de emergência", aliases: ["emergencycontact", "contato emergencia", "contato emergencial"] },
] as const;

type EmployeeImportField = typeof employeeImportFields[number]["key"];
type EmployeeImportMapping = Partial<Record<EmployeeImportField, string>>;

type EmployeeRegistrationSection = {
  title: string;
  subtitle?: string;
  fields: EmployeeImportField[];
};

const employeeRegistrationSections: EmployeeRegistrationSection[] = [
  { title: "REGISTRO DE EMPREGADO", fields: ["registration", "employeeNumber", "company", "companyDocument", "companyAddress"] },
  { title: "Empregado e beneficiários", fields: ["name", "residence", "beneficiaries"] },
  { title: "Dados pessoais e filiação", fields: ["birthDate", "birthPlace", "nationality", "maritalStatus", "fatherName", "motherName"] },
  { title: "Documentos e qualificação", fields: ["rg", "rgIssueDate", "rgIssuer", "voterTitle", "voterZone", "voterSection", "professionalCouncil", "ctpsNumber", "ctpsSeries", "ctpsIssueDate", "ctpsUf", "cpf", "driversLicense", "employeeCategory", "militaryDocument", "militaryCategory", "color", "sex", "educationLevel", "homePhone", "mobilePhone", "disability", "position", "role", "cbo"] },
  { title: "Admissão", fields: ["admissionDate", "salary", "salaryPeriod", "workHours", "breakHours"] },
  { title: "Conta de pagamento (salário)", subtitle: "Conta onde o salário cai. Aparece na Relação de pagamentos da Caixa de ferramentas.", fields: ["paymentBank", "paymentAgency", "paymentAccount", "paymentAccountType", "paymentPixKey"] },
  { title: "FGTS", fields: ["fgts", "fgtsDate", "bankAccount", "rectificationDate"] },
  { title: "Programa de Integração Social - PIS", fields: ["pisRegisteredAt", "pisNumber", "bankDomicile", "bankNumber", "bankAgencyCode", "bankAgencyAddress"] },
  { title: "Alterações de salário, cargo e/ou função", fields: ["salaryRoleChanges"] },
  { title: "Férias e observações", fields: ["vacationHistory", "annotations"] },
  { title: "Acidentes de trabalho, doenças ou doenças profissionais", fields: ["workAccidents"] },
  { title: "Rescisão de contrato de trabalho", fields: ["termination", "resignationDate", "noticeDate", "projectionDate", "terminationType"] },
  { title: "Contribuição sindical", fields: ["unionContribution"] },
  { title: "Observações e informações complementares", fields: ["notes", "email", "emergencyContact"] },
];

const paymentAccountTypes = ["Conta de pagamento", "Conta corrente", "Conta salário", "Poupança"];

const dateRegistrationFields = new Set<EmployeeImportField>([
  "birthDate",
  "rgIssueDate",
  "ctpsIssueDate",
  "admissionDate",
  "fgtsDate",
  "rectificationDate",
  "pisRegisteredAt",
  "resignationDate",
  "noticeDate",
  "projectionDate",
]);

const multilineRegistrationFields = new Set<EmployeeImportField>([
  "companyAddress",
  "residence",
  "beneficiaries",
  "salaryRoleChanges",
  "vacationHistory",
  "annotations",
  "workAccidents",
  "termination",
  "unionContribution",
  "notes",
]);

interface EmployeeImportRow {
  id: string;
  row: Record<string, string>;
  file?: File;
}


const emptyEmployee: EmployeeWizardForm = {
  employeeKind: "contract",
  companyId: "",
  groupId: "",
  departmentId: "",
  sectorId: "",
  subsectorId: "",
  teamId: "",
  isTeamLead: false,
  registration: "",
  name: "",
  cpf: "",
  phone: "",
  role: "",
  position: "",
  workSchedule: "Segunda a quinta, 07:15 às 16:49; sexta, 07:16 às 16:00",
  workScheduleDays: scheduleTemplate,
  weeklyHours: 42,
  salary: 0,
  admissionDate: todayISO(),
  status: "active",
  complement: emptyComplement,
  createLogin: false,
  username: "",
  password: "",
  permissionProfileId: "",
  diaristUseStructure: false,
  diaristDailyRate: 0,
  diaristBankDetails: "",
  diaristResponsible: "",
  diaristWorkplace: "",
  salaryPeriod: "mês",
  experienceDays: EXPERIENCE_DURATION_DAYS,
  experienceAlertDays: 7,
};

function normalizeKey(key: string) {
  return key
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function normalizeFilterValue(value?: string) {
  return String(value || "").trim().toLocaleLowerCase("pt-BR");
}

const emptyImportedStructureValues = new Set([
  "",
  "null",
  "undefined",
  "none",
  "nenhum",
  "nenhuma",
  "sem",
  "na",
  "naoinformado",
  "naoinformada",
  "indefinido",
  "indefinida",
  "adefinir",
  "semdepartamento",
  "semsetor",
  "semsubsetor",
]);

function normalizeOptionalStructureName(value?: string) {
  const text = String(value || "").trim();
  const normalized = normalizeKey(text);
  // Mudanca: valores importados como "null" agora viram vazio e nao criam setor/departamento falso.
  return emptyImportedStructureValues.has(normalized) ? "" : text;
}

function getImportedValue(row: Record<string, string>, field: EmployeeImportField, mapping: EmployeeImportMapping) {
  const mappedColumn = mapping[field];
  if (mappedColumn && row[mappedColumn] != null) return row[mappedColumn];

  const normalizedRow = Object.keys(row).reduce<Record<string, string>>((acc, key) => {
    acc[normalizeKey(key)] = row[key];
    return acc;
  }, {});

  const fieldConfig = employeeImportFields.find((item) => item.key === field);
  for (const candidate of fieldConfig?.aliases || []) {
    const normalized = normalizeKey(candidate);
    if (normalizedRow[normalized]) return normalizedRow[normalized];
  }

  return "";
}

function getRowMissingFields(row: Record<string, string>, mapping: EmployeeImportMapping) {
  const requiredFields: EmployeeImportField[] = ["company", "name"];
  return requiredFields.filter((field) => !getImportedValue(row, field, mapping).trim());
}

function toNumber(value: string) {
  const normalized = String(value || "")
    .replace(/[^0-9,.-]/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  const number = Number(normalized);
  return Number.isFinite(number) ? number : 0;
}

function registrationDataFromRow(row: Record<string, string>, mapping: EmployeeImportMapping) {
  return employeeImportFields.reduce<Record<string, string>>((acc, field) => {
    const value = getImportedValue(row, field.key, mapping).trim();
    if (value) acc[field.key] = value;
    return acc;
  }, {});
}

function minutes(value?: string) {
  if (!value) return 0;
  const [hour, minute] = value.split(":").map(Number);
  return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : 0;
}

function calculateWeeklyHours(days: WorkScheduleDay[]) {
  const totalMinutes = days.reduce((total, day) => {
    if (!day.enabled || !day.start || !day.end) return total;
    const breakMinutes = day.breakStart && day.breakEnd ? Math.max(0, minutes(day.breakEnd) - minutes(day.breakStart)) : 0;
    return total + Math.max(0, minutes(day.end) - minutes(day.start) - breakMinutes);
  }, 0);

  return Math.round((totalMinutes / 60) * 100) / 100;
}

function scheduleSummary(days: WorkScheduleDay[]) {
  const active = days.filter((day) => day.enabled);
  if (!active.length) return "";
  return active.map((day) => `${day.day}: ${day.start || "--:--"} às ${day.end || "--:--"}`).join(" | ");
}

function normalizedPermissionActions(actions: PermissionAction[] | undefined) {
  return Array.from(new Set(actions || [])).sort().join("|");
}

function permissionsMatchProfile(userPermissions: SystemPermission[], profile: PermissionProfile) {
  const expected = withInheritedScreens(profile.permissions);
  return systemScreens.every((screen) => (
    normalizedPermissionActions(storedScreenActions(userPermissions, screen.key))
    === normalizedPermissionActions(expected[screen.key as AppScreen])
  ));
}

function currentPermissionProfileId(
  login: SystemUser | undefined,
  permissions: SystemPermission[],
  profiles: PermissionProfile[],
) {
  if (!login) return "";

  if (login.permissionProfileId && profiles.some((profile) => profile.id === login.permissionProfileId)) {
    return login.permissionProfileId;
  }

  const userPermissions = permissions.filter((permission) => permission.userId === login.id);
  const matchingProfile = profiles.find((profile) => permissionsMatchProfile(userPermissions, profile));
  return matchingProfile?.id || "";
}


function parseBirthdayParts(value?: string) {
  const trimmed = String(value || "").trim();
  if (!trimmed) return null;

  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const brMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  const [, year = "", month = "", day = ""] = isoMatch
    ? isoMatch
    : brMatch
      ? ["", brMatch[3], brMatch[2], brMatch[1]]
      : [];

  const numericYear = Number(year);
  const numericMonth = Number(month);
  const numericDay = Number(day);
  if (
    !Number.isInteger(numericYear)
    || !Number.isInteger(numericMonth)
    || !Number.isInteger(numericDay)
    || numericMonth < 1
    || numericMonth > 12
    || numericDay < 1
    || numericDay > 31
  ) {
    return null;
  }

  const paddedMonth = String(numericMonth).padStart(2, "0");
  const paddedDay = String(numericDay).padStart(2, "0");
  const paddedYear = String(numericYear).padStart(4, "0");

  return {
    year: paddedYear,
    month: paddedMonth,
    day: paddedDay,
    iso: `${paddedYear}-${paddedMonth}-${paddedDay}`,
  };
}

function matchesBirthdayFilter(
  birthDate: string | undefined,
  mode: BirthdayFilterMode,
  month: string,
  year: string,
  fullDate: string,
) {
  if (mode === "month" && !month) return true;
  if (mode === "year" && !year) return true;
  if (mode === "full" && !fullDate) return true;

  const birthday = parseBirthdayParts(birthDate);
  if (!birthday) return false;
  const selectedMonth = month.length >= 7 ? month.slice(5, 7) : month;

  if (mode === "month") return birthday.month === selectedMonth;
  if (mode === "year") return birthday.year === year;
  return birthday.iso === fullDate;
}

function makeClientId(prefix: string) {
  const randomId = globalThis.crypto?.randomUUID?.();
  if (randomId) return `${prefix}-${randomId}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function groupUnitSelectionKey(type: CompanyGroupUnitType): keyof EmployeeGroupUnitSelection {
  if (type === "department") return "departmentUnitId";
  if (type === "sector") return "sectorUnitId";
  if (type === "subsector") return "subsectorUnitId";
  return "teamUnitId";
}

function employeeSourceId(employee: Partial<Employee>, type: CompanyGroupUnitType) {
  if (type === "department") return employee.departmentId || "";
  if (type === "sector") return employee.sectorId || "";
  if (type === "subsector") return employee.subsectorId || "";
  return employee.teamId || "";
}

function groupUnitExists(group: EmployeeFormGroup | undefined, unitId: string | undefined, type: CompanyGroupUnitType) {
  return Boolean(unitId && group?.units.some((unit) => unit.id === unitId && unit.type === type));
}

function inferGroupUnitId(group: EmployeeFormGroup | undefined, employee: Partial<Employee>, type: CompanyGroupUnitType) {
  const sourceId = employeeSourceId(employee, type);
  if (!group || !sourceId) return "";
  return group.units.find((unit) => unit.type === type && unit.links.some((link) => (
    link.companyId === employee.companyId && link.sourceId === sourceId
  )))?.id || "";
}

function rawEmployeeGroupUnitSelection(group: EmployeeFormGroup | undefined, employee: Partial<Employee> | undefined): EmployeeGroupUnitSelection {
  if (!group || !employee?.companyId) return { ...emptyGroupUnitSelection };
  const assignment = employee.id
    ? group.employeeAssignments.find((item) => item.employeeId === employee.id)
    : undefined;
  const unitIdFor = (type: CompanyGroupUnitType) => {
    const key = groupUnitSelectionKey(type);
    const explicit = assignment?.[key];
    return groupUnitExists(group, explicit, type) ? explicit || "" : inferGroupUnitId(group, employee, type);
  };

  return {
    departmentUnitId: unitIdFor("department"),
    sectorUnitId: unitIdFor("sector"),
    subsectorUnitId: unitIdFor("subsector"),
    teamUnitId: unitIdFor("team"),
  };
}

// Departamento (unidade) acima de uma unidade, subindo pelos pais — "" se
// a unidade não está ligada a nenhum departamento.
function departmentOfGroupUnit(group: EmployeeFormGroup, unitId: string) {
  const visited = new Set<string>();
  let current = group.units.find((unit) => unit.id === unitId);
  while (current && !visited.has(current.id)) {
    if (current.type === "department") return current.id;
    visited.add(current.id);
    const parentId = current.parentUnitId;
    current = parentId ? group.units.find((unit) => unit.id === parentId) : undefined;
  }
  return "";
}

// 19/11/2026: descarta setor/subsetor que pertence a OUTRO
// departamento/setor que não o escolhido (ex: Warlis em Suporte Operacional
// com o setor Oficina, que é do Administrativo — veio preenchido do cadastro
// antigo, o select de setores nem mostrava a opção e mesmo assim era salvo).
// Unidade sem pai conhecido fica como está (não dá pra saber se é de outro).
function employeeGroupUnitSelection(group: EmployeeFormGroup | undefined, employee: Partial<Employee> | undefined): EmployeeGroupUnitSelection {
  const selection = rawEmployeeGroupUnitSelection(group, employee);
  if (!group) return selection;
  const parentOf = (unitId: string) => group.units.find((unit) => unit.id === unitId)?.parentUnitId || "";
  const { departmentUnitId } = selection;
  let { sectorUnitId, subsectorUnitId } = selection;
  if (departmentUnitId && sectorUnitId) {
    const sectorDepartment = departmentOfGroupUnit(group, sectorUnitId);
    if (sectorDepartment && sectorDepartment !== departmentUnitId) sectorUnitId = "";
  }
  if (subsectorUnitId) {
    const subsectorParent = parentOf(subsectorUnitId);
    const subsectorDepartment = departmentOfGroupUnit(group, subsectorUnitId);
    if ((sectorUnitId && subsectorParent && subsectorParent !== sectorUnitId)
      || (!sectorUnitId && selection.sectorUnitId)
      || (departmentUnitId && subsectorDepartment && subsectorDepartment !== departmentUnitId)) subsectorUnitId = "";
  }
  // Equipe NÃO é descartada: é o que o ponto usa e, com departamento
  // divergente, não dá pra saber qual dos dois está errado (ex: Samuel
  // Pitombo, equipe Caixas da Produção com departamento Suporte Operacional)
  // — fica pro DP conferir.
  return { departmentUnitId, sectorUnitId, subsectorUnitId, teamUnitId: selection.teamUnitId };
}

function groupUnitSelectionWasCleaned(group: EmployeeFormGroup | undefined, employee: Partial<Employee> | undefined) {
  const raw = rawEmployeeGroupUnitSelection(group, employee);
  const clean = employeeGroupUnitSelection(group, employee);
  return (Object.keys(raw) as Array<keyof EmployeeGroupUnitSelection>).some((key) => raw[key] !== clean[key]);
}

function sourceIdForGroupUnit(group: EmployeeFormGroup | undefined, type: CompanyGroupUnitType, unitId: string, companyId: string) {
  const unit = group?.units.find((item) => item.id === unitId && item.type === type);
  return unit?.links.find((link) => link.companyId === companyId)?.sourceId || "";
}

function suggestUsername(name: string) {
  return createUsernameFromName(name);
}

export type EmployeeScreenKind = "contract" | "company";

export default function Employees({
  initialEmployeeId = "",
  initialModal,
  initialQuickDismissal,
  showTerminatedOnly = false,
  initialCompanyIds = [],
  employeeKind,
  initialNewHireRhId = "",
  onInitialNewHireRhHandled,
}: {
  initialEmployeeId?: string;
  initialModal?: "deactivate";
  initialQuickDismissal?: "quick" | "warning";
  showTerminatedOnly?: boolean;
  initialCompanyIds?: string[];
  employeeKind?: EmployeeScreenKind;
  // "Novos contratados" (topo): abre o cadastro CLT preenchido com o que veio do RH.
  initialNewHireRhId?: string;
  onInitialNewHireRhHandled?: () => void;
}) {
  const data = useDomainData();
  const employeeSource = useMemo(() => {
    if (showTerminatedOnly) {
      // Demitidos incluem: coleção dismissedEmployees + todos com status="terminated" na employees.
      // A mesma pessoa costuma estar nas duas (mesmo id) → mostra uma vez só, preferindo a versão da employees.
      const terminated = data.employees.filter((employee) => isEmployeeTerminated(employee));
      const terminatedIds = new Set(terminated.map((employee) => employee.id));
      return [
        ...terminated,
        ...data.dismissedEmployees.filter((employee) => !terminatedIds.has(employee.id)),
      ];
    }
    // A tela de Funcionários deve exibir ativos e inativos.
    // Somente desligados/terminados ficam na aba Demitidos.
    return data.employees.filter((employee) => !isEmployeeTerminated(employee));
  }, [data.dismissedEmployees, data.employees, showTerminatedOnly]);
  const scopedEmployeeSource = useMemo(
    () => employeeKind
      ? employeeSource.filter((employee) => employeeKindOf(employee) === employeeKind)
      : employeeSource,
    [employeeKind, employeeSource],
  );
  const { can, user } = useAuth();
  const canCreateEmployees = can("employees", "create");
  const canEditEmployees = can("employees", "edit");
  const [importarContasOpen, setImportarContasOpen] = useState(false);
  const canDeleteEmployees = can("employees", "delete");
  const canManageEmployeeScreen = can("employees", "manage");
  const undoTimer = useRef<number | undefined>(undefined);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [employeeImportOpen, setEmployeeImportOpen] = useState(false);
  const [employeeImportRows, setEmployeeImportRows] = useState<EmployeeImportRow[]>([]);
  const [employeeImportFileName, setEmployeeImportFileName] = useState("");
  const [registrationPdfFile, setRegistrationPdfFile] = useState<File | null>(null);
  const [isImportDragActive, setImportDragActive] = useState(false);
  const [employeeImportMapping, setEmployeeImportMapping] = useState<EmployeeImportMapping>({});
  const [employeeImportReport, setEmployeeImportReport] = useState<Array<{ index: number; status: string; message: string }>>([]);
  const [employeeImporting, setEmployeeImporting] = useState(false);
  const [pdfImporting, setPdfImporting] = useState(false);
  const [wizardSaving, setWizardSaving] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const [confirmingAction, setConfirmingAction] = useState(false);
  const [confirmState, setConfirmState] = useState<{ title: string; description: string; confirmLabel: string; impact?: DeleteImpact; onConfirm: () => Promise<void> } | null>(null);
  const [formError, setFormError] = useState("");
  const [undoState, setUndoState] = useState<UndoState>(null);
  const [step, setStep] = useState(1);
  const [draftId, setDraftId] = useState<string | undefined>();
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | undefined>();
  const [promotionMode, setPromotionMode] = useState(false);
  const [form, setForm] = useState<EmployeeWizardForm>(emptyEmployee);
  const [groupUnitSelection, setGroupUnitSelection] = useState<EmployeeGroupUnitSelection>(emptyGroupUnitSelection);
  const initialEmployeeFilters = {
    companyIds: [] as string[],
    departmentIds: [] as string[],
    sectorIds: [] as string[],
    subsectorIds: [] as string[],
    teamIds: [] as string[],
    roleValues: [] as string[],
    employeeIds: [] as string[],
    cpfValues: [] as string[],
    usernameValues: [] as string[],
    statuses: [] as string[],
    terminationModes: [] as string[],
    employeeKinds: [] as EmployeeKind[],
    birthdayMode: "month" as BirthdayFilterMode,
    birthdayMonth: "",
    birthdayYear: "",
    birthdayDate: "",
    search: "",
  };
  const [filters, setFilters] = useState(() => ({ ...initialEmployeeFilters, companyIds: initialCompanyIds }));

  useEffect(() => {
    if (!initialCompanyIds.length) return;
    setFilters((current) => ({ ...current, companyIds: initialCompanyIds }));
  }, [initialCompanyIds]);
  const [sensitiveDataVisible, setSensitiveDataVisible] = useState(false);
  const [sensitivePasswordModalOpen, setSensitivePasswordModalOpen] = useState(false);
  const [sensitivePassword, setSensitivePassword] = useState("");
  const [sensitivePasswordError, setSensitivePasswordError] = useState("");
  const [sensitivePasswordChecking, setSensitivePasswordChecking] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportPassword, setExportPassword] = useState("");
  const [exportPasswordError, setExportPasswordError] = useState("");
  const [exportChecking, setExportChecking] = useState(false);
  const [deactivationEmployee, setDeactivationEmployee] = useState<Employee | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const automaticGroupSyncRef = useRef(false);
  // Fatia 2 (19/11/2026): se a pessoa NÃO mexeu em empresa/departamento/
  // setor/subsetor/equipe na ficha, salvar não pode apagar o cadastro antigo
  // (ver employeeStructureForSave).
  const structureTouchedRef = useRef(false);
  const noticeTerminationSyncRef = useRef(false);
  const pageSize = 10;

  const storedCompanyGroups = useMemo<EmployeeFormGroup[]>(() => data.companyGroups.map((group) => {
    const companyIds = data.companyGroupCompanies
      .filter((item) => item.groupId === group.id)
      .map((item) => item.companyId);
    const units = data.companyGroupUnits
      .filter((item) => item.groupId === group.id && item.active !== false)
      .map<EmployeeFormGroupUnit>((unit) => ({
        id: unit.id,
        name: unit.name,
        type: unit.type,
        parentUnitId: unit.parentUnitId || "",
        active: unit.active,
        links: data.companyGroupUnitLinks
          .filter((link) => link.groupId === group.id && link.groupUnitId === unit.id)
          .map((link) => ({
            companyId: link.companyId,
            sourceId: link.sourceId,
            sourceType: link.sourceType,
          })),
      }));

    return {
      id: group.id,
      name: group.name,
      active: group.active,
      companyIds,
      units: resolveTeamHierarchy(units, data.sectors, data.subsectors),
      employeeAssignments: data.companyGroupEmployeeAssignments.filter((item) => item.groupId === group.id),
    };
  }), [
    data.companyGroups,
    data.companyGroupCompanies,
    data.companyGroupUnits,
    data.companyGroupUnitLinks,
    data.companyGroupEmployeeAssignments,
    data.sectors,
    data.subsectors,
  ]);

  useEffect(() => {
    return;
    if (data.loading || !data.companies.length || automaticGroupSyncRef.current) return;
    if (window.localStorage.getItem("companies.company-groups.v1") && data.companyGroups.length === 0) return;
    const assignedCompanyIds = new Set(data.companyGroupCompanies.map((item) => item.companyId));
    const missingCompanies = data.companies.filter((company) => !assignedCompanyIds.has(company.id));
    if (!missingCompanies.length) return;

    automaticGroupSyncRef.current = true;
    void (async () => {
      // Processa um grupo por vez: evita várias gravações concorrentes usando
      // snapshots antigos e impede repetição do efeito enquanto a sincronização roda.
      for (const company of missingCompanies) {
        const now = new Date().toISOString();
        await data.saveCompanyGroupGraph({
          group: {
            id: `group-company-${company.id}`,
            name: company.name ? `Grupo ${company.name}` : "Grupo da empresa",
            active: true,
            autoSyncStructure: true,
            divergenceMode: "keep_existing",
            divergenceSourceCompanyId: "",
            divergenceTypes: [],
            createdAt: now,
            updatedAt: now,
          },
          companyIds: [company.id],
          units: [],
          employeeAssignments: data.employees
            .filter((employee) => employee.companyId === company.id)
            .map((employee) => ({
              employeeId: employee.id,
              departmentUnitId: "",
              sectorUnitId: "",
              subsectorUnitId: "",
              teamUnitId: "",
              createdAt: now,
              updatedAt: now,
            })),
          leadershipAssignments: [],
        });
      }
    })()
      .catch((error) => console.error("Não foi possível criar os grupos obrigatórios das empresas.", error))
      .finally(() => {
        automaticGroupSyncRef.current = false;
      });
  }, [data, data.loading, data.companies, data.companyGroups.length, data.companyGroupCompanies, data.employees, data.saveCompanyGroupGraph]);

  const companyById = useMemo(() => new Map(data.companies.map((company) => [company.id, company])), [data.companies]);
  const teamById = useMemo(() => new Map(data.teams.map((team) => [team.id, team])), [data.teams]);
  const storedGroupById = useMemo(() => new Map(storedCompanyGroups.map((group) => [group.id, group])), [storedCompanyGroups]);
  const primaryStructureGroup = useMemo(
    () => primaryCompanyGroup(data.companyGroups, data.companyGroupCompanies),
    [data.companyGroups, data.companyGroupCompanies],
  );
  const domainGroupForCompany = useCallback((companyId: string) => (
    resolveCompanyGroupForCompany(companyId, data.companyGroups, data.companyGroupCompanies)
      || primaryStructureGroup
  ), [data.companyGroupCompanies, data.companyGroups, primaryStructureGroup]);
  const groupForCompany = useCallback((companyId: string) => {
    const group = domainGroupForCompany(companyId);
    if (!group) return undefined;
    return storedGroupById.get(group.id) || {
      id: group.id,
      name: group.name,
      active: group.active,
      companyIds: data.companyGroupCompanies.filter((item) => item.groupId === group.id).map((item) => item.companyId),
      units: [],
      employeeAssignments: [],
    };
  }, [data.companyGroupCompanies, domainGroupForCompany, storedGroupById]);
  const selectedDomainGroup = form.companyId ? domainGroupForCompany(form.companyId) : primaryStructureGroup;
  const selectedFormGroup = selectedDomainGroup ? groupForCompany(form.companyId || "") || storedGroupById.get(selectedDomainGroup.id) : undefined;
  const selectedStructureScope = useMemo(
    () => structureScopePayload(selectedDomainGroup, data.companyGroupCompanies, data.companies),
    [data.companies, data.companyGroupCompanies, selectedDomainGroup],
  );
  const selectedFormUsesGroupStructure = Boolean(selectedFormGroup?.units.length);
  const structureFieldsDisabled = form.employeeKind === "diarist" && !form.diaristUseStructure;

  function groupUnitNameForEmployee(employee: Employee, type: CompanyGroupUnitType) {
    const group = groupForCompany(employee.companyId);
    if (!group?.units.length) return "";
    const selection = employeeGroupUnitSelection(group, employee);
    const unitId = selection[groupUnitSelectionKey(type)];
    return group.units.find((unit) => unit.id === unitId && unit.type === type)?.name || "";
  }

  // Fonte única da estrutura na tela (19/11/2026): lista, exportação e
  // filtros mostram o MESMO que o Editar funcionário, o ponto e os outros
  // sistemas usam — a Estrutura da Empresa (companyGroupEmployeeAssignments).
  // O cadastro antigo (departments/sectors/subsectors/teams via
  // employee.departmentId etc.) só aparece quando a estrutura está vazia, e
  // marcado, pra o DP saber que precisa acertar a ficha. Antes a lista e os
  // filtros de departamento/setor liam o cadastro antigo primeiro (ex: lista
  // "Reparos", ficha "Reparo 1").
  function legacyStructureName(employee: Employee, type: CompanyGroupUnitType) {
    const id = employeeSourceId(employee, type);
    if (!id) return "";
    const source = type === "department" ? data.departments : type === "sector" ? data.sectors : type === "subsector" ? data.subsectors : data.teams;
    return source.find((item) => item.id === id)?.name || "";
  }

  function structureNameForEmployee(employee: Employee, type: CompanyGroupUnitType) {
    const current = groupUnitNameForEmployee(employee, type);
    if (current) return current;
    const legacy = legacyStructureName(employee, type);
    return legacy ? `${legacy} (cadastro antigo)` : "";
  }

  const employeeTeamFilterOption = useCallback((employee: Employee) => {
    const group = groupForCompany(employee.companyId);
    if (group?.units.length) {
      const selection = employeeGroupUnitSelection(group, employee);
      const unitId = selection.teamUnitId;
      const unit = group.units.find((item) => item.id === unitId && item.type === "team");
      if (unit) {
        const parentName = group.units.find((item) => item.id === unit.parentUnitId)?.name;
        return {
          value: `group:${group.id}:${unit.id}`,
          label: [unit.name, parentName, group.name].filter(Boolean).join(" · "),
        };
      }
    }

    const team = employee.teamId ? teamById.get(employee.teamId) : undefined;
    if (!team) return null;
    const company = companyById.get(team.companyId || employee.companyId);
    return {
      value: `team:${team.id}`,
      label: `${company?.name ? `${team.name} · ${company.name}` : team.name} (cadastro antigo)`,
    };
  }, [companyById, groupForCompany, teamById]);

  const selectedDepartmentId = selectedFormUsesGroupStructure ? groupUnitSelection.departmentUnitId : form.departmentId || "";
  const selectedSectorId = selectedFormUsesGroupStructure ? groupUnitSelection.sectorUnitId : form.sectorId || "";
  const departmentSelectValue = selectedFormUsesGroupStructure ? groupUnitSelection.departmentUnitId : form.departmentId || "";
  const sectorSelectValue = selectedFormUsesGroupStructure ? groupUnitSelection.sectorUnitId : form.sectorId || "";
  const subsectorSelectValue = selectedFormUsesGroupStructure ? groupUnitSelection.subsectorUnitId : form.subsectorId || "";
  const teamSelectValue = selectedFormUsesGroupStructure ? groupUnitSelection.teamUnitId : form.teamId || "";
  const selectedTeamOwnerId = selectedFormUsesGroupStructure
    ? data.companyGroupUnits.find(unit => unit.id === teamSelectValue && unit.active !== false)?.coordinatorEmployeeId
    : undefined;
  const selectedTeamOwner = data.employees.find(employee => employee.id === selectedTeamOwnerId);

  const departments = selectedFormUsesGroupStructure ? selectedFormGroup!.units.filter((unit) => unit.type === "department") : structureItemsForGroup(data.departments, selectedDomainGroup, data.companyGroupCompanies, data.companies);
  const sectors = selectedFormUsesGroupStructure ? selectedFormGroup!.units.filter((unit) => unit.type === "sector" && Boolean(selectedDepartmentId) && unit.parentUnitId === selectedDepartmentId) : structureItemsForGroup(data.sectors, selectedDomainGroup, data.companyGroupCompanies, data.companies)
    .filter((item) => !form.departmentId || item.departmentId === form.departmentId);
  const subsectors = selectedFormUsesGroupStructure ? selectedFormGroup!.units.filter((unit) => unit.type === "subsector" && Boolean(selectedSectorId) && unit.parentUnitId === selectedSectorId) : structureItemsForGroup(data.subsectors, selectedDomainGroup, data.companyGroupCompanies, data.companies)
    .filter((item) => !form.sectorId || item.sectorId === form.sectorId);
  const teams = selectedFormUsesGroupStructure ? teamsForDepartment(selectedFormGroup!.units, selectedDepartmentId) : structureItemsForGroup(data.teams, selectedDomainGroup, data.companyGroupCompanies, data.companies).filter(team => Boolean(selectedDepartmentId) && team.departmentId === selectedDepartmentId);

  function handleCompanyChange(companyId: string) {
    structureTouchedRef.current = true;
    const group = domainGroupForCompany(companyId);
    setGroupUnitSelection({ ...emptyGroupUnitSelection });
    setForm({ ...form, companyId, groupId: group?.id || "", departmentId: "", sectorId: "", subsectorId: "", teamId: "", isTeamLead: false });
  }

  function handleDepartmentChange(departmentId: string) {
    structureTouchedRef.current = true;
    if (selectedFormUsesGroupStructure) {
      setGroupUnitSelection((current) => ({ ...current, departmentUnitId: departmentId, sectorUnitId: "", subsectorUnitId: "", teamUnitId: "" }));
      setForm((current) => ({ ...current, isTeamLead: false }));
      return;
    }
    setForm({ ...form, departmentId, sectorId: "", subsectorId: "" });
  }

  function handleSectorChange(sectorId: string) {
    structureTouchedRef.current = true;
    if (selectedFormUsesGroupStructure) {
      setGroupUnitSelection((current) => ({ ...current, sectorUnitId: sectorId, subsectorUnitId: "", teamUnitId: "" }));
      setForm((current) => ({ ...current, isTeamLead: false }));
      return;
    }
    setForm({ ...form, sectorId, subsectorId: "" });
  }

  function handleSubsectorChange(subsectorId: string) {
    structureTouchedRef.current = true;
    if (selectedFormUsesGroupStructure) {
      setGroupUnitSelection((current) => ({ ...current, subsectorUnitId: subsectorId, teamUnitId: "" }));
      setForm((current) => ({ ...current, isTeamLead: false }));
      return;
    }
    setForm({ ...form, subsectorId });
  }

  function handleTeamChange(teamId: string) {
    structureTouchedRef.current = true;
    if (selectedFormUsesGroupStructure) {
      setGroupUnitSelection((current) => ({ ...current, teamUnitId: teamId }));
      setForm({ ...form, isTeamLead: Boolean(editingEmployeeId && data.companyGroupUnits.find(unit => unit.id === teamId)?.coordinatorEmployeeId === editingEmployeeId) });
      return;
    }
    setForm({ ...form, teamId, isTeamLead: teamId ? Boolean(form.isTeamLead) : false });
  }

  // Filtros Departamentos/Setores/Subsetores pela Estrutura da Empresa
  // (19/11/2026) — antes usavam o cadastro antigo e não batiam com a ficha.
  // Com empresa filtrada, só os grupos dessas empresas.
  const structureFilterUnits = useMemo(() => {
    const groups = storedCompanyGroups.filter((group) => group.units.length && (
      !filters.companyIds.length || group.companyIds.some((companyId) => filters.companyIds.includes(companyId))
    ));
    const showGroupName = groups.length > 1;
    return groups.flatMap((group) => group.units.map((unit) => ({
      id: unit.id,
      type: unit.type,
      parentUnitId: unit.parentUnitId || "",
      label: showGroupName ? `${unit.name} · ${group.name}` : unit.name,
    })));
  }, [storedCompanyGroups, filters.companyIds]);

  const structureFilterOptions = useCallback((type: CompanyGroupUnitType, parentIds: string[]) => structureFilterUnits
    .filter((unit) => unit.type === type && (!parentIds.length || parentIds.includes(unit.parentUnitId)))
    .map((unit) => ({ value: unit.id, label: unit.label }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR")), [structureFilterUnits]);

  const employeeOptions = useMemo(() => (
    scopedEmployeeSource.map((item) => ({ value: item.id, label: item.name }))
  ), [scopedEmployeeSource]);

  const teamOptions = useMemo(() => {
    const options = new Map<string, { value: string; label: string }>();
    scopedEmployeeSource.forEach((employee) => {
      const option = employeeTeamFilterOption(employee);
      if (option && !options.has(option.value)) options.set(option.value, option);
    });
    return Array.from(options.values());
  }, [scopedEmployeeSource, employeeTeamFilterOption]);

  const roleOptions = useMemo(() => {
    const options = new Map<string, { value: string; label: string }>();
    scopedEmployeeSource.forEach((employee) => {
      const label = employee.role?.trim();
      if (!label) return;
      const value = normalizeFilterValue(label);
      if (!options.has(value)) options.set(value, { value, label });
    });
    return Array.from(options.values());
  }, [scopedEmployeeSource]);

  const cpfOptions = useMemo(() => (
    Array.from(new Set(scopedEmployeeSource.map((item) => item.cpf?.trim() || ""))).filter(Boolean).map((cpf) => ({ value: cpf, label: cpf }))
  ), [scopedEmployeeSource]);

  const systemUserByEmployeeId = useMemo(() => new Map(
    data.systemUsers.filter((systemUser) => systemUser.employeeId).map((systemUser) => [systemUser.employeeId as string, systemUser]),
  ), [data.systemUsers]);
  const editingLogin = editingEmployeeId ? systemUserByEmployeeId.get(editingEmployeeId) : undefined;

  const usernameOptions = useMemo(() => data.systemUsers
    .map((systemUser) => ({ value: systemUser.username, label: systemUser.username }))
    .sort((left, right) => left.label.localeCompare(right.label, "pt-BR")), [data.systemUsers]);

  const birthdayYearOptions = useMemo(() => {
    const years = new Set<string>();
    scopedEmployeeSource.forEach((employee) => {
      const year = parseBirthdayParts(employee.registrationData?.birthDate)?.year;
      if (year) years.add(year);
    });
    return Array.from(years)
      .sort((left, right) => right.localeCompare(left))
      .map((year) => ({ value: year, label: year }));
  }, [scopedEmployeeSource]);

  function getEmployeeProcessBadge(employee: Employee) {
    const registrationData = employee.registrationData || {};
    const today = todayISO();
    const noticeStartDate = registrationData.noticeStartDate || "";
    const noticeEndDate = registrationData.noticeEndDate || registrationData.noticeDate || "";
    if (isEmployeeTerminated(employee, today)) return null;
    if (registrationData.terminationMode && terminationModes[registrationData.terminationMode as keyof typeof terminationModes]) {
      return { label: terminationModes[registrationData.terminationMode as keyof typeof terminationModes], tone: "warning" };
    }
    if (noticeStartDate && noticeEndDate && today >= noticeStartDate && today < noticeEndDate) {
      return { label: "Aviso prévio", tone: "warning" };
    }
    if (isInExperience(employee, today)) {
      return { label: "Contrato de experiência", tone: "experience" };
    }
    return null;
  }

  function getEmployeeDisplayStatus(employee: Employee) {
    const today = todayISO();
    if (isEmployeeTerminated(employee, today)) return "terminated";
    const noticeStartDate = employee.registrationData?.noticeStartDate || "";
    const noticeEndDate = employee.registrationData?.noticeEndDate || employee.registrationData?.noticeDate || "";
    if (noticeStartDate && noticeEndDate && today >= noticeStartDate && today < noticeEndDate) return "notice";
    return employee.status;
  }

  function employeeStatusScheduleText(employee: Employee) {
    const registrationData = employee.registrationData || {};
    const today = todayISO();
    const deactivationDate =
      registrationData.scheduledDeactivationDate ||
      registrationData.deactivationEffectiveDate ||
      "";
    const noticeEndDate = registrationData.noticeEndDate || registrationData.noticeDate || "";
    if (
      employee.status !== "terminated" &&
      deactivationDate &&
      today < deactivationDate &&
      deactivationDate !== noticeEndDate
    ) {
      return `Sai do ponto em: ${formatDate(deactivationDate)}`;
    }

    return "";
  }

  const filteredEmployees = useMemo(() => scopedEmployeeSource.filter((employee) => {
    const login = systemUserByEmployeeId.get(employee.id);
    const teamOption = employeeTeamFilterOption(employee);
    const structure = employeeGroupUnitSelection(groupForCompany(employee.companyId), employee);
    const search = `${employee.name} ${employee.registration} ${employee.cpf} ${employee.role} ${employee.position} ${teamOption?.label || ""} ${login?.username || ""}`.toLowerCase();
    const displayStatus = getEmployeeDisplayStatus(employee);
    const employeeKind = employeeKindOf(employee);
    return (
      (!filters.companyIds.length || filters.companyIds.includes(employee.companyId))
      && (!filters.departmentIds.length || filters.departmentIds.includes(structure.departmentUnitId))
      && (!filters.sectorIds.length || filters.sectorIds.includes(structure.sectorUnitId))
      && (!filters.subsectorIds.length || filters.subsectorIds.includes(structure.subsectorUnitId))
      && (!filters.teamIds.length || filters.teamIds.includes(teamOption?.value || ""))
      && (!filters.roleValues.length || filters.roleValues.includes(normalizeFilterValue(employee.role)))
      && (!filters.employeeIds.length || filters.employeeIds.includes(employee.id))
      && (!filters.cpfValues.length || filters.cpfValues.includes(employee.cpf?.trim() || ""))
      && (!filters.usernameValues.length || filters.usernameValues.includes(login?.username || ""))
      && (!filters.statuses.length || filters.statuses.includes(displayStatus))
      && (!filters.terminationModes?.length || filters.terminationModes.includes(getEmployeeProcessBadge(employee)?.label || ""))
      && (!filters.employeeKinds.length || filters.employeeKinds.includes(employeeKind))
      && matchesBirthdayFilter(
        employee.registrationData?.birthDate,
        filters.birthdayMode,
        filters.birthdayMonth,
        filters.birthdayYear,
        filters.birthdayDate,
      )
      && (!filters.search || search.includes(filters.search.toLowerCase()))
    );
  }).sort((left, right) => Number(isEmployeeTerminated(left)) - Number(isEmployeeTerminated(right))), [scopedEmployeeSource, employeeTeamFilterOption, groupForCompany, filters, systemUserByEmployeeId, showTerminatedOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const paginatedEmployees = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [currentPage, filteredEmployees]);
  const pageStart = filteredEmployees.length ? (currentPage - 1) * pageSize + 1 : 0;
  const pageEnd = Math.min(currentPage * pageSize, filteredEmployees.length);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  useEffect(() => {
    if (!initialEmployeeId || !data.employees.length) return;
    const target = data.employees.find((employee) => employee.id === initialEmployeeId && (!employeeKind || employeeKindOf(employee) === employeeKind));
    if (!target || target.registrationData?.dismissalApprovedAt) return;
    if (initialModal === "deactivate") {
      setDeactivationEmployee(target);
    }
  }, [data.employees, employeeKind, initialEmployeeId, initialModal]);

  useEffect(() => {
    if (!initialNewHireRhId || !data.companies.length) return;
    let cancelled = false;
    loadNewHireRh(initialNewHireRhId)
      .then((hire) => {
        if (cancelled) return;
        if (hire?.status === "pendente") startDraft(newHireRhEmployeeDraft(hire));
        else avisar(hire ? { tipo: "info", titulo: `${hire.nome} já foi cadastrado.` } : { tipo: "erro", titulo: "Contratação do RH não encontrada.", texto: "Ela pode ter sido apagada no RH." });
      })
      .catch(() => {
        if (!cancelled) avisar({ tipo: "erro", titulo: "A contratação do RH não abriu.", texto: "Tente de novo." });
      })
      .finally(() => {
        if (!cancelled) onInitialNewHireRhHandled?.();
      });
    return () => { cancelled = true; };
    // startDraft lê o estado atual do componente; reabrir só quando chega outro id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialNewHireRhId, data.companies.length]);

  useEffect(() => {
    if (!wizardOpen || !editingEmployeeId || !selectedFormUsesGroupStructure || !selectedFormGroup) return;
    const employee = data.employees.find((item) => item.id === editingEmployeeId);
    if (!employee) return;

    const inferred = employeeGroupUnitSelection(selectedFormGroup, employee);
    setGroupUnitSelection((current) => {
      const next = { ...current };
      let changed = false;
      const keepValidOrReplace = (key: keyof EmployeeGroupUnitSelection, type: CompanyGroupUnitType) => {
        if (groupUnitExists(selectedFormGroup, current[key], type)) return;
        if (current[key] === inferred[key]) return;
        next[key] = inferred[key];
        changed = true;
      };

      keepValidOrReplace("departmentUnitId", "department");
      keepValidOrReplace("sectorUnitId", "sector");
      keepValidOrReplace("subsectorUnitId", "subsector");
      keepValidOrReplace("teamUnitId", "team");
      return changed ? next : current;
    });
  }, [wizardOpen, editingEmployeeId, selectedFormUsesGroupStructure, selectedFormGroup, data.employees]);

  useEffect(() => {
    if (!SCREEN_WRITE_EFFECTS_ENABLED) return;
    if (noticeTerminationSyncRef.current) return;
    const today = todayISO();
    const dueDeactivations = data.employees.filter((employee) => {
      const deactivationDate =
        employee.registrationData?.scheduledDeactivationDate ||
        employee.registrationData?.deactivationEffectiveDate ||
        employee.registrationData?.noticeEndDate ||
        employee.registrationData?.noticeDate ||
        "";
      return employee.status !== "terminated" && Boolean(deactivationDate) && deactivationDate <= today;
    });
    if (!dueDeactivations.length) return;

    noticeTerminationSyncRef.current = true;
    void (async () => {
      for (const employee of dueDeactivations) {
        await data.upsertEmployee({
          ...employee,
          status: "terminated",
          registrationData: {
            ...(employee.registrationData || {}),
            noticeCompletedDate: today,
            deactivationCompletedDate: today,
            noticeDate: "",
          },
          updatedAt: new Date().toISOString(),
        });
      }

    })()
      .catch((error) => console.error("Não foi possível concluir automaticamente os avisos vencidos.", error))
      .finally(() => {
        noticeTerminationSyncRef.current = false;
      });
  }, [data.employees, data.upsertEmployee]);
  const hasActiveFilters = Boolean(
    filters.companyIds.length
    || filters.departmentIds.length
    || filters.sectorIds.length
    || filters.subsectorIds.length
    || filters.teamIds.length
    || filters.roleValues.length
    || filters.employeeIds.length
    || filters.cpfValues.length
    || filters.usernameValues.length
    || filters.statuses.length
    || filters.terminationModes.length
    || filters.employeeKinds.length
    || filters.birthdayMonth
    || filters.birthdayYear
    || filters.birthdayDate
    || filters.search,
  );
  // Quantos filtros estão ligados (aparece no botão Limpar filtros).
  const activeFilterCount = [
    filters.companyIds.length, filters.departmentIds.length, filters.sectorIds.length, filters.subsectorIds.length,
    filters.teamIds.length, filters.roleValues.length, filters.employeeIds.length, filters.cpfValues.length,
    filters.usernameValues.length, filters.statuses.length, filters.terminationModes.length, filters.employeeKinds.length,
    filters.birthdayMonth || filters.birthdayYear || filters.birthdayDate, filters.search.trim(),
  ].filter(Boolean).length;

  // Senha de quem está logado, conferida no servidor (05/11/2026, F3).
  async function validateCurrentUserPassword(password: string) {
    if (!password) return false;
    try {
      return await conferirSenhaServidor(password);
    } catch (error) {
      console.error("Falha ao conferir a senha.", error);
      return false;
    }
  }


  async function exportFilteredEmployeesToExcel(includeSalary: boolean) {
    if (!filteredEmployees.length) {
      avisar({ tipo: "info", titulo: "Nada para exportar.", texto: "Nenhum funcionário nesses filtros." });
      return;
    }

    const rows = filteredEmployees.map((employee) => {
      const company = data.companies.find((item) => item.id === employee.companyId);
      const login = data.systemUsers.find((systemUser) => systemUser.employeeId === employee.id);

      return {
        "Funcionário": employee.name || "",
        "Matrícula": employee.registration || "",
        "Usuário/Login": login?.username || "",
        "CPF": employee.cpf || "",
        "Telefone": employee.phone || "",
        "Empresa": company?.name || "",
        "Departamento": structureNameForEmployee(employee, "department"),
        "Setor": structureNameForEmployee(employee, "sector"),
        "Subsetor": structureNameForEmployee(employee, "subsector"),
        "Equipe": structureNameForEmployee(employee, "team"),
        "Encarregado": employee.isTeamLead ? "Sim" : "Não",
        "Função": employee.role || "",
        "Cargo": employee.position || "",
        "Jornada": employee.workSchedule || "",
        "Carga semanal": Number(employee.weeklyHours || 0),
        ...(includeSalary ? { "Salário": Number(employee.salary || 0) } : {}),
        "Admissão": employee.admissionDate || "",
        "Situação": labelStatus(employee.status),
        "E-mail": employee.complement?.email || "",
        "Contato de emergência": employee.complement?.emergencyContact || "",
        "Observações": employee.complement?.notes || "",
        "Tipo de contrato": employeeKindLabels[employeeKindOf(employee)],
      };
    });

    const XLSX = await import("xlsx");
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(rows);

    worksheet["!cols"] = [
      { wch: 28 },
      { wch: 16 },
      { wch: 18 },
      { wch: 16 },
      { wch: 18 },
      { wch: 28 },
      { wch: 24 },
      { wch: 24 },
      { wch: 24 },
      { wch: 22 },
      { wch: 14 },
      { wch: 24 },
      { wch: 24 },
      { wch: 34 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 28 },
      { wch: 26 },
      { wch: 40 },
      { wch: 24 },
    ];

    XLSX.utils.book_append_sheet(workbook, worksheet, "Funcionários");

    const date = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `funcionarios_filtrados_${date}.xlsx`);
  }

  const employeeRegistrationTemplate = new URL("../../../assets/Modelos/ficha_registro_modelo_em_branco_corrigido_final.pdf", import.meta.url).href;

  function closeSensitivePasswordModal() {
    if (sensitivePasswordChecking) return;
    setSensitivePasswordModalOpen(false);
    setSensitivePassword("");
    setSensitivePasswordError("");
  }

  function openExportModal() {
    if (!filteredEmployees.length) return;
    setExportModalOpen(true);
    setExportPassword("");
    setExportPasswordError("");
  }

  function closeExportModal() {
    if (exportChecking) return;
    setExportModalOpen(false);
    setExportPassword("");
    setExportPasswordError("");
  }

  async function exportWithoutSalary() {
    await exportFilteredEmployeesToExcel(false);
    closeExportModal();
  }

  async function submitExportWithSalary(event: FormEvent) {
    event.preventDefault();
    if (exportChecking) return;

    setExportChecking(true);
    try {
      const passwordMatches = await validateCurrentUserPassword(exportPassword);

      if (!canManageEmployeeScreen || !passwordMatches) {
        setExportPasswordError("Senha inválida.");
        return;
      }

      await exportFilteredEmployeesToExcel(true);
      setExportModalOpen(false);
      setExportPassword("");
      setExportPasswordError("");
    } finally {
      setExportChecking(false);
    }
  }

  function toggleSensitiveData() {
    if (sensitiveDataVisible) {
      setSensitiveDataVisible(false);
      return;
    }

    setSensitivePassword("");
    setSensitivePasswordError("");
    setSensitivePasswordModalOpen(true);
  }

  async function submitSensitivePassword(event: FormEvent) {
    event.preventDefault();
    if (sensitivePasswordChecking) return;

    setSensitivePasswordChecking(true);
    try {
      const passwordMatches = await validateCurrentUserPassword(sensitivePassword);

      if (!canManageEmployeeScreen || !passwordMatches) {
        setSensitivePasswordError("Senha inválida.");
        return;
      }

      setSensitiveDataVisible(true);
      setSensitivePasswordModalOpen(false);
      setSensitivePassword("");
      setSensitivePasswordError("");
    } finally {
      setSensitivePasswordChecking(false);
    }
  }

  function renderSensitiveColumnHeader(label: string) {
    return (
      <span className="protected-column-header">
        <span>{label}</span>
        <button
          aria-label={sensitiveDataVisible ? "Ocultar jornada e salário" : "Mostrar jornada e salário"}
          aria-pressed={sensitiveDataVisible}
          className="protected-toggle"
          title={sensitiveDataVisible ? "Ocultar jornada e salário" : "Mostrar jornada e salário"}
          type="button"
          onClick={toggleSensitiveData}
        >
          {sensitiveDataVisible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </span>
    );
  }

  function renderSensitiveValue(value: ReactNode, label: string) {
    if (sensitiveDataVisible) return value;
    return <span aria-label={`${label} oculto`} className="protected-value">••••••</span>;
  }

  function handleEmployeeImportDragEnter(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setImportDragActive(true);
  }

  function handleEmployeeImportDragOver(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
    setImportDragActive(true);
  }

  function handleEmployeeImportDragLeave(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setImportDragActive(false);
  }

  async function handleEmployeeImportDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setImportDragActive(false);

    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await handleEmployeeImportFile(file);
  }

  async function handleEmployeeImportFile(file?: File) {
    if (!file || pdfImporting) return;

    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      avisar({ tipo: "alerta", titulo: "Use um arquivo PDF", texto: "para importar o funcionário." });
      return;
    }

    setPdfImporting(true);
    try {
      const parsed = await parseEmployeePdf(file);
      const registry = employeeImportFields.reduce<Record<string, string>>((acc, field) => {
        const value = parsed[field.key];
        if (typeof value === "string") acc[field.key] = value;
        return acc;
      }, { employeeKind: "company" });
      const parsedScheduleDays = Array.isArray(parsed.scheduleDays) ? parsed.scheduleDays : undefined;
      const phone = String(parsed.mobilePhone || parsed.phone || parsed.homePhone || "");
      const salary = toNumber(String(parsed.salary || ""));

      setRegistrationPdfFile(file);
      setEmployeeImportFileName(file.name);
      setEmployeeImportRows([{ id: makeClientId("pdf"), row: registry, file }]);
      setEmployeeImportMapping(
        employeeImportFields.reduce<EmployeeImportMapping>((acc, field) => {
          acc[field.key] = field.key;
          return acc;
        }, {}),
      );
      setEmployeeImportReport([]);
      setForm((current) => {
        const nextDays = parsedScheduleDays?.length ? parsedScheduleDays : blankScheduleTemplate;
        return {
          ...current,
          employeeKind: "company",
          registration: String(parsed.registration || parsed.employeeNumber || current.registration || ""),
          name: String(parsed.name || current.name || ""),
          cpf: String(parsed.cpf || current.cpf || ""),
          phone: phone || current.phone || "",
          role: String(parsed.role || current.role || ""),
          position: String(parsed.position || current.position || ""),
          admissionDate: String(parsed.admissionDate || current.admissionDate || todayISO()),
          salary: salary || Number(current.salary || 0),
          workScheduleDays: nextDays,
          workSchedule: scheduleSummary(nextDays),
          weeklyHours: calculateWeeklyHours(nextDays),
          complement: {
            ...emptyComplement,
            ...current.complement,
            email: String(parsed.email || current.complement?.email || ""),
            emergencyContact: String(parsed.emergencyContact || current.complement?.emergencyContact || ""),
            notes: String(parsed.notes || current.complement?.notes || ""),
          },
          registrationData: { ...(current.registrationData || {}), ...registry },
          username: current.username || suggestUsername(String(parsed.name || current.name || "")),
        };
      });
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : "Verifique se o backend Python está aberto e se o arquivo é um PDF do modelo de Registro de Empregado.";
      avisar({ tipo: "erro", titulo: "PDF não importado.", texto: detail || undefined });
    } finally {
      setPdfImporting(false);
    }
  }


  function closeEmployeeImport() {
    setEmployeeImportOpen(false);
    setEmployeeImportFileName("");
    setEmployeeImportRows([]);
    setEmployeeImportMapping({});
    setEmployeeImportReport([]);
    setEmployeeImporting(false);
  }

  function updateEmployeeImportMapping(field: EmployeeImportField, column: string) {
    setEmployeeImportMapping((current) => ({ ...current, [field]: column }));
  }

  function getEmployeeImportColumns() {
    return employeeImportRows.length ? Object.keys(employeeImportRows[0].row) : [];
  }

  async function findOrCreateCompany(name: string) {
    const normalized = name.trim().toLowerCase();
    let company = data.companies.find((item) => item.name.trim().toLowerCase() === normalized);
    if (company) return company;

    const now = new Date().toISOString();
    return data.upsertCompany({
      id: `company-${normalizeKey(name)}`,
      name,
      legalName: name,
      document: "",
      location: "",
      active: true,
      createdAt: now,
    });
  }

  async function findOrCreateDepartment(companyId: string, name: string) {
    const normalized = name.trim().toLowerCase();
    const group = domainGroupForCompany(companyId);
    const scope = structureScopePayload(group, data.companyGroupCompanies, data.companies);
    let department = structureItemsForGroup(data.departments, group, data.companyGroupCompanies, data.companies)
      .find((item) => item.name.trim().toLowerCase() === normalized);
    if (department) return department;

    const now = new Date().toISOString();
    return data.upsertDepartment({
      id: `department-${scope.groupId || scope.companyId || companyId}-${normalizeKey(name)}`,
      companyId: scope.companyId || companyId,
      groupId: scope.groupId,
      name,
      managerName: "",
      description: `Departamento ${name}.`,
      active: true,
      createdAt: now,
    });
  }

  async function findOrCreateSector(companyId: string, departmentId: string, name: string) {
    const normalized = name.trim().toLowerCase();
    const group = domainGroupForCompany(companyId);
    const scope = structureScopePayload(group, data.companyGroupCompanies, data.companies);
    let sector = structureItemsForGroup(data.sectors, group, data.companyGroupCompanies, data.companies).find(
      (item) =>
        item.departmentId === departmentId
        && item.name.trim().toLowerCase() === normalized,
    );
    if (sector) return sector;

    const now = new Date().toISOString();
    return data.upsertSector({
      id: `sector-${departmentId}-${normalizeKey(name)}`,
      companyId: scope.companyId || companyId,
      groupId: scope.groupId,
      departmentId,
      name,
      leaderName: "",
      costCenter: name,
      active: true,
      createdAt: now,
    });
  }

  async function findOrCreateSubsector(
    companyId: string,
    departmentId: string,
    sectorId: string,
    name: string,
  ) {
    const normalized = name.trim().toLowerCase();
    const group = domainGroupForCompany(companyId);
    const scope = structureScopePayload(group, data.companyGroupCompanies, data.companies);
    let subsector = structureItemsForGroup(data.subsectors, group, data.companyGroupCompanies, data.companies).find(
      (item) =>
        item.departmentId === departmentId
        && item.sectorId === sectorId
        && item.name.trim().toLowerCase() === normalized,
    );
    if (subsector) return subsector;

    const now = new Date().toISOString();
    return data.upsertSubsector({
      id: `subsector-${sectorId}-${normalizeKey(name)}`,
      companyId: scope.companyId || companyId,
      groupId: scope.groupId,
      departmentId,
      sectorId,
      name,
      leaderName: "",
      active: true,
      createdAt: now,
    });
  }

  async function submitEmployeeImport() {
    if (!employeeImportRows.length || employeeImporting) return;

    setEmployeeImporting(true);
    const report: Array<{ index: number; status: string; message: string }> = [];
    const seenCpfs = new Set(
      data.employees
        .filter((employee) => !isEmployeeTerminated(employee))
        .map((employee) => normalizeCpf(employee.cpf))
        .filter(Boolean),
    );

    for (const [index, row] of employeeImportRows.entries()) {
      const missingFields = getRowMissingFields(row.row, employeeImportMapping);
      if (missingFields.length) {
        report.push({
          index: index + 1,
          status: "Ignorado",
          message: `Campos obrigatórios ausentes: ${missingFields.join(", ")}`,
        });
        continue;
      }

      const registry = registrationDataFromRow(row.row, employeeImportMapping);
      const companyName = normalizeOptionalStructureName(getImportedValue(row.row, "company", employeeImportMapping)) || "Macro Ambiental";
      // Mudanca: estrutura importada e opcional; campos vazios nao criam mais "A definir".
      const departmentName = normalizeOptionalStructureName(getImportedValue(row.row, "department", employeeImportMapping));
      const sectorName = normalizeOptionalStructureName(getImportedValue(row.row, "sector", employeeImportMapping));
      const subsectorName = normalizeOptionalStructureName(getImportedValue(row.row, "subsector", employeeImportMapping));
      const registration = getImportedValue(row.row, "registration", employeeImportMapping).trim() || getImportedValue(row.row, "employeeNumber", employeeImportMapping).trim();
      const name = getImportedValue(row.row, "name", employeeImportMapping).trim();
      const cpf = getImportedValue(row.row, "cpf", employeeImportMapping).trim();
      const normalizedCpf = normalizeCpf(cpf);
      const phone = getImportedValue(row.row, "mobilePhone", employeeImportMapping).trim() || getImportedValue(row.row, "homePhone", employeeImportMapping).trim();
      const role = getImportedValue(row.row, "role", employeeImportMapping).trim() || getImportedValue(row.row, "position", employeeImportMapping).trim();
      const position = getImportedValue(row.row, "position", employeeImportMapping).trim();
      const admissionDate = getImportedValue(row.row, "admissionDate", employeeImportMapping).trim() || todayISO();
      const email = getImportedValue(row.row, "email", employeeImportMapping).trim();
      const emergencyContact = getImportedValue(row.row, "emergencyContact", employeeImportMapping).trim();
      const salary = toNumber(getImportedValue(row.row, "salary", employeeImportMapping).trim());
      const workHours = getImportedValue(row.row, "workHours", employeeImportMapping).trim();
      const breakHours = getImportedValue(row.row, "breakHours", employeeImportMapping).trim();

      if (normalizedCpf && seenCpfs.has(normalizedCpf)) {
        report.push({
          index: index + 1,
          status: "Ignorado",
          message: `CPF já cadastrado para ${name || "funcionário existente"}.`,
        });
        continue;
      }

      try {
        const company = await findOrCreateCompany(companyName);
        const group = domainGroupForCompany(company.id);
        const scope = structureScopePayload(group, data.companyGroupCompanies, data.companies);
        const department = departmentName ? await findOrCreateDepartment(company.id, departmentName) : undefined;
        const sector = department && sectorName ? await findOrCreateSector(company.id, department.id, sectorName) : undefined;
        const subsector = department && sector && subsectorName
          ? await findOrCreateSubsector(company.id, department.id, sector.id, subsectorName)
          : undefined;

        const now = new Date().toISOString();
        const savedEmployee = await data.upsertEmployee({
          id: makeClientId("employee"),
          companyId: company.id,
          groupId: scope.groupId,
          departmentId: department?.id || "",
          sectorId: sector?.id || "",
          subsectorId: subsector?.id || "",
          registration: registration || `IMP-${Date.now().toString().slice(-5)}`,
          name,
          cpf,
          phone,
          role,
          position,
          workSchedule: [workHours, breakHours ? `Intervalo ${breakHours}` : ""].filter(Boolean).join(" · "),
          workScheduleDays: scheduleTemplate,
          weeklyHours: calculateWeeklyHours(scheduleTemplate),
          salary,
          admissionDate,
          status: "active",
          complement: {
            ...emptyComplement,
            email,
            emergencyContact,
            notes: "Importação de funcionário realizada pelo sistema. A ficha PDF original foi anexada em Registros.",
          },
          registrationData: registry,
          createdAt: now,
          updatedAt: now,
        });

        const folderPath = [company.name, department?.name, sector?.name, subsector?.name, savedEmployee.name]
          .filter(Boolean)
          .join(" / ");

        const importedDocumentUrl = row.file
          ? await uploadEmployeeDocumentFile(savedEmployee.id, row.file)
          : employeeRegistrationTemplate;

        await data.upsertEmployeeDocument({
          id: makeClientId("document"),
          companyId: company.id,
          groupId: scope.groupId,
          departmentId: department?.id || "",
          sectorId: sector?.id || "",
          subsectorId: subsector?.id || "",
          employeeId: savedEmployee.id,
          name: row.file?.name || "Ficha de registro",
          kind: "pdf",
          folderPath,
          fileUrl: importedDocumentUrl,
          size: row.file ? `${Math.max(1, Math.round(row.file.size / 1024))} KB` : "-",
          expirationDate: "",
          active: true,
          createdAt: now,
          updatedAt: now,
        });

        await ensureStandardEmployeeDocuments(savedEmployee, now);
        if (normalizedCpf) seenCpfs.add(normalizedCpf);

        report.push({ index: index + 1, status: "Importado", message: `Funcionário ${name} criado com sucesso.` });
      } catch (error) {
        report.push({
          index: index + 1,
          status: "Erro",
          message: error instanceof Error ? error.message : "Falha ao importar este funcionário.",
        });
      }
    }

    setEmployeeImportReport(report);
    setEmployeeImporting(false);
  }

  function showUndo(message: string, undo: () => Promise<void>) {
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    setUndoState({ message, undo });
    undoTimer.current = window.setTimeout(() => setUndoState(null), 5000);
  }

  async function runUndo() {
    if (!undoState) return;
    await undoState.undo();
    setUndoState(null);
  }

  function startDraft(draftPayload?: Partial<Employee>, id?: string, currentStep = 1, asPromotion = false) {
    if (draftPayload?.id) {
      if (!canEditEmployees) return;
    } else if (!canCreateEmployees) {
      return;
    }

    setDraftId(id);
    setEditingEmployeeId(draftPayload?.id);
    structureTouchedRef.current = false;
    setPromotionMode(asPromotion);
    setRegistrationPdfFile(null);
    setEmployeeImportFileName("");
    const login = data.systemUsers.find((user) => user.employeeId === draftPayload?.id);
    const registrationData = draftPayload?.registrationData || {};
    const draftDomainGroup = draftPayload?.groupId
      ? data.companyGroups.find((group) => group.id === draftPayload.groupId)
      : draftPayload?.companyId
        ? domainGroupForCompany(draftPayload.companyId)
        : primaryStructureGroup;
    const draftGroup = draftDomainGroup ? storedGroupById.get(draftDomainGroup.id) : undefined;
    setGroupUnitSelection(employeeGroupUnitSelection(draftGroup, draftPayload));
    // Setor/equipe de outro departamento foi descartado ao abrir: salvar
    // grava a estrutura limpa (não mantém o cadastro antigo desses campos).
    structureTouchedRef.current = groupUnitSelectionWasCleaned(draftGroup, draftPayload);
    setForm({
      ...emptyEmployee,
      ...draftPayload,
      isTeamLead: draftGroup ? Boolean(draftPayload?.id && data.companyGroupUnits.find(unit => unit.id === employeeGroupUnitSelection(draftGroup, draftPayload).teamUnitId)?.coordinatorEmployeeId === draftPayload.id) : Boolean(draftPayload?.isTeamLead),
      groupId: draftPayload?.groupId || draftDomainGroup?.id || "",
      employeeKind: employeeKind || (asPromotion ? "company" : registrationData.employeeKind === "company" ? "company" : registrationData.employeeKind === "diarist" ? "diarist" : "contract"),
      diaristUseStructure: registrationData.diaristUseStructure === "true",
      diaristDailyRate: Number(registrationData.diaristDailyRate || 0),
      diaristBankDetails: registrationData.diaristBankDetails || "",
      diaristResponsible: registrationData.diaristResponsible || "",
      diaristWorkplace: registrationData.diaristWorkplace || "",
      salaryPeriod: (registrationData.salaryPeriod as EmployeeWizardForm["salaryPeriod"]) || "mês",
      experienceDays: EXPERIENCE_DURATION_DAYS,
      experienceAlertDays: Number(registrationData.experienceAlertDays || 7),
      workScheduleDays: draftPayload?.workScheduleDays?.length ? draftPayload.workScheduleDays : scheduleTemplate,
      complement: { ...emptyComplement, ...draftPayload?.complement },
      createLogin: draftPayload?.id ? Boolean(login) : false,
      username: draftPayload?.id && login?.username 
        ? normalizeUsername(login.username) 
        : suggestUsername(draftPayload?.name || ""),
      password: "",
      permissionProfileId: draftPayload?.id ? currentPermissionProfileId(login, data.systemPermissions, data.permissionProfiles) : "",
      registrationData: asPromotion ? { ...(draftPayload?.registrationData || {}), employeeKind: "company" } : draftPayload?.registrationData,
    });
    setStep(currentStep);
    setWizardOpen(true);
  }

  function startEdit(employee: Employee) {
    if (!canEditEmployees || employee.registrationData?.dismissalApprovedAt) return;
    startDraft(employee, undefined, 1, false);
  }

  function startPromotion(employee: Employee) {
    if (!canEditEmployees || employee.registrationData?.dismissalApprovedAt) return;
    startDraft(employee, undefined, 2, true);
  }

  useCreateShortcut(() => {
    if (wizardOpen || wizardSaving || draftSaving) return;
    startDraft();
  });

  function closeWizard() {
    setWizardSaving(false);
    setDraftSaving(false);
    setPdfImporting(false);
    setWizardOpen(false);
    setDraftId(undefined);
    setEditingEmployeeId(undefined);
    setPromotionMode(false);
    setForm(emptyEmployee);
    setGroupUnitSelection({ ...emptyGroupUnitSelection });
    setRegistrationPdfFile(null);
    setEmployeeImportFileName("");
    setStep(1);
  }

  async function saveDraft(nextStep = step) {
    if (draftSaving || wizardSaving) return;
    setDraftSaving(true);
    try {
      const draft = await data.upsertEmployeeDraft({
        id: draftId,
        employeeId: editingEmployeeId,
        companyId: form.employeeKind === "diarist" && !form.diaristUseStructure ? "" : form.companyId || "",
        groupId: form.employeeKind === "diarist" && !form.diaristUseStructure ? "" : selectedStructureScope.groupId,
        departmentId: form.employeeKind === "diarist" && !form.diaristUseStructure ? "" : form.departmentId || "",
        sectorId: form.employeeKind === "diarist" && !form.diaristUseStructure ? "" : form.sectorId || "",
        subsectorId: form.subsectorId || "",
        step: nextStep,
        status: "draft",
        payload: {
          ...form,
          groupId: form.employeeKind === "diarist" && !form.diaristUseStructure ? "" : selectedStructureScope.groupId,
        },
        updatedAt: new Date().toISOString(),
      });
      setDraftId(draft.id);
      closeWizard();
    } catch (caught) {
      avisar({ tipo: "erro", titulo: "Rascunho não salvo.", texto: caught instanceof Error ? caught.message : undefined });
    } finally {
      setDraftSaving(false);
    }
  }

  async function deleteDraft(draft: EmployeeDraft) {
    setConfirmState({
      title: "Apagar rascunho",
      description: `Deseja apagar o rascunho de ${draft.payload.name || "funcionário sem nome"}?`,
      confirmLabel: "Apagar",
      impact: buildDomainDeletionImpact(data, "employeeDrafts", draft.id, draft.payload.name || "Rascunho sem nome"),
      onConfirm: async () => {
        await data.removeItem("employeeDrafts", draft.id);
        showUndo("Rascunho apagado.", async () => {
          await data.upsertEmployeeDraft(draft);
        });
      },
    });
  }

  function isRegistrationDocumentName(name: string) {
    const normalized = normalizeKey(name);
    return normalized.includes("ficharegistro") || normalized.includes("registrodeempregado") || normalized.includes("fichaderegistro");
  }

  async function loadEmployeeDocuments(employeeId: string) {
    const loaded = await loadCollection<EmployeeDocument>("employeeDocuments", [where("employeeId", "==", employeeId)]);
    return loaded;
  }

  async function saveRegistrationPdfDocument(employee: Employee, now: string) {
    if (form.employeeKind !== "company") return;

    const employeeDocuments = await loadEmployeeDocuments(employee.id);
    const hasDocument = employeeDocuments.some((document) => isRegistrationDocumentName(document.name));
    if (hasDocument) return;

    const company = data.companies.find((item) => item.id === employee.companyId);
    const department = data.departments.find((item) => item.id === employee.departmentId);
    const sector = data.sectors.find((item) => item.id === employee.sectorId);
    const subsector = data.subsectors.find((item) => item.id === employee.subsectorId);
    const folderPath = [company?.name, department?.name, sector?.name, subsector?.name, employee.name]
      .filter(Boolean)
      .join(" / ");
    const fileUrl = registrationPdfFile
      ? await uploadEmployeeDocumentFile(employee.id, registrationPdfFile)
      : employeeRegistrationTemplate;

    await data.upsertEmployeeDocument({
      id: makeClientId("document"),
      companyId: employee.companyId,
      groupId: employee.groupId || "",
      departmentId: employee.departmentId,
      sectorId: employee.sectorId,
      subsectorId: employee.subsectorId || "",
      employeeId: employee.id,
      name: registrationPdfFile?.name || "Ficha de registro de empregado.pdf",
      kind: "pdf",
      folderPath,
      fileUrl,
      size: registrationPdfFile ? `${Math.max(1, Math.round(registrationPdfFile.size / 1024))} KB` : "-",
      expirationDate: "",
      active: true,
      createdAt: now,
      updatedAt: now,
    });
  }


  async function savePromotionRegistrationPdfDocument(employee: Employee, now: string) {
    if (!promotionMode || !registrationPdfFile) return;

    const company = data.companies.find((item) => item.id === employee.companyId);
    const department = data.departments.find((item) => item.id === employee.departmentId);
    const sector = data.sectors.find((item) => item.id === employee.sectorId);
    const subsector = data.subsectors.find((item) => item.id === employee.subsectorId);
    const folderPath = [company?.name, department?.name, sector?.name, subsector?.name, employee.name, "Promoções"]
      .filter(Boolean)
      .join(" / ");
    const fileUrl = await uploadEmployeeDocumentFile(employee.id, registrationPdfFile);

    await data.upsertEmployeeDocument({
      id: makeClientId("document"),
      companyId: employee.companyId,
      groupId: employee.groupId || "",
      departmentId: employee.departmentId,
      sectorId: employee.sectorId,
      subsectorId: employee.subsectorId || "",
      employeeId: employee.id,
      name: `Promoção - ${registrationPdfFile.name}`,
      kind: "pdf",
      folderPath,
      fileUrl,
      size: `${Math.max(1, Math.round(registrationPdfFile.size / 1024))} KB`,
      expirationDate: "",
      active: true,
      createdAt: now,
      updatedAt: now,
    });
  }


  // Funcionário vindo de "Novos contratados": os documentos enviados pelo RH (já no Storage do DP)
  // viram registros do funcionário. Vencimento fica em branco para o DP preencher (ASO, CNH, NRs...).
  async function saveNewHireRhDocuments(employee: Employee, newHireRhId: string, now: string) {
    const hire = await loadNewHireRh(newHireRhId);
    if (!hire || hire.status !== "pendente") return;

    const company = data.companies.find((item) => item.id === employee.companyId);
    const department = data.departments.find((item) => item.id === employee.departmentId);
    const sector = data.sectors.find((item) => item.id === employee.sectorId);
    const subsector = data.subsectors.find((item) => item.id === employee.subsectorId);
    const folderPath = [company?.name, department?.name, sector?.name, subsector?.name, employee.name]
      .filter(Boolean)
      .join(" / ");

    for (const document of hire.documentos) {
      await data.upsertEmployeeDocument({
        id: makeClientId("document"),
        companyId: employee.companyId,
        groupId: employee.groupId || "",
        departmentId: employee.departmentId,
        sectorId: employee.sectorId,
        subsectorId: employee.subsectorId || "",
        employeeId: employee.id,
        name: document.nome,
        kind: newHireRhDocumentKind(document.contentType),
        folderPath,
        fileUrl: document.arquivoUrl,
        size: `${Math.max(1, Math.round(document.tamanhoBytes / 1024))} KB`,
        attachmentDate: (document.dataEnvio || now).slice(0, 10),
        expirationDate: "",
        active: true,
        createdAt: now,
        updatedAt: now,
      });
    }
    await markNewHireRhRegistered(hire.id, employee.id);
  }

  async function ensureStandardEmployeeDocuments(employee: Employee, now: string) {
    const company = data.companies.find((item) => item.id === employee.companyId);
    const department = data.departments.find((item) => item.id === employee.departmentId);
    const sector = data.sectors.find((item) => item.id === employee.sectorId);
    const subsector = data.subsectors.find((item) => item.id === employee.subsectorId);
    const folderPath = [company?.name, department?.name, sector?.name, subsector?.name, employee.name]
      .filter(Boolean)
      .join(" / ");
    const employeeDocuments = await loadEmployeeDocuments(employee.id);
    const existingNames = new Set(employeeDocuments.map((document) => normalizeDocumentName(document.name)));
    const standardNames = getCompanyStandardDocumentNames(company, employee);

    await Promise.all(
      standardNames
        .filter((name) => !existingNames.has(normalizeDocumentName(name)))
        .map((name) => data.upsertEmployeeDocument({
          id: makeClientId("document"),
          companyId: employee.companyId,
          groupId: employee.groupId || "",
          departmentId: employee.departmentId,
          sectorId: employee.sectorId,
          subsectorId: employee.subsectorId || "",
          employeeId: employee.id,
          name,
          kind: "file",
          folderPath,
          fileUrl: "",
          size: "-",
          expirationDate: "",
          active: true,
          createdAt: now,
          updatedAt: now,
        })),
    );
  }

  async function ensureLogin(employee: Employee) {
    if (!form.createLogin) return;
    const existingUser = data.systemUsers.find((user) => user.employeeId === employee.id);
    const nextPassword = form.password;

    if (!form.username.trim() || !form.permissionProfileId || (!nextPassword && !existingUser)) {
      throw new Error("Para criar login agora, informe username, acesso salvo e senha quando o usuário ainda não tiver uma senha cadastrada.");
    }

    const savedUser = await data.upsertSystemUser({
      id: existingUser?.id,
      employeeId: employee.id,
      username: form.username,
      name: employee.name,
      role: employee.role,
      position: employee.position,
      password: nextPassword || undefined,
      permissionProfileId: form.permissionProfileId,
      active: true,
      isAdmin: false,
    });
    // Só mexe nas permissões quando o login é novo ou o "Acesso salvo" mudou:
    // editar endereço, equipe etc. não pode apagar o que a pessoa tem. E grava a
    // soma de todos os acessos que valem para ela.
    if (existingUser && existingUser.permissionProfileId === form.permissionProfileId) return;
    await data.replaceUserPermissions(savedUser.id, effectivePermissions(savedUser, employee, data.permissionProfiles));
  }

  function normalizeCpf(value?: string) {
    return String(value || "").replace(/\D/g, "").trim();
  }

  function findCpfDuplicate(cpf?: string) {
    const normalizedCpf = normalizeCpf(cpf);
    const editingEmployee = data.employees.find((employee) => employee.id === editingEmployeeId);
    if (!normalizedCpf || form.status === "terminated" || (editingEmployee && isEmployeeTerminated(editingEmployee))) return undefined;
    return data.employees.find((employee) => (
      employee.id !== editingEmployeeId
      && !isEmployeeTerminated(employee)
      && normalizeCpf(employee.cpf) === normalizedCpf
    ));
  }

  function validateCpfDuplicate() {
    const duplicate = findCpfDuplicate(form.cpf);
    if (!duplicate) {
      setFormError("");
      return true;
    }

    setFormError(`CPF já cadastrado para ${duplicate.name || "funcionário existente"}.`);
    return false;
  }

  const wizardSteps = form.employeeKind === "diarist" ? ["Dados", "Estrutura"] : ["Dados", "Estrutura", "Jornada", "Login", "Revisão"];
  const finalWizardStep = wizardSteps.length;
  const permissionProfileOptions = useMemo(() => data.permissionProfiles
    .filter((profile) => profile.active !== false || profile.id === form.permissionProfileId)
    .sort((left, right) => left.name.localeCompare(right.name, "pt-BR", { sensitivity: "base", numeric: true })), [data.permissionProfiles, form.permissionProfileId]);

  function handleStepNavigation(targetStep: number) {
    if (wizardSaving || draftSaving || pdfImporting || targetStep > finalWizardStep) return;
    if (step === 1 && targetStep > step && !validateCpfDuplicate()) return;
    setStep(targetStep);
  }

  function handleAdvanceStep() {
    if (wizardSaving || draftSaving || pdfImporting) return;
    if (step === 1 && !validateCpfDuplicate()) return;
    setStep((current) => Math.min(finalWizardStep, current + 1));
  }

  useEffect(() => {
    if (form.employeeKind === "diarist" && step > 2) setStep(2);
  }, [form.employeeKind, step]);

  useEffect(() => {
    if (step !== 1) setFormError("");
  }, [step]);

  useEffect(() => {
    if (step !== 1) return;
    validateCpfDuplicate();
  }, [data.employees, editingEmployeeId, form.cpf, step]);

  function employeeStructureForSave() {
    const detachedDiarist = form.employeeKind === "diarist" && !form.diaristUseStructure;
    if (detachedDiarist) {
      return { companyId: "", groupId: "", departmentId: "", sectorId: "", subsectorId: "", teamId: "" };
    }

    const companyId = form.companyId || "";
    if (!selectedFormUsesGroupStructure || !selectedFormGroup) {
      return {
        companyId,
        groupId: selectedStructureScope.groupId,
        departmentId: form.departmentId || "",
        sectorId: form.sectorId || "",
        subsectorId: form.subsectorId || "",
        teamId: form.teamId || "",
      };
    }

    // Mudanca: ao limpar a estrutura de grupo, salva vazio em vez de voltar para o vinculo antigo.
    // 19/11/2026: mas só se a pessoa mexeu na estrutura. Sem mexer, o campo
    // que a Estrutura da Empresa não consegue preencher (unidade sem vínculo
    // com o cadastro antigo, ex. "Administrativo") mantém o valor que já
    // estava — antes, editar só o telefone apagava departamento/setor antigos.
    // 19/11/2026 (2): mexendo na estrutura, o cadastro antigo também é mantido quando a
    // unidade escolhida tem o MESMO NOME do que já estava lá (ex. "Administrativo" sem vínculo).
    // Só fica vazio se a pessoa foi para um lugar que o cadastro antigo não tem.
    const stored = editingEmployeeId ? data.employees.find((employee) => employee.id === editingEmployeeId) : undefined;
    const sameCompany = Boolean(stored && stored.companyId === companyId);
    const legacyName = (type: CompanyGroupUnitType, id: string) => {
      const list: Array<{ id: string; name: string }> = type === "department" ? data.departments
        : type === "sector" ? data.sectors
          : type === "subsector" ? data.subsectors
            : data.teams;
      return list.find((item) => item.id === id)?.name || "";
    };
    const sameName = (first: string, second: string) => Boolean(first.trim()) && normalizeKey(first) === normalizeKey(second);
    const legacyOrPrevious = (type: CompanyGroupUnitType, unitId: string) => {
      const linked = sourceIdForGroupUnit(selectedFormGroup, type, unitId, companyId);
      if (linked || !stored || !sameCompany) return linked;
      const previousId = employeeSourceId(stored, type);
      if (!structureTouchedRef.current) return previousId;
      const unitName = selectedFormGroup.units.find((unit) => unit.id === unitId)?.name || "";
      return previousId && sameName(legacyName(type, previousId), unitName) ? previousId : "";
    };
    return {
      companyId,
      groupId: selectedStructureScope.groupId,
      departmentId: legacyOrPrevious("department", groupUnitSelection.departmentUnitId),
      sectorId: legacyOrPrevious("sector", groupUnitSelection.sectorUnitId),
      subsectorId: legacyOrPrevious("subsector", groupUnitSelection.subsectorUnitId),
      teamId: legacyOrPrevious("team", groupUnitSelection.teamUnitId),
    };
  }

  async function submitEmployee(event: FormEvent) {
    event.preventDefault();
    if (step < finalWizardStep) {
      handleAdvanceStep();
      return;
    }
    if (wizardSaving || !validateCpfDuplicate()) return;

    setWizardSaving(true);
    try {
      const now = new Date().toISOString();
      const previous = editingEmployeeId ? data.employees.find((employee) => employee.id === editingEmployeeId) : undefined;
      const structure = employeeStructureForSave();
      // Equipe como o ponto enxerga (unidade do grupo), antes e depois de salvar.
      const teamStructure = timekeepingTeamStructure(data);
      const previousPointTeamId = previous ? teamStructure.employeeTeamId(previous) : "";
      const nextPointTeamId = selectedFormUsesGroupStructure && selectedFormGroup
        ? groupUnitSelection.teamUnitId || ""
        : structure.teamId || "";
      const saved = await data.upsertEmployee({
        id: editingEmployeeId,
        companyId: structure.companyId,
        groupId: structure.groupId,
        departmentId: structure.departmentId,
        sectorId: structure.sectorId,
        subsectorId: structure.subsectorId,
        teamId: structure.teamId,
        isTeamLead: Boolean(form.isTeamLead),
        registration: form.registration || `MAC-${Date.now().toString().slice(-5)}`,
        name: form.name || "",
        cpf: form.cpf || "",
        phone: form.phone || "",
        role: form.role || "",
        position: form.position || "",
        workSchedule: scheduleSummary(form.workScheduleDays || []),
        workScheduleDays: form.workScheduleDays || scheduleTemplate,
        weeklyHours: calculateWeeklyHours(form.workScheduleDays || []),
        salary: form.employeeKind === "diarist" ? Number(form.diaristDailyRate || 0) : Number(form.salary || 0),
        admissionDate: form.admissionDate || todayISO(),
        status: (form.status || "active") as EmployeeStatus,
        complement: { ...emptyComplement, ...form.complement },
        registrationData: {
          ...(previous?.registrationData || {}),
          ...(form.registrationData || {}),
          employeeKind: form.employeeKind,
          diaristUseStructure: String(Boolean(form.diaristUseStructure)),
          diaristDailyRate: String(Number(form.diaristDailyRate || 0)),
          diaristBankDetails: form.diaristBankDetails || "",
          diaristResponsible: form.diaristResponsible || "",
          diaristWorkplace: form.diaristWorkplace || "",
          salaryPeriod: form.salaryPeriod || "mês",
          experienceDays: String(form.employeeKind === "diarist" ? 0 : EXPERIENCE_DURATION_DAYS),
          experienceAlertDays: String(Math.max(1, Number(form.experienceAlertDays || 7))),
        },
        createdAt: previous?.createdAt || now,
        updatedAt: now,
      }, selectedFormUsesGroupStructure && selectedFormGroup ? { groupId: selectedFormGroup.id, ...groupUnitSelection } : undefined);

      if (form.employeeKind !== "diarist") {
        await saveRegistrationPdfDocument(saved, now);
        await savePromotionRegistrationPdfDocument(saved, now);
        // Antes dos documentos padrão: o "ASO" do RH ocupa o lugar do ASO em branco.
        const newHireRhId = form.registrationData?.newHireRhId;
        if (!previous && newHireRhId) await saveNewHireRhDocuments(saved, newHireRhId, now);
        await ensureStandardEmployeeDocuments(saved, now);
      }

      const roleOrPositionChanged = Boolean(previous && (
        previous.role !== saved.role ||
        previous.position !== saved.position
      ));

      if (previous && roleOrPositionChanged) {
        await data.upsertEmployeePromotion({
          employeeId: saved.id,
          effectiveDate: todayISO(),
          previousRole: previous.role || "",
          newRole: saved.role || "",
          previousPosition: previous.position || "",
          newPosition: saved.position || "",
          previousSalary: Number(previous.salary || 0),
          newSalary: Number(saved.salary || 0),
          previousWeeklyHours: Number(previous.weeklyHours || 0),
          newWeeklyHours: Number(saved.weeklyHours || 0),
          notes: promotionMode ? "Promoção registrada pelo fluxo de promoção." : "Alteração registrada pelo wizard de funcionários.",
          createdAt: now,
        });
      }

      if (previous && previousPointTeamId !== nextPointTeamId) {
        const nextTeamName = teamStructure.teams.find((team) => team.id === nextPointTeamId)?.name?.trim() || "";
        try {
          const updatedDays = await applyRealTeamChangeFromDate(saved.id, previousPointTeamId, nextPointTeamId, nextTeamName, todayISO());
          if (updatedDays) avisar({ tipo: "sucesso", titulo: "Equipe atualizada no ponto.", texto: `${updatedDays} dia(s) já salvo(s) a partir de hoje passaram para a equipe nova.` });
        } catch (caught) {
          avisar({ tipo: "erro", titulo: "Equipe não atualizada no ponto.", texto: "O cadastro foi salvo, mas os dias já salvos continuam com a equipe antiga." });
          console.error(caught);
        }
      }

      if (form.employeeKind !== "diarist") await ensureLogin(saved);
      if (draftId) await data.removeItem("employeeDrafts", draftId);
      if (previous) {
        showUndo("Funcionário editado.", async () => {
          await data.upsertEmployee(previous);
        });
      }
      closeWizard();
    } catch (caught) {
      avisar({ tipo: "erro", titulo: "Funcionário não salvo.", texto: caught instanceof Error ? caught.message : undefined });
    } finally {
      setWizardSaving(false);
    }
  }

  function setComplement(key: keyof EmployeeComplement, value: EmployeeComplement[keyof EmployeeComplement]) {
    setForm((current) => ({ ...current, complement: { ...emptyComplement, ...current.complement, [key]: value } }));
  }

  function setRegistrationField(field: EmployeeImportField, value: string) {
    setForm((current) => {
      const nextRegistrationData = { ...(current.registrationData || {}), employeeKind: "company", [field]: value };
      const patch: Partial<EmployeeWizardForm> = {};

      if (field === "registration") patch.registration = value;
      if (field === "employeeNumber" && !current.registration) patch.registration = value;
      if (field === "name") {
        patch.name = value;
        patch.username = current.username || suggestUsername(value);
      }
      if (field === "cpf") patch.cpf = value;
      if (field === "mobilePhone" || field === "homePhone") patch.phone = value;
      if (field === "role") patch.role = value;
      if (field === "position") patch.position = value;
      if (field === "admissionDate") patch.admissionDate = value;
      if (field === "salary") patch.salary = toNumber(value);
      if (field === "email") patch.complement = { ...emptyComplement, ...current.complement, email: value };
      if (field === "emergencyContact") patch.complement = { ...emptyComplement, ...current.complement, emergencyContact: value };
      if (field === "notes") patch.complement = { ...emptyComplement, ...current.complement, notes: value };

      return { ...current, ...patch, registrationData: nextRegistrationData };
    });
  }

  function getRegistrationFieldValue(field: EmployeeImportField) {
    const value = form.registrationData?.[field];
    if (value) return value;
    if (field === "registration") return form.registration || "";
    if (field === "name") return form.name || "";
    if (field === "cpf") return form.cpf || "";
    if (field === "mobilePhone" || field === "homePhone") return form.phone || "";
    if (field === "role") return form.role || "";
    if (field === "position") return form.position || "";
    if (field === "admissionDate") return form.admissionDate || "";
    if (field === "salary") return form.salary ? String(form.salary) : "";
    if (field === "email") return form.complement?.email || "";
    if (field === "emergencyContact") return form.complement?.emergencyContact || "";
    if (field === "notes") return form.complement?.notes || "";
    return "";
  }

  function renderRegistrationField(field: EmployeeImportField) {
    const config = employeeImportFields.find((item) => item.key === field);
    if (!config) return null;
    const value = getRegistrationFieldValue(field);
    const commonProps = {
      value,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setRegistrationField(field, event.target.value),
      required: field === "name",
    };

    return (
      <label className={`field ${multilineRegistrationFields.has(field) ? "is-wide-field" : ""}`} key={field}>
        {config.label}
        {multilineRegistrationFields.has(field) ? (
          <textarea {...commonProps} />
        ) : field === "paymentAccountType" ? (
          <select value={value} onChange={(event) => setRegistrationField(field, event.target.value)}>
            <option value="">Não informado</option>
            {paymentAccountTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            {value && !paymentAccountTypes.includes(value) ? <option value={value}>{value}</option> : null}
          </select>
        ) : (
          <input type={dateRegistrationFields.has(field) ? "date" : "text"} {...commonProps} />
        )}
        {field === "salary" ? (
          <SalaryTableHint functionNames={[form.position, form.role]} currentValue={form.salary} onUse={(value) => setRegistrationField("salary", formatSalaryInput(value))} />
        ) : null}
      </label>
    );
  }

  function renderCompanyRegistrationSection(section: EmployeeRegistrationSection) {
    return (
      <fieldset className="employee-registration-section" key={section.title}>
        <legend>{section.title}</legend>
        {section.subtitle ? <p className="muted">{section.subtitle}</p> : null}
        <div className="employee-registration-grid">
          {section.fields.map((field) => renderRegistrationField(field))}
        </div>
      </fieldset>
    );
  }

  function updateScheduleDay(index: number, patch: Partial<WorkScheduleDay>) {
    setForm((current) => {
      const nextDays = (current.workScheduleDays || scheduleTemplate).map((day, dayIndex) => (
        dayIndex === index ? { ...day, ...patch } : day
      ));

      return {
        ...current,
        workScheduleDays: nextDays,
        workSchedule: scheduleSummary(nextDays),
        weeklyHours: calculateWeeklyHours(nextDays),
      };
    });
  }

  function hasActiveNoticeProcess(employee: Employee) {
    const registrationData = employee.registrationData || {};
    const hasNoticeMode = ["employee", "employer", "indemnified"].includes(String(registrationData.terminationMode || ""));
    const hasNoticeDates = Boolean(
      registrationData.noticeStartDate
      || registrationData.noticeScheduledAt
      || registrationData.noticeEndDate
      || registrationData.noticeDate
    );

    return employee.status !== "terminated" && (hasNoticeMode || hasNoticeDates);
  }

  function deactivateEmployee(employee: Employee) {
    if (!canEditEmployees || employee.registrationData?.dismissalApprovedAt || hasActiveNoticeProcess(employee)) return;
    setDeactivationEmployee(employee);
  }

  function deleteEmployee(employee: Employee) {
    if (!canDeleteEmployees || employee.registrationData?.dismissalApprovedAt) return;
    setConfirmState({
      title: "Excluir funcionário",
      description: `Deseja excluir ${employee.name}?`,
      confirmLabel: "Excluir",
      impact: buildDomainDeletionImpact(data, "employees", employee.id, employee.name),
      onConfirm: async () => {
        const deleted = await data.deleteEmployee(employee.id);
        if (!deleted) return;
        // A exclusão em cascata registra um desfazer global com todos os vínculos,
        // evitando restaurar somente o cadastro e deixar o histórico incompleto.
      },
    });
  }

  async function confirmAction() {
    if (confirmingAction) return;
    const action = confirmState;
    setConfirmingAction(true);
    try {
      if (action) await action.onConfirm();
      setConfirmState(null);
    } catch (error) {
      avisar({ tipo: "erro", titulo: "Não deu certo.", texto: error instanceof Error ? error.message : undefined });
    } finally {
      setConfirmingAction(false);
    }
  }

  const selectedPromotions = editingEmployeeId
    ? data.employeePromotions.filter((promotion) => promotion.employeeId === editingEmployeeId)
    : [];

  function isRoleOrPositionRise(promotion: (typeof data.employeePromotions)[number]) {
    const previousRole = (promotion.previousRole || "").trim();
    const newRole = (promotion.newRole || "").trim();
    const previousPosition = (promotion.previousPosition || "").trim();
    const newPosition = (promotion.newPosition || "").trim();
    const hasPreviousFunctionOrPosition = Boolean(previousRole || previousPosition);
    const changedRole = Boolean(previousRole && newRole && previousRole !== newRole);
    const changedPosition = Boolean(previousPosition && newPosition && previousPosition !== newPosition);

    return hasPreviousFunctionOrPosition && (changedRole || changedPosition);
  }

  function getEmployeeTrajectory(employeeId: string) {
    return data.employeePromotions
      .filter((promotion) => promotion.employeeId === employeeId && isRoleOrPositionRise(promotion))
      .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
  }

  function getTrajectoryRiseCount(employeeId: string) {
    return getEmployeeTrajectory(employeeId).length;
  }

  function renderTrajectoryRiseIndicator(employeeId: string) {
    const totalRises = getTrajectoryRiseCount(employeeId);
    if (!totalRises) return null;
    const label = `${totalRises} ${totalRises === 1 ? "Promoção" : "Promoções"}`;

    return (
      <div
        className="trajectory-rise-indicator"
        title={`Cargo/função subiu ${totalRises} ${totalRises === 1 ? "vez" : "vezes"}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 10px",
          borderRadius: 999,
          background: "rgba(16, 185, 129, 0.14)",
          border: "1px solid rgba(16, 185, 129, 0.28)",
          color: "color-mix(in srgb, #047857 var(--ink-keep), #e5e7eb)",
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: "inline-block",
            fontSize: 18,
            lineHeight: 1,
            animation: "trajectoryRiseArrow 1s ease-in-out infinite",
          }}
        >
          ↑
        </span>
        <span>{label}</span>
      </div>
    );
  }

  return (
    <section className="page">
      <style>{`
        @keyframes trajectoryRiseArrow {
          0% { transform: translateY(0); opacity: 0.72; }
          50% { transform: translateY(-5px); opacity: 1; }
          100% { transform: translateY(0); opacity: 0.72; }
        }

        .page-header-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        @media (max-width: 720px) {
          .page-header-actions {
            width: 100%;
          }

          .page-header-actions .btn {
            width: 100%;
            justify-content: center;
          }
        }
      `}</style>
      <div className="page-header">
        <div>
          <h1 className="page-title">Funcionários</h1>
          <p className="page-subtitle">Cadastro completo com rascunho, login, jornada, salário e trajetória na empresa.</p>
        </div>
        <div className="page-header-actions">
          {/* Contratados no RH esperando cadastro: fica antes do Excel e em destaque quando tem alguém. */}
          {!showTerminatedOnly && canCreateEmployees ? <NewHiresMenu /> : null}
          <button
            className="btn btn-secondary"
            type="button"
            disabled={!filteredEmployees.length}
            title="Exportar funcionários conforme o filtro aplicado"
            onClick={openExportModal}
          >
            <Save size={17} />
            Exportar Excel
          </button>
          {canEditEmployees ? (
            <button className="btn btn-secondary" type="button" title="Importar o CSV de contas da Kesh para a conta de pagamento dos funcionários" onClick={() => setImportarContasOpen(true)}>
              <Upload size={17} />
              Importar contas
            </button>
          ) : null}
          {!showTerminatedOnly && canCreateEmployees ? (
            <button className="btn btn-primary" type="button" disabled={wizardOpen || wizardSaving || draftSaving} onClick={() => startDraft()}>
              <Plus size={17} />
              Novo funcionário
            </button>
          ) : null}
        </div>
      </div>

      {/* Filtros reorganizados (22/12/2026): busca por texto no topo (o filtro
          já existia mas não tinha campo) e o resto em duas linhas de 6, Estrutura e Pessoa. */}
      <div className="filters-panel filtros-func">
        <div className="filtros-func__topo">
          <label className="filtros-func__busca">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              placeholder="Buscar por nome, matrícula, CPF, função, equipe ou username"
              value={filters.search}
              onChange={(event) => setFilters({ ...filters, search: event.target.value })}
              aria-label="Buscar funcionário"
            />
          </label>
          <div className="filtros-func__aniversario">
            <select
              aria-label="Filtrar aniversário por"
              value={filters.birthdayMode}
              onChange={(event) => setFilters({
                ...filters,
                birthdayMode: event.target.value as BirthdayFilterMode,
                birthdayMonth: "",
                birthdayYear: "",
                birthdayDate: "",
              })}
            >
              <option value="month">Aniversário no mês</option>
              <option value="year">Nascidos no ano</option>
              <option value="full">Data de nascimento</option>
            </select>
            {filters.birthdayMode === "month" ? (
              <input
                type="month"
                aria-label="Mês do aniversário"
                value={filters.birthdayMonth}
                onChange={(event) => setFilters({ ...filters, birthdayMonth: event.target.value })}
              />
            ) : null}
            {filters.birthdayMode === "year" ? (
              <>
                <input
                  type="number"
                  min="1900"
                  max="2100"
                  list="employee-birthday-year-options"
                  placeholder="Ex.: 1990"
                  aria-label="Ano de nascimento"
                  value={filters.birthdayYear}
                  onChange={(event) => setFilters({ ...filters, birthdayYear: event.target.value })}
                />
                <datalist id="employee-birthday-year-options">
                  {birthdayYearOptions.map((year) => (
                    <option key={year.value} value={year.value}>{year.label}</option>
                  ))}
                </datalist>
              </>
            ) : null}
            {filters.birthdayMode === "full" ? (
              <input
                type="date"
                aria-label="Data de nascimento"
                value={filters.birthdayDate}
                onChange={(event) => setFilters({ ...filters, birthdayDate: event.target.value })}
              />
            ) : null}
          </div>
          <button
            type="button"
            className={`btn btn-ghost filtros-func__limpar${activeFilterCount ? " is-ativo" : ""}`}
            disabled={!activeFilterCount}
            onClick={() => setFilters(initialEmployeeFilters)}
          >
            <X size={16} aria-hidden="true" />
            Limpar filtros
            {activeFilterCount ? <span className="filtros-func__qtd">{activeFilterCount}</span> : null}
          </button>
        </div>
        <div className="filtros-func__grupo">
          <span className="filtros-func__rotulo">Estrutura</span>
          <div className="filtros-func__campos">
            <MultiSelect
              label="Empresas"
              placeholder="Empresas"
              value={filters.companyIds}
              onChange={(companyIds) => setFilters({ ...filters, companyIds, departmentIds: [], sectorIds: [], subsectorIds: [], teamIds: [] })}
              options={data.companies.map((item) => ({ value: item.id, label: item.name }))}
            />
            <MultiSelect
              label="Departamentos"
              placeholder="Departamentos"
              value={filters.departmentIds}
              onChange={(departmentIds) => setFilters({ ...filters, departmentIds, sectorIds: [], subsectorIds: [] })}
              options={structureFilterOptions("department", [])}
            />
            <MultiSelect
              label="Setores"
              placeholder="Setores"
              value={filters.sectorIds}
              onChange={(sectorIds) => setFilters({ ...filters, sectorIds, subsectorIds: [] })}
              options={structureFilterOptions("sector", filters.departmentIds)}
            />
            <MultiSelect
              label="Subsetores"
              placeholder="Subsetores"
              value={filters.subsectorIds}
              onChange={(subsectorIds) => setFilters({ ...filters, subsectorIds })}
              options={structureFilterOptions("subsector", filters.sectorIds)}
            />
            <MultiSelect
              label="Equipes"
              placeholder="Equipes"
              value={filters.teamIds}
              onChange={(teamIds) => setFilters({ ...filters, teamIds })}
              options={teamOptions}
            />
            <MultiSelect
              label="Funções"
              placeholder="Funções"
              value={filters.roleValues}
              onChange={(roleValues) => setFilters({ ...filters, roleValues })}
              options={roleOptions}
            />
          </div>
        </div>
        <div className="filtros-func__grupo">
          <span className="filtros-func__rotulo">Pessoa</span>
          <div className="filtros-func__campos">
            <MultiSelect
              label="Funcionários"
              placeholder="Funcionários"
              value={filters.employeeIds}
              onChange={(employeeIds) => setFilters({ ...filters, employeeIds })}
              options={employeeOptions}
            />
            <MultiSelect
              label="CPF"
              placeholder="CPF"
              value={filters.cpfValues}
              onChange={(cpfValues) => setFilters({ ...filters, cpfValues })}
              options={cpfOptions}
            />
            <MultiSelect
              label="Username"
              placeholder="Username"
              value={filters.usernameValues}
              onChange={(usernameValues) => setFilters({ ...filters, usernameValues })}
              options={usernameOptions}
            />
            {!showTerminatedOnly ? (
              <MultiSelect
                label="Status"
                placeholder="Status"
                value={filters.statuses}
                onChange={(statuses) => setFilters({ ...filters, statuses })}
                options={[
                  { value: "active", label: "Ativo" },
                  { value: "leave", label: "Afastado" },
                  { value: "notice", label: "Aviso prévio" },
                ]}
              />
            ) : null}
            <MultiSelect
              label="Tipo de desligamento"
              placeholder="Tipo de desligamento"
              value={filters.terminationModes || []}
              onChange={(terminationModes) => setFilters({ ...filters, terminationModes })}
              options={Object.values(processModalities).map((label) => ({ value: label, label }))}
            />
            <MultiSelect
              label="Tipo de contrato"
              placeholder="Tipo de contrato"
              value={filters.employeeKinds}
              onChange={(employeeKinds) => setFilters({ ...filters, employeeKinds: employeeKinds as EmployeeKind[] })}
              options={[
                { value: "contract", label: employeeKindLabels.contract },
                { value: "company", label: employeeKindLabels.company },
                { value: "diarist", label: "Diarista" },
              ]}
            />
          </div>
        </div>
      </div>

      <div className="table-panel">
        <table className="data-table employee-table">
          <thead>
            <tr>
              <th>Funcionário</th>
              <th>Estrutura</th>
              <th>Função / Cargo</th>
              <th>{renderSensitiveColumnHeader("Jornada")}</th>
              <th>{renderSensitiveColumnHeader("Salário")}</th>
              <th>Situação</th>
              {!showTerminatedOnly ? <th>Ações</th> : null}
            </tr>
          </thead>
          <tbody>
            {paginatedEmployees.map((employee) => {
              const company = data.companies.find((item) => item.id === employee.companyId);
              const login = data.systemUsers.find((user) => user.employeeId === employee.id);
              const scheduledStatusText = employeeStatusScheduleText(employee);
              const displayStatus = getEmployeeDisplayStatus(employee);
              const processBadge = getEmployeeProcessBadge(employee);
              const isDismissalApproved = Boolean(employee.registrationData?.dismissalApprovedAt);
              const group = groupForCompany(employee.companyId);
              const sectorName = structureNameForEmployee(employee, "sector");
              const teamName = structureNameForEmployee(employee, "team");
              const responsibilityGroup = (employee.groupId ? storedGroupById.get(employee.groupId) : undefined) || group;
              const responsibilityTeamId = employeeGroupUnitSelection(responsibilityGroup, employee).teamUnitId;
              const responsibilityTeam = data.companyGroupUnits.find(unit => unit.id === responsibilityTeamId && unit.type === "team" && unit.active !== false);


              return (
                <tr key={employee.id} data-employee-terminated={displayStatus === "terminated" ? "true" : undefined} style={displayStatus === "terminated" ? { background: "rgba(220, 38, 38, 0.09)" } : undefined}>
                  <td>
                    <div className="employee-name-cell">
                      {processBadge ? <div className={`employee-process-badge is-${processBadge.tone}`}>{processBadge.label}</div> : null}
                      <div className="employee-name-cell-main">
                        <strong>{employee.name}</strong>
                        <span className="muted">{employee.registration} {login ? `· ${login.username}` : ""} · {employeeKindLabels[employeeKindOf(employee)]}</span>
                      </div>
                    </div>
                  </td>
                  <td>{company?.name ?? "-"}<br /><span className="muted">Grupo: {group?.name || (employee.companyId ? "Grupo macro" : "-")}</span><br /><span className="muted">{sectorName || "-"}</span><br /><span className="muted">Equipe: {teamName || "-"}</span>
                    {responsibilityTeam?.coordinatorEmployeeId === employee.id ? <div className="employee-team-owner is-assigned">
                      <UserCheck size={14} aria-hidden="true" />
                      <span>Encarregado da equipe</span>
                    </div> : null}
                  </td>
                  <td>{employee.role || "-"}<br /><span className="muted">{employee.position || "-"}</span></td>
                  <td>{renderSensitiveValue(<>{employee.workSchedule || "-"}<br /><span className="muted">{employee.weeklyHours || 0}h semanais</span></>, "Jornada")}</td>
                  <td>{renderSensitiveValue(formatCurrency(Number(employee.salary || 0)), "Salário")}</td>
                  <td>
                    {displayStatus === "notice" ? (
                      <span className="badge badge-warning">Aviso prévio</span>
                    ) : (
                      <span className={`badge ${badgeClass(displayStatus as EmployeeStatus)}`}>{labelStatus(displayStatus as EmployeeStatus)}</span>
                    )}
                    {employee.registrationData?.noticeStartDate && (employee.registrationData?.noticeEndDate || employee.registrationData?.noticeDate) ? (
                      <><br /><span className="muted">Aviso: {formatDate(employee.registrationData.noticeStartDate)} a {formatDate(employee.registrationData.noticeEndDate || employee.registrationData.noticeDate)}</span></>
                    ) : null}
                    {scheduledStatusText ? (
                      <><br /><span className="muted">{scheduledStatusText}</span></>
                    ) : null}
                  </td>
                  {!showTerminatedOnly ? (
                    <td>
                      <div className="table-actions" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "nowrap", whiteSpace: "nowrap" }}>
                        {canEditEmployees ? (
                          <>
                            <button type="button" title="Editar funcionário" disabled={isDismissalApproved || wizardOpen || confirmingAction} onClick={() => startEdit(employee)}><Pencil size={14} /></button>
                            <button type="button" title="Registrar alteração de cargo" disabled={isDismissalApproved || wizardOpen || confirmingAction} onClick={() => startPromotion(employee)}><Plus size={14} /></button>
                            {displayStatus !== "terminated" ? (
                              <button
                                type="button"
                                title="Agendar desativação"
                                aria-label="Agendar desativação"
                                disabled={confirmingAction || isDismissalApproved || hasActiveNoticeProcess(employee)}
                                onClick={() => deactivateEmployee(employee)}
                              ><Power size={16} /></button>
                            ) : null}
                          </>
                        ) : null}
                        {canDeleteEmployees ? (
                          <button type="button" title="Excluir funcionário" disabled={isDismissalApproved || confirmingAction} onClick={() => deleteEmployee(employee)}><Trash2 size={14} /></button>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              );
            })}
            {!filteredEmployees.length ? <tr><td colSpan={showTerminatedOnly ? 6 : 7}>Nenhum funcionário encontrado.</td></tr> : null}
          </tbody>
        </table>
      </div>

      <EmployeesPagination
        totalItems={filteredEmployees.length}
        pageStart={pageStart}
        pageEnd={pageEnd}
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />

      {!showTerminatedOnly ? (
        <div className="dashboard-grid">
          <article className="panel">
            <div className="panel-header"><h2 className="panel-title">Rascunhos</h2></div>
            <div className="module-list padded">
              {data.employeeDrafts.map((draft) => (
                <span className="module-pill" key={draft.id}>
                  <button className="table-action" type="button" disabled={wizardOpen || draftSaving} onClick={() => startDraft(draft.payload, draft.id, draft.step)}>
                    {draft.payload.name || "Rascunho sem nome"} · etapa {draft.step}
                  </button>
                  <button className="table-action" type="button" disabled={confirmingAction} onClick={() => deleteDraft(draft)}><Trash2 size={14} /> Apagar</button>
                </span>
              ))}
              {!data.employeeDrafts.length ? <p className="muted">Nenhum rascunho salvo.</p> : null}
            </div>
          </article>

          <article className="panel">
            <div className="panel-header"><h2 className="panel-title">Trajetória na empresa</h2></div>
            <div className="table-panel is-flat">
              <table className="data-table">
                <thead><tr><th>Data</th><th>Funcionário</th><th>Função / Cargo</th><th>{renderSensitiveColumnHeader("Salário")}</th><th>{renderSensitiveColumnHeader("Carga")}</th></tr></thead>
                <tbody>
                  {data.employeePromotions.filter(isRoleOrPositionRise).slice(0, 6).map((promotion) => {
                    const employee = data.employees.find((item) => item.id === promotion.employeeId);
                    return (
                      <tr key={promotion.id}>
                        <td>{formatDate(promotion.effectiveDate)}</td>
                        <td className="strong-cell">{employee?.name ?? "-"}</td>
                        <td>{renderTrajectoryRiseIndicator(promotion.employeeId)}</td>
                        <td>{renderSensitiveValue(`${formatCurrency(promotion.previousSalary)} → ${formatCurrency(promotion.newSalary)}`, "Salário")}</td>
                        <td>{renderSensitiveValue(`${promotion.previousWeeklyHours}h → ${promotion.newWeeklyHours}h`, "Carga")}</td>
                      </tr>
                    );
                  })}
                  {!data.employeePromotions.filter(isRoleOrPositionRise).length ? <tr><td colSpan={5}>Nenhuma evolução de cargo/função registrada.</td></tr> : null}
                </tbody>
              </table>
            </div>
          </article>
        </div>
      ) : null}

      {importarContasOpen ? <ImportarContasPagamento onClose={() => setImportarContasOpen(false)} /> : null}

      {exportModalOpen ? (
        <ModalPortal className="modal-backdrop" role="presentation">
          <form className="confirm-modal protected-password-modal" role="dialog" aria-modal="true" aria-labelledby="export-employees-title" onSubmit={submitExportWithSalary}>
            <div className="modal-header">
              <h2 id="export-employees-title">Exportar funcionarios</h2>
              <button className="icon-button" type="button" disabled={exportChecking} onClick={closeExportModal} aria-label="Fechar"><X size={18} /></button>
            </div>
            <p className="muted">Escolha se o Excel deve sair com a coluna de salário.</p>
            <div className="form-actions" style={{ justifyContent: "stretch" }}>
              <button className="btn btn-secondary" type="button" disabled={exportChecking} onClick={exportWithoutSalary}>
                Exportar sem salario
              </button>
            </div>
            <label className="field">
              Senha para exportar com salario
              <input
                autoComplete="current-password"
                disabled={exportChecking}
                type="password"
                value={exportPassword}
                onChange={(event) => {
                  setExportPassword(event.target.value);
                  setExportPasswordError("");
                }}
              />
            </label>
            {exportPasswordError ? <p className="form-error" role="alert">{exportPasswordError}</p> : null}
            <div className="form-actions">
              <button className="btn btn-ghost" type="button" disabled={exportChecking} onClick={closeExportModal}>Cancelar</button>
              <button className="btn btn-primary" type="submit" disabled={exportChecking}>{exportChecking ? "Conferindo..." : "Exportar com salário"}</button>
            </div>
          </form>
        </ModalPortal>
      ) : null}

      {sensitivePasswordModalOpen ? (
        <ModalPortal className="modal-backdrop" role="presentation">
          <form className="confirm-modal protected-password-modal" role="dialog" aria-modal="true" aria-labelledby="protected-password-title" onSubmit={submitSensitivePassword}>
            <div className="modal-header">
              <h2 id="protected-password-title">Confirmar senha</h2>
              <button className="icon-button" type="button" disabled={sensitivePasswordChecking} onClick={closeSensitivePasswordModal} aria-label="Fechar"><X size={18} /></button>
            </div>
            <label className="field">
              Senha do usuário
              <input
                autoComplete="current-password"
                autoFocus
                disabled={sensitivePasswordChecking}
                type="password"
                value={sensitivePassword}
                onChange={(event) => {
                  setSensitivePassword(event.target.value);
                  setSensitivePasswordError("");
                }}
              />
            </label>
            {sensitivePasswordError ? <p className="form-error" role="alert">{sensitivePasswordError}</p> : null}
            <div className="form-actions">
              <button className="btn btn-ghost" type="button" disabled={sensitivePasswordChecking} onClick={closeSensitivePasswordModal}>Cancelar</button>
              <button className="btn btn-primary" type="submit" disabled={sensitivePasswordChecking}>{sensitivePasswordChecking ? "Conferindo..." : "Confirmar"}</button>
            </div>
          </form>
        </ModalPortal>
      ) : null}

      {deactivationEmployee ? <ScheduleDeactivationModal employee={deactivationEmployee} initialQuickDismissal={initialQuickDismissal} onClose={() => setDeactivationEmployee(null)} /> : null}

      {wizardOpen ? (
        <ModalPortal className="modal-backdrop" role="presentation">
          <form className="modal-panel wizard-card" onSubmit={submitEmployee}>
            <div className="modal-header">
              <h2>{promotionMode ? "Promover funcionário" : editingEmployeeId ? "Editar funcionário" : "Novo funcionário"}</h2>
              <button className="icon-button" type="button" disabled={wizardSaving || draftSaving || pdfImporting} onClick={closeWizard} aria-label="Fechar"><X size={18} /></button>
            </div>

            <div className="wizard-steps">
              {wizardSteps.map((label, index) => {
                const targetStep = index + 1;
                return (
                  <button
                    key={label}
                    type="button"
                    className={step === targetStep ? "is-active" : ""}
                    disabled={wizardSaving || draftSaving || pdfImporting}
                    onClick={() => handleStepNavigation(targetStep)}
                  >
                    {targetStep}. {label}
                  </button>
                );
              })}
            </div>

            {step === 2 ? (
              <div className="form-grid employee-structure-grid">
                {form.employeeKind === "diarist" ? (
                  <label className="check-field is-wide-field"><input type="checkbox" checked={form.diaristUseStructure} onChange={(e) => setForm({ ...form, diaristUseStructure: e.target.checked, companyId: e.target.checked ? form.companyId : "", departmentId: e.target.checked ? form.departmentId : "", sectorId: e.target.checked ? form.sectorId : "", subsectorId: e.target.checked ? form.subsectorId : "", teamId: e.target.checked ? form.teamId : "" })} /> Vincular este diarista à estrutura da empresa</label>
                ) : null}
                {/* Mudanca: estes selects nao usam required; "Selecione" agora salva a estrutura em branco. */}
                <label className="field">Empresa<select disabled={structureFieldsDisabled} value={form.companyId} onChange={(e) => handleCompanyChange(e.target.value)}><option value="">Selecione</option>{data.companies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="field">Grupo empresarial<input readOnly value={selectedFormGroup?.name || (form.companyId ? "Grupo macro" : "Selecione a empresa")} /><small>Os campos abaixo usam a estrutura unificada do grupo.</small></label>
                <label className="field">Departamento<select disabled={structureFieldsDisabled} value={departmentSelectValue} onChange={(e) => handleDepartmentChange(e.target.value)}><option value="">Selecione</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <label className="field">Setor<select disabled={structureFieldsDisabled} value={sectorSelectValue} onChange={(e) => handleSectorChange(e.target.value)}><option value="">Selecione</option>{sectors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <label className="field">Subsetor<select disabled={structureFieldsDisabled} value={subsectorSelectValue} onChange={(e) => handleSubsectorChange(e.target.value)}><option value="">Nenhum</option>{subsectors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <div className="employee-team-field">
                  <label className="field">Equipe<select disabled={structureFieldsDisabled} value={teamSelectValue} onChange={(e) => handleTeamChange(e.target.value)}><option value="">Sem equipe</option>{teams.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  {teamSelectValue && selectedFormUsesGroupStructure ? (
                    <div role="status" className={`employee-team-owner${selectedTeamOwnerId ? " is-assigned" : ""}`} title="Definido na etapa 4 do grupo, em Empresas.">
                      <UserCheck size={15} aria-hidden="true" />
                      <span>{selectedTeamOwnerId
                        ? <><span className="employee-team-owner-label">Encarregado: </span>{selectedTeamOwner?.name || "Responsável não disponível"}{selectedTeamOwnerId === editingEmployeeId ? <span className="employee-team-owner-badge">Este funcionário</span> : null}</>
                        : "Sem encarregado definido"}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="employee-data-step">
                {!employeeKind ? (
                  <div className="employee-kind-panel is-wide-field">
                    <span>Tipo de funcionário</span>
                    <label><input type="radio" checked={form.employeeKind === "contract"} onChange={() => setForm({ ...form, employeeKind: "contract", registrationData: { ...(form.registrationData || {}), employeeKind: "contract" } })} /> {employeeKindLabels.contract}</label>
                    <label><input type="radio" checked={form.employeeKind === "company"} onChange={() => setForm({ ...form, employeeKind: "company", registrationData: { ...(form.registrationData || {}), employeeKind: "company" } })} /> {employeeKindLabels.company}</label>
                    <label><input type="radio" checked={form.employeeKind === "diarist"} onChange={() => setForm({ ...form, employeeKind: "diarist", createLogin: false, workScheduleDays: blankScheduleTemplate, registrationData: { ...(form.registrationData || {}), employeeKind: "diarist" } })} /> Diarista</label>
                  </div>
                ) : null}
                {formError ? <p className="field-error">{formError}</p> : null}

                {form.employeeKind === "contract" ? (
                  <div className="form-grid">
                    <label className="field">Matrícula<input value={form.registration ?? ""} onChange={(e) => setForm({ ...form, registration: e.target.value })} /></label>
                    <label className="field">Nome<input required value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value, username: form.username || suggestUsername(e.target.value) })} /></label>
                    <label className={`field${findCpfDuplicate(form.cpf) ? " is-invalid" : ""}`}>CPF<input value={form.cpf ?? ""} onChange={(e) => setForm({ ...form, cpf: e.target.value })} /></label>
                    <label className="field">Telefone<input value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
                    <label className="field">Data de nascimento<input type="date" value={form.registrationData?.birthDate ?? ""} onChange={(e) => setForm({ ...form, registrationData: { ...(form.registrationData || {}), employeeKind: "contract", birthDate: e.target.value } })} /></label>
                    <label className="field">Função<input value={form.role ?? ""} onChange={(e) => setForm({ ...form, role: e.target.value })} /></label>
                    <label className="field">Cargo<input value={form.position ?? ""} onChange={(e) => setForm({ ...form, position: e.target.value })} /></label>
                    <label className="field">Admissão<input type="date" value={form.admissionDate ?? todayISO()} onChange={(e) => setForm({ ...form, admissionDate: e.target.value })} /></label>
                  </div>
                ) : form.employeeKind === "diarist" ? (
                  <div className="form-grid">
                    <label className="field">Nome completo<input required value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                    <label className={`field${findCpfDuplicate(form.cpf) ? " is-invalid" : ""}`}>CPF<input required value={form.cpf ?? ""} onChange={(e) => setForm({ ...form, cpf: e.target.value })} /></label>
                    <label className="field">Telefone<input value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
                    <label className="field">Função exercida<input required value={form.role ?? ""} onChange={(e) => setForm({ ...form, role: e.target.value, position: e.target.value })} /></label>
                    <label className="field">Chave Pix ou dados bancários<input value={form.diaristBankDetails} onChange={(e) => setForm({ ...form, diaristBankDetails: e.target.value })} /></label>
                    <label className="field">Empresa ou equipe responsável<input value={form.diaristResponsible} onChange={(e) => setForm({ ...form, diaristResponsible: e.target.value })} /></label>
                    <label className="field">Obra, setor ou local de trabalho<input value={form.diaristWorkplace} onChange={(e) => setForm({ ...form, diaristWorkplace: e.target.value })} /></label>
                    <label className="field">Valor padrão da diária<input type="number" min="0" step="0.01" value={form.diaristDailyRate} onChange={(e) => setForm({ ...form, diaristDailyRate: Number(e.target.value) })} /></label>
                    <label className="field">Status<select value={form.status || "active"} onChange={(e) => setForm({ ...form, status: e.target.value as EmployeeStatus })}><option value="active">Ativo</option><option value="inactive">Inativo</option></select></label>
                    <label className="field is-wide-field">Observações<textarea rows={3} value={form.complement?.notes ?? ""} onChange={(e) => setComplement("notes", e.target.value)} /></label>
                  </div>
                ) : (
                  <>
                    <div
                      className={`employee-registration-import-box${isImportDragActive ? " is-drag-over" : ""}`}
                      onDragEnter={handleEmployeeImportDragEnter}
                      onDragOver={handleEmployeeImportDragOver}
                      onDragLeave={handleEmployeeImportDragLeave}
                      onDrop={handleEmployeeImportDrop}
                    >
                      <UserPlus size={22} />
                      <div>
                        <strong>{promotionMode ? "Anexe o novo registro de empregado" : "Importe o registro de empregado"}</strong>
                        <p>{promotionMode ? "Selecione o novo PDF do registro. O sistema faz a leitura, preenche os campos e guarda o documento no funcionário." : "Selecione o PDF do registro. Os campos abaixo serão preenchidos automaticamente e continuarão editáveis."}</p>
                        {employeeImportFileName ? (
                          <span>Arquivo importado: {employeeImportFileName}</span>
                        ) : isImportDragActive ? (
                          <span>Solte o arquivo PDF aqui.</span>
                        ) : (
                          <span>Nenhum arquivo importado. Arraste um PDF ou clique em Escolher PDF.</span>
                        )}
                      </div>
                      <label className="btn btn-secondary">
                        {pdfImporting ? "Importando..." : "Escolher PDF"}
                        <input disabled={pdfImporting || wizardSaving} type="file" accept=".pdf,application/pdf" onChange={(event) => handleEmployeeImportFile(event.target.files?.[0])} />
                      </label>
                      <a className="btn btn-ghost" aria-disabled={pdfImporting || wizardSaving} href={employeeRegistrationTemplate} target="_blank" rel="noreferrer">Modelo</a>
                    </div>
                    {employeeRegistrationSections.map((section) => renderCompanyRegistrationSection(section))}
                  </>
                )}
              </div>
            ) : null}

            {step === 3 ? (
              <div className="form-grid">
                <div className="schedule-table-wrap is-wide-field">
                  <table className="schedule-table">
                    <thead>
                      <tr>
                        <th>Dia</th>
                        <th>Trabalha</th>
                        <th>Entrada</th>
                        <th>Início intervalo</th>
                        <th>Fim intervalo</th>
                        <th>Saída</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(form.workScheduleDays || scheduleTemplate).map((day, index) => (
                        <tr key={day.day}>
                          <td className="strong-cell">{day.day}</td>
                          <td><input type="checkbox" checked={day.enabled} onChange={(e) => updateScheduleDay(index, { enabled: e.target.checked })} /></td>
                          <td><input type="time" value={day.start} disabled={!day.enabled} onChange={(e) => updateScheduleDay(index, { start: e.target.value })} /></td>
                          <td><input type="time" value={day.breakStart} disabled={!day.enabled} onChange={(e) => updateScheduleDay(index, { breakStart: e.target.value })} /></td>
                          <td><input type="time" value={day.breakEnd} disabled={!day.enabled} onChange={(e) => updateScheduleDay(index, { breakEnd: e.target.value })} /></td>
                          <td><input type="time" value={day.end} disabled={!day.enabled} onChange={(e) => updateScheduleDay(index, { end: e.target.value })} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <label className="field">Carga horária semanal<input type="number" value={form.weeklyHours ?? calculateWeeklyHours(form.workScheduleDays || [])} readOnly /></label>
                <label className="field" style={{ minWidth: 120 }}>
                  Salário
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input type="number" step="0.01" value={form.salary ?? 0} onChange={(e) => setForm({ ...form, salary: Number(e.target.value) })} style={{ flex: 1 }} />
                    <select value={form.salaryPeriod} onChange={(e) => setForm({ ...form, salaryPeriod: e.target.value as EmployeeWizardForm["salaryPeriod"] })} style={{ width: 92 }}>
                      <option value="mês">mês</option>
                      <option value="dia">dia</option>
                      <option value="hora">hora</option>
                      <option value="semana">semana</option>
                    </select>
                  </div>
                  {form.employeeKind !== "diarist" ? (
                    <SalaryTableHint functionNames={[form.position, form.role]} currentValue={form.salary} onUse={(value) => setForm((current) => ({ ...current, salary: value }))} />
                  ) : null}
                </label>
                <label className="field">E-mail<input value={form.complement?.email ?? ""} onChange={(e) => setComplement("email", e.target.value)} /></label>
                <label className="field">Contato de emergência<input value={form.complement?.emergencyContact ?? ""} onChange={(e) => setComplement("emergencyContact", e.target.value)} /></label>
                <label className="field is-wide-field">Observações<textarea value={form.complement?.notes ?? ""} onChange={(e) => setComplement("notes", e.target.value)} /></label>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="form-grid">
                <label className="check-field is-wide-field"><input type="checkbox" checked={form.createLogin} onChange={(e) => setForm({ ...form, createLogin: e.target.checked })} /> Criar login do funcionário agora</label>
                <label className="field">Username<input disabled={!form.createLogin} maxLength={7} value={form.username} onChange={(e) => setForm({ ...form, username: normalizeUsername(e.target.value) })} /></label>
                <label className="field">{editingLogin ? "Nova senha" : "Senha"}<input disabled={!form.createLogin} type="password" autoComplete="new-password" placeholder={editingLogin ? "Em branco = mantém a senha atual" : ""} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
                {editingLogin ? <VerSenhaLogin userId={editingLogin.id} /> : null}
                <label className="field is-wide-field">Acesso salvo<select disabled={!form.createLogin} value={form.permissionProfileId} onChange={(e) => setForm({ ...form, permissionProfileId: e.target.value })}><option value="">Selecione um acesso salvo</option>{permissionProfileOptions.map((profile) => <option value={profile.id} key={profile.id}>{profile.active === false ? `${profile.name} (inativo)` : profile.name}</option>)}</select></label>
                {!data.permissionProfiles.length ? <p className="muted is-wide-field">Crie um acesso salvo na tela de permissões antes de vincular login a funcionários.</p> : null}
              </div>
            ) : null}

            {step === 5 ? (
              <div className="review-box">
                <strong>{form.name}</strong>
                <span>{form.role || "-"} · {form.position || "-"}</span>
                <span>{form.workSchedule || "-"} · {form.weeklyHours || 0}h · {formatCurrency(Number(form.salary || 0))} / {form.salaryPeriod}</span>
                {form.employeeKind !== "diarist" ? (
                  <span style={{ display: "inline-flex", alignItems: "center", background: "color-mix(in srgb, #fef3c7 var(--tint-keep), var(--surface))", color: "color-mix(in srgb, #92400e var(--ink-keep), #e5e7eb)", border: "1px solid #facc15", borderRadius: 6, padding: "6px 10px", fontWeight: 600, width: "fit-content" }}>
                    Período de experiência: {form.experienceDays} dias
                  </span>
                ) : null}
                <span>{form.createLogin ? `Login: ${form.username}` : "Login pode ser criado depois"}</span>
                {selectedPromotions.length ? <span>{selectedPromotions.length} alteração(ões) de trajetória já registrada(s).</span> : null}
                {promotionMode ? <span>Fluxo de promoção: a trajetória só será registrada se houver mudança de função ou cargo.</span> : null}
              </div>
            ) : null}

            <div className="form-actions">
              <button className="btn btn-ghost" type="button" disabled={wizardSaving || draftSaving || pdfImporting} onClick={() => saveDraft(step)}><Save size={16} /> {draftSaving ? "Salvando..." : "Salvar rascunho"}</button>
              {step > 1 ? <button className="btn btn-ghost" type="button" disabled={wizardSaving || draftSaving || pdfImporting} onClick={() => setStep(step - 1)}><ChevronLeft size={16} /> Voltar</button> : null}
              {step < finalWizardStep ? <button className="btn btn-primary" type="button" disabled={wizardSaving || draftSaving || pdfImporting} onClick={handleAdvanceStep}>Avançar <ChevronRight size={16} /></button> : <button className="btn btn-primary" type="submit" disabled={wizardSaving || draftSaving || pdfImporting}><Check size={16} /> {wizardSaving ? "Finalizando..." : form.employeeKind === "diarist" ? "Salvar diarista" : promotionMode ? "Finalizar promoção" : "Finalizar"}</button>}
            </div>
          </form>
        </ModalPortal>
      ) : null}


      {confirmState ? (
        <ConfirmModal
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          destructive={Boolean(confirmState.impact)}
          disabled={confirmingAction}
          impact={confirmState.impact}
          onCancel={() => setConfirmState(null)}
          onConfirm={confirmAction}
        />
      ) : null}

      {undoState ? (
        <div className="undo-toast">
          <span>{undoState.message}</span>
          <button type="button" onClick={runUndo}><RotateCcw size={15} /> Desfazer alteração</button>
        </div>
      ) : null}
    </section>
  );
}
