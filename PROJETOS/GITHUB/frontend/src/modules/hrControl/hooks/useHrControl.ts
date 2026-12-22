import { collection, doc, limit, onSnapshot, orderBy, query, setDoc, where } from "firebase/firestore";
import { CalendarDays, ChartPie, Clock, DollarSign, FileText, HeartPulse, Stethoscope, Users } from "lucide-react";
import { firestore } from "@/services/firebase";
import {
  companyGroupForCompany as resolveCompanyGroupForCompany,
  dedupeStructureItems,
  primaryCompanyGroup,
  structureItemsForGroup,
} from "@/common/utils/groupStructure";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDomainData } from "@/hooks/useDomainData";
import { useAuth } from "@/hooks/useAuth";
import { cidDetailsForReport } from "@/modules/timekeeping/data/cidCatalog";
import { employeeEffectiveStatusForDate } from "@/modules/timekeeping/hooks/useTimekeepingModel";
import { cachedAbsenceDay, dayVersionsFrom, ensureAbsenceDays } from "@/modules/hrControl/utils/absenceDayCache";
import { employeesWithElevenConfirmedAbsences } from "@/modules/hrControl/utils/absenteeismStreak";
import { rollingMonthKeys } from "@/modules/hrControl/utils/rollingMonths";
import { monthComparisonWindow, relativePercentChange, shiftMonthClamped } from "@/modules/hrControl/utils/monthComparison";
import { isEmployeeTerminated } from "@/modules/employees/utils/employeeStatus";
import { loadHrPointRange } from "@/modules/hrControl/utils/hrPointCache";
import { employeeMatchesBaseFilters } from "@/modules/hrControl/utils/employeeCardScope";
import { readHrSession, writeHrSession, isHrSessionFresh, type CachedRange } from "@/modules/hrControl/utils/hrSessionCache";
import type { CompanyGroup, Employee, TimekeepingColumn, TimekeepingDayTable, TimeRecord, WorkScheduleDay } from "@/types/domain";
import { formatDate } from "@/utils/format";
import {
  absenceStatuses,
  settingsColumnKey,
  defaultUsefulMinutesByWeekday,
  absenceTypeLabels,
  absenceTypeColors,
  cidPieColors,
  monitoringPageSize,
  type AbsenceType,
  type CardId,
  type CardPreferences,
  type CardSettings,
  type MonthlyChartId,
  type MonthlyChartPreferences,
  type MonthlyChartSettings,
  type HrView,
  type HrAnalysisScope,
  type MonitoringRiskFilter,
  type HrDetailFilterSets,
  type UnjustifiedAbsenceRun,
  type DualChartRow,
  type CidEmployeeEntry,
  type HrMetricTrend,
  sanitizeMonthlyChartSettings,
  sanitizeCardSettings,
  sortOptions,
  normalizeSearch,
  normalizeCpf,
  employeeFunctionLabel,
  parseLocalDate,
  toISODate,
  localTodayISO,
  monthStartISO,
  addDays,
  dateRange,
  countCalendarDaysBetween,
  countAbsenteeismPersonDays,
  countCalendarDaysInYear,
  weekStartISO,
  buildHrTimekeepingSettingsByCompanyId,
  settingsForCompany,
  weekOptionsForRange,
  monthKey,
  monthLabel,
  monthChartLabel,
  formatInteger,
  formatDecimal,
  formatCompact,
  formatCurrencyCompact,
  formatHours,
  formatPercent,
  overtimeHours,
  isAbsenceRecord,
  classifyAbsence,
  recordCompanyId,
  recordDepartmentId,
  recordSectorId,
  recordSubsectorId,
  recordFunctionKey,
  recordDayTeamId,
  recordOrgUnit,
  type OrgUnitNames,
  employeeMatchesDetailFilters,
  recordMatchesDetailFilters,
  savedDayMatchesCompany,
  savedDayMatchesCompanyId,
  absenceLossValue,
  tooltipText,
  cardRecordType,
  matchesCardRecord,
  type CardWorkdayRule,
  matchesEmployeeKindSelection,
  countEmployeeRegistryMatches,
  microScreens,
  isHrView,
  isHrAnalysisScope,
  monitoringRiskMatches,
  isIsoDate,
  asStringArray,
  compareText,
  isUsefulSavedWorkday,
  type ClassifiedAbsence,
  type CidCategoryRow,
  type CidPieRow,
  type ChartRow,
  type MonthChartRow,
} from "@/modules/hrControl/domain/hrControlModel";
import { useHrControlFilters } from "@/modules/hrControl/hooks/useHrControlFilters";
import { useHrControlData } from "@/modules/hrControl/hooks/useHrControlData";

export function useHrControl() {

  const data = useDomainData();
  const { user } = useAuth();
  const [warmSession] = useState(() => readHrSession(user?.id));
  const sessionIsFresh = isHrSessionFresh(user?.id);
  const today = localTodayISO();
  const defaultStartDate = monthStartISO(today);
  const {
    periodMode,
    setPeriodMode,
    activeView,
    setActiveView,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    analysisScope,
    setAnalysisScope,
    selectedGroupId,
    setSelectedGroupId,
    companyIds,
    setCompanyIds,
    teamIds,
    setTeamIds,
    employeeIds,
    setEmployeeIds,
    functionKeys,
    setFunctionKeys,
    cpfValues,
    setCpfValues,
    departmentIds,
    setDepartmentIds,
    sectorIds,
    setSectorIds,
    subsectorIds,
    setSubsectorIds,
    weekKey,
    setWeekKey,
    absenceTypeFilters,
    setAbsenceTypeFilters,
    cidCategoryFilters,
    setCidCategoryFilters,
    selectedCidLabel,
    setSelectedCidLabel,
    monitoringPage,
    setMonitoringPage,
    monitoringRiskFilter,
    setMonitoringRiskFilter,
  } = useHrControlFilters({ today, defaultStartDate });
  const [sharedCardSettings, setSharedCardSettings] = useState<CardSettings>(() => sanitizeCardSettings(null));
  const [cardSettings, setCardSettings] = useState<CardSettings>(() => sanitizeCardSettings(null));
  const [sharedChartSettings, setSharedChartSettings] = useState<MonthlyChartSettings>(() => sanitizeMonthlyChartSettings(null));
  const [chartSettings, setChartSettings] = useState<MonthlyChartSettings>(() => sanitizeMonthlyChartSettings(null));
  const [editingChart, setEditingChart] = useState<MonthlyChartId | null>(null);
  const [draftChart, setDraftChart] = useState<MonthlyChartPreferences | null>(null);
  const [editingCard, setEditingCard] = useState<CardId | null>(null);
  const [draftCard, setDraftCard] = useState<CardPreferences | null>(null);
  const [plannedYear, setPlannedYear] = useState(() => Number(localTodayISO().slice(0, 4)));
  const [draftPlannedYear, setDraftPlannedYear] = useState(() => Number(localTodayISO().slice(0, 4)));
  const [savingShared, setSavingShared] = useState(false);
  const [sharedMessage, setSharedMessage] = useState("");
  const sharedLoaded = useRef(false);
  useEffect(() => {
    if (!firestore) return undefined;
    return onSnapshot(doc(firestore, "hrControlSettings", "sharedCards"), (snapshot) => {
      const next = sanitizeCardSettings(snapshot.data()?.cards);
      const nextCharts = sanitizeMonthlyChartSettings(snapshot.data()?.charts);
      setSharedCardSettings(next);
      setSharedChartSettings(nextCharts);
      // Do not replace a temporary view when another user edits the shared default.
      if (!sharedLoaded.current) { setCardSettings(next); setChartSettings(nextCharts); sharedLoaded.current = true; }
    }, (error) => { console.warn("Não foi possível carregar a visualização padrão.", error); });
  }, []);

  const [savedDayTables, setSavedDayTables] = useState<TimekeepingDayTable[]>(() => warmSession?.savedDayTables || []);
  const [savedDayTablesReady, setSavedDayTablesReady] = useState(Boolean(warmSession));
  const [savedDaysError, setSavedDaysError] = useState(false);
  const [annualSavedDayTables, setAnnualSavedDayTables] = useState<TimekeepingDayTable[]>(() => warmSession?.annualSavedDayTables || []);
  const [annualDaysStatus, setAnnualDaysStatus] = useState<"loading" | "ready" | "error">(warmSession?.annualLoadedYear === plannedYear ? "ready" : "loading");
  const [annualLoadedYear, setAnnualLoadedYear] = useState<number | null>(warmSession?.annualLoadedYear ?? null);
  const [savedDaysLoading, setSavedDaysLoading] = useState(!warmSession);
  useEffect(() => {
    if (warmSession && sessionIsFresh) {
      setSavedDayTables(warmSession.savedDayTables);
      setSavedDayTablesReady(true);
      setSavedDaysError(false);
      setSavedDaysLoading(false);
      return undefined;
    }

    setSavedDaysLoading(!savedDayTablesReady);
    if (!firestore) { setSavedDayTablesReady(false); setSavedDaysLoading(false); return undefined; }
    return onSnapshot(query(collection(firestore, "timekeepingDayTables"), orderBy("date", "desc"), limit(1000)),
      (snapshot) => {
        setSavedDayTables(snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }) as TimekeepingDayTable));
        setSavedDayTablesReady(true);
        setSavedDaysError(false);
        setSavedDaysLoading(false);
      },
      (error) => {
        console.warn("Não foi possível acompanhar os dias de ponto salvos para o Controle RH.", error);
        setSavedDayTablesReady(false);
        setSavedDaysError(true);
        setSavedDaysLoading(false);
      });
  }, [sessionIsFresh, warmSession]);

  // One date-index query for the selected year, subscribed only while Controle RH
  // is open. This avoids the 1000-row cap of the historical point list and updates
  // the annual bounds when a point day is saved by another user.
  useEffect(() => {
    if (annualLoadedYear !== plannedYear) {
      setAnnualDaysStatus("loading");
      setAnnualSavedDayTables([]);
    }
    if (!firestore) { setAnnualDaysStatus("error"); return undefined; }
    return onSnapshot(query(
      collection(firestore, "timekeepingDayTables"),
      where("date", ">=", `${plannedYear}-01-01`),
      where("date", "<=", `${plannedYear}-12-31`),
    ), (snapshot) => {
      setAnnualSavedDayTables(snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }) as TimekeepingDayTable));
      setAnnualLoadedYear(plannedYear);
      setAnnualDaysStatus("ready");
    }, (error) => {
      console.warn("Não foi possível consultar os dias de ponto salvos no ano.", error);
      setAnnualDaysStatus("error");
    });
  }, [plannedYear]);

  const [dataRevision, setDataRevision] = useState(0);
  const changedPointDatesRef = useRef<Set<string>>(new Set());
  const periodHandledRevision = useRef(0);
  const monthlyHandledRevision = useRef(0);
  const comparisonHandledRevision = useRef(0);
  const [startCalendarOpen, setStartCalendarOpen] = useState(false);
  const [endCalendarOpen, setEndCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => monthStartISO(startDate || today));
  const startCalendarRef = useRef<HTMLDivElement>(null);
  const endCalendarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!startCalendarOpen) return undefined;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!startCalendarRef.current?.contains(event.target as Node)) setStartCalendarOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setStartCalendarOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [startCalendarOpen]);

  useEffect(() => {
    if (!endCalendarOpen) return undefined;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!endCalendarRef.current?.contains(event.target as Node)) setEndCalendarOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEndCalendarOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [endCalendarOpen]);

  const calendarDays = useMemo(() => {
    const first = parseLocalDate(calendarMonth);
    const firstVisible = addDays(first, -first.getDay());
    return Array.from({ length: 42 }, (_, index) => toISODate(addDays(firstVisible, index)));
  }, [calendarMonth]);

  useEffect(() => {
    const onTimekeepingUpdate = (event: Event) => {
      const dates = (event as CustomEvent<{ dates?: string[] }>).detail?.dates || [];
      changedPointDatesRef.current = new Set(dates.filter(isIsoDate));
      setDataRevision((revision) => revision + 1);
    };
    window.addEventListener("timekeeping-data-updated", onTimekeepingUpdate);
    return () => window.removeEventListener("timekeeping-data-updated", onTimekeepingUpdate);
  }, []);

  useEffect(() => {
    if (periodMode !== "currentMonth") return undefined;
    const updateCurrentMonth = () => {
      const current = localTodayISO();
      setStartDate((previous) => previous === monthStartISO(current) ? previous : monthStartISO(current));
      setEndDate((previous) => previous === current ? previous : current);
    };
    window.addEventListener("focus", updateCurrentMonth);
    document.addEventListener("visibilitychange", updateCurrentMonth);
    return () => {
      window.removeEventListener("focus", updateCurrentMonth);
      document.removeEventListener("visibilitychange", updateCurrentMonth);
    };
  }, [periodMode]);

  // Equipes da coleção teams e da estrutura de grupos (companyGroupUnits), que vale desde 14/10.
  const teamById = useMemo(
    () => new Map<string, { name: string }>([
      ...data.teams.map((team) => [team.id, team] as const),
      ...data.companyGroupUnits.filter((unit) => unit.type === "team").map((unit) => [unit.id, unit] as const),
    ]),
    [data.companyGroupUnits, data.teams],
  );
  const orgUnitNames = useMemo<OrgUnitNames>(() => {
    const byType = (type: "department" | "sector" | "subsector", items: Array<{ id: string; name: string }>) => new Map([
      ...items.map((item) => [item.id, item.name?.trim() || ""] as const),
      ...data.companyGroupUnits.filter((unit) => unit.type === type).map((unit) => [unit.id, unit.name?.trim() || ""] as const),
    ]);
    return {
      departments: byType("department", data.departments),
      sectors: byType("sector", data.sectors),
      subsectors: byType("subsector", data.subsectors),
    };
  }, [data.companyGroupUnits, data.departments, data.sectors, data.subsectors]);
  // Grupo "por equipe" dos gráficos: a equipe do dia; sem equipe, o subsetor/setor/departamento.
  // A mesma chave vale para faltas, dias previstos e horas extras, para os percentuais baterem.
  const teamGroupFor = useCallback((record: TimeRecord | undefined, employee: Employee | undefined) => {
    const teamId = record ? recordDayTeamId(record, employee) : employee?.teamId || "";
    const teamName = record?.dayTeamName || teamById.get(teamId)?.name;
    if (teamName) return { key: teamName, label: teamName, detail: undefined as string | undefined };
    const unit = teamId ? null : recordOrgUnit(record, employee, orgUnitNames);
    if (!unit) return { key: "Sem equipe", label: "Sem equipe", detail: undefined as string | undefined };
    const detail = `Sem equipe · ${unit.level}`;
    return { key: `${detail}:${unit.name}`, label: unit.name, detail };
  }, [orgUnitNames, teamById]);
  const employeeById = useMemo(
    () => new Map(data.employees.map((employee) => [employee.id, employee])),
    [data.employees],
  );
  const groupOptions = useMemo(
    () => sortOptions(data.companyGroups
      .filter((group) => group.active !== false)
      .map((group) => ({ value: group.id, label: group.name }))),
    [data.companyGroups],
  );
  const defaultGroupId = useMemo(() => {
    const macroGroup = groupOptions.find((group) => {
      const name = normalizeSearch(group.label);
      return name.includes("grupo macro") || name.includes("macro");
    });
    return macroGroup?.value || groupOptions[0]?.value || "";
  }, [groupOptions]);
  const selectedGroupCompanyIds = useMemo(
    () => data.companyGroupCompanies
      .filter((relation) => relation.groupId === selectedGroupId)
      .map((relation) => relation.companyId),
    [data.companyGroupCompanies, selectedGroupId],
  );
  const selectedCompanyScopeIds = analysisScope === "group" ? selectedGroupCompanyIds : companyIds;
  const restrictCompanyScope = analysisScope === "group" ? Boolean(selectedGroupId) : true;
  const selectedCompanyIds = useMemo(() => new Set(selectedCompanyScopeIds), [selectedCompanyScopeIds]);
  const structureGroupsForScope = useMemo(() => {
    if (analysisScope === "group" && selectedGroupId) {
      return data.companyGroups.filter((group) => group.id === selectedGroupId && group.active !== false);
    }

    if (analysisScope === "company" && companyIds.length) {
      const byId = new Map<string, CompanyGroup>();
      companyIds.forEach((companyId) => {
        const group = resolveCompanyGroupForCompany(companyId, data.companyGroups, data.companyGroupCompanies)
          || primaryCompanyGroup(data.companyGroups, data.companyGroupCompanies);
        if (group) byId.set(group.id, group);
      });
      return Array.from(byId.values());
    }

    const primary = primaryCompanyGroup(data.companyGroups, data.companyGroupCompanies);
    return primary ? [primary] : [];
  }, [analysisScope, companyIds, data.companyGroupCompanies, data.companyGroups, selectedGroupId]);
  const structureDepartments = useMemo(() => dedupeStructureItems(
    structureGroupsForScope.flatMap((group) => structureItemsForGroup(
      data.departments,
      group,
      data.companyGroupCompanies,
      data.companies,
    )),
  ), [data.companies, data.companyGroupCompanies, data.departments, structureGroupsForScope]);
  const structureSectors = useMemo(() => dedupeStructureItems(
    structureGroupsForScope.flatMap((group) => structureItemsForGroup(
      data.sectors,
      group,
      data.companyGroupCompanies,
      data.companies,
    )),
  ), [data.companies, data.companyGroupCompanies, data.sectors, structureGroupsForScope]);
  const structureSubsectors = useMemo(() => dedupeStructureItems(
    structureGroupsForScope.flatMap((group) => structureItemsForGroup(
      data.subsectors,
      group,
      data.companyGroupCompanies,
      data.companies,
    )),
  ), [data.companies, data.companyGroupCompanies, data.subsectors, structureGroupsForScope]);
  const structureTeams = useMemo(() => dedupeStructureItems(
    structureGroupsForScope.flatMap((group) => structureItemsForGroup(
      data.teams,
      group,
      data.companyGroupCompanies,
      data.companies,
    )),
  ), [data.companies, data.companyGroupCompanies, data.teams, structureGroupsForScope]);
  const selectedTeamIds = useMemo(() => new Set(teamIds), [teamIds]);
  const selectedDepartmentIds = useMemo(() => new Set(departmentIds), [departmentIds]);
  const selectedSectorIds = useMemo(() => new Set(sectorIds), [sectorIds]);
  const selectedSubsectorIds = useMemo(() => new Set(subsectorIds), [subsectorIds]);
  const detailFilterSets = useMemo<HrDetailFilterSets>(() => ({
    employeeIds: new Set(employeeIds),
    functionKeys: new Set(functionKeys),
    cpfValues: new Set(cpfValues),
    departmentIds: selectedDepartmentIds,
    sectorIds: selectedSectorIds,
    subsectorIds: selectedSubsectorIds,
  }), [cpfValues, employeeIds, functionKeys, selectedDepartmentIds, selectedSectorIds, selectedSubsectorIds]);
  const selectedAbsenceTypes = useMemo(() => new Set(absenceTypeFilters), [absenceTypeFilters]);
  const selectedCidCategories = useMemo(() => new Set(cidCategoryFilters), [cidCategoryFilters]);
  const timekeepingSettingsByCompanyId = useMemo(
    () => buildHrTimekeepingSettingsByCompanyId(data.timekeepingColumns),
    [data.timekeepingColumns],
  );
  // A single calendar is shown per selected group/company. Dates marked as
  // holidays in any company within that scope are excluded only once.
  const annualHolidayDates = useMemo(() => {
    const companyIdsForCalendar = restrictCompanyScope
      ? Array.from(selectedCompanyIds)
      : data.companies.map((company) => company.id);
    const holidays = new Set<string>();
    if (!companyIdsForCalendar.length) {
      settingsForCompany("", timekeepingSettingsByCompanyId).holidays.forEach((date) => holidays.add(date));
    }
    companyIdsForCalendar.forEach((companyId) => {
      settingsForCompany(companyId, timekeepingSettingsByCompanyId).holidays.forEach((date) => holidays.add(date));
    });
    return holidays;
  }, [data.companies, restrictCompanyScope, selectedCompanyIds, timekeepingSettingsByCompanyId]);
  const annualPlannedDays = useMemo(
    () => countCalendarDaysInYear(plannedYear, cardSettings.planned.plannedWeekdays, annualHolidayDates),
    [annualHolidayDates, cardSettings.planned.plannedWeekdays, plannedYear],
  );
  const annualDaysReady = annualDaysStatus === "ready" && annualLoadedYear === plannedYear;
  const annualWorkedPeriod = useMemo(() => {
    const dates = Array.from(new Set(annualSavedDayTables
      .filter((table) => table.date?.startsWith(`${plannedYear}-`))
      .filter((table) => savedDayMatchesCompany(table, selectedCompanyIds, restrictCompanyScope))
      .map((table) => table.date))).sort();
    const first = dates[0] || "";
    const last = dates[dates.length - 1] || "";
    return { first, last, days: first && last
      ? countCalendarDaysBetween(first, last, cardSettings.planned.plannedWeekdays, annualHolidayDates) : 0 };
  }, [annualHolidayDates, annualSavedDayTables, cardSettings.planned.plannedWeekdays, plannedYear, restrictCompanyScope, selectedCompanyIds]);


  const invalidRange = Boolean(startDate && endDate && startDate > endDate);
  const weekOptions = useMemo(
    () => (invalidRange ? [] : weekOptionsForRange(startDate, endDate)),
    [endDate, invalidRange, startDate],
  );
  const activeDates = useMemo(
    () =>
      dateRange(startDate, endDate)
        .filter((date) => weekKey === "all" || weekStartISO(date) === weekKey),
    [endDate, startDate, weekKey],
  );
  const activeDateSet = useMemo(() => new Set(activeDates), [activeDates]);
  const activeSavedDayTables = useMemo(() => (
    savedDayTables
      .filter((table) => activeDateSet.has(table.date))
      .filter((table) => savedDayMatchesCompany(table, selectedCompanyIds, restrictCompanyScope))
  ), [activeDateSet, restrictCompanyScope, savedDayTables, selectedCompanyIds]);
  const savedDaySet = useMemo(() => new Set(activeSavedDayTables.map((table) => table.date)), [activeSavedDayTables]);
  const savedTablesByDate = useMemo(() => {
    const map = new Map<string, TimekeepingDayTable[]>();
    activeSavedDayTables.forEach((table) => {
      const current = map.get(table.date) || [];
      current.push(table);
      map.set(table.date, current);
    });
    return map;
  }, [activeSavedDayTables]);
  const savedActiveDates = useMemo(
    () => activeDates.filter((date) => savedDaySet.has(date)),
    [activeDates, savedDaySet],
  );

  const companyOptions = useMemo(
    () => sortOptions(data.companies.map((company) => ({ value: company.id, label: company.name }))),
    [data.companies],
  );
  const scopedEmployeesForOptions = useMemo(
    () => data.employees.filter((employee) => employeeMatchesBaseFilters(employee, selectedCompanyIds, restrictCompanyScope, selectedTeamIds, endDate, true)),
    [data.employees, endDate, restrictCompanyScope, selectedCompanyIds, selectedTeamIds],
  );
  const departmentOptions = useMemo(
    () =>
      sortOptions(
        structureDepartments
          .filter((department) => department.active !== false)
          .map((department) => ({ value: department.id, label: department.name })),
      ),
    [structureDepartments],
  );
  const sectorOptions = useMemo(
    () =>
      sortOptions(
        structureSectors
          .filter((sector) => sector.active !== false)
          .filter((sector) => !selectedDepartmentIds.size || selectedDepartmentIds.has(sector.departmentId))
          .map((sector) => ({ value: sector.id, label: sector.name })),
      ),
    [selectedDepartmentIds, structureSectors],
  );
  const subsectorOptions = useMemo(
    () =>
      sortOptions(
        structureSubsectors
          .filter((subsector) => subsector.active !== false)
          .filter((subsector) => !selectedDepartmentIds.size || selectedDepartmentIds.has(subsector.departmentId))
          .filter((subsector) => !selectedSectorIds.size || selectedSectorIds.has(subsector.sectorId))
          .map((subsector) => ({ value: subsector.id, label: subsector.name })),
      ),
    [selectedDepartmentIds, selectedSectorIds, structureSubsectors],
  );
  const functionOptions = useMemo(() => {
    const byKey = new Map<string, string>();
    scopedEmployeesForOptions.forEach((employee) => {
      const label = employeeFunctionLabel(employee);
      const key = normalizeSearch(label);
      if (key && !byKey.has(key)) byKey.set(key, label);
    });
    return sortOptions(Array.from(byKey.entries()).map(([value, label]) => ({ value, label })));
  }, [scopedEmployeesForOptions]);
  const cpfOptions = useMemo(() => {
    const byCpf = new Map<string, string>();
    scopedEmployeesForOptions.forEach((employee) => {
      const label = employee.cpf?.trim() || "";
      const value = normalizeCpf(label);
      if (value && !byCpf.has(value)) byCpf.set(value, label);
    });
    return sortOptions(Array.from(byCpf.entries()).map(([value, label]) => ({ value, label })));
  }, [scopedEmployeesForOptions]);
  const employeeOptions = useMemo(
    () =>
      sortOptions(
        scopedEmployeesForOptions
          .filter((employee) => !selectedDepartmentIds.size || selectedDepartmentIds.has(employee.departmentId))
          .filter((employee) => !selectedSectorIds.size || selectedSectorIds.has(employee.sectorId))
          .filter((employee) => !selectedSubsectorIds.size || selectedSubsectorIds.has(employee.subsectorId || ""))
          .filter((employee) => !functionKeys.length || functionKeys.includes(normalizeSearch(employeeFunctionLabel(employee))))
          .filter((employee) => !cpfValues.length || cpfValues.includes(normalizeCpf(employee.cpf)))
          .map((employee) => ({ value: employee.id, label: employee.name })),
      ),
    [cpfValues, functionKeys, scopedEmployeesForOptions, selectedDepartmentIds, selectedSectorIds, selectedSubsectorIds],
  );
  const teamOptions = useMemo(
    () =>
      sortOptions(
        structureTeams
          .map((team) => ({ value: team.id, label: team.name })),
      ),
    [structureTeams],
  );
  const absenceTypeOptions = useMemo<Array<{ value: string; label: string }>>(
    () =>
      Object.entries(absenceTypeLabels as Record<string, string>).map(([value, label]) => ({
        value,
        label: String(label),
      })),
    [],
  );
  const availableTeamIds = useMemo(
    () => new Set(teamOptions.map((option) => option.value)),
    [teamOptions],
  );
  const availableEmployeeIds = useMemo(
    () => new Set(employeeOptions.map((option) => option.value)),
    [employeeOptions],
  );
  const availableFunctionKeys = useMemo(
    () => new Set(functionOptions.map((option) => option.value)),
    [functionOptions],
  );
  const availableCpfValues = useMemo(
    () => new Set(cpfOptions.map((option) => option.value)),
    [cpfOptions],
  );
  const availableDepartmentIds = useMemo(
    () => new Set(departmentOptions.map((option) => option.value)),
    [departmentOptions],
  );
  const availableSectorIds = useMemo(
    () => new Set(sectorOptions.map((option) => option.value)),
    [sectorOptions],
  );
  const availableSubsectorIds = useMemo(
    () => new Set(subsectorOptions.map((option) => option.value)),
    [subsectorOptions],
  );
  const hasActiveFilters = Boolean(
    analysisScope !== "group" ||
    (defaultGroupId ? selectedGroupId !== defaultGroupId : Boolean(selectedGroupId)) ||
    teamIds.length ||
    employeeIds.length ||
    functionKeys.length ||
    cpfValues.length ||
    departmentIds.length ||
    sectorIds.length ||
    subsectorIds.length ||
    weekKey !== "all" ||
    absenceTypeFilters.length ||
    cidCategoryFilters.length ||
    startDate !== monthStartISO(today) ||
    endDate !== today,
  );

  useEffect(() => {
    if (analysisScope !== "group") return;
    if (!groupOptions.length) {
      if (selectedGroupId) setSelectedGroupId("");
      return;
    }

    if (!selectedGroupId || !groupOptions.some((option) => option.value === selectedGroupId)) {
      setSelectedGroupId(defaultGroupId);
    }
  }, [analysisScope, defaultGroupId, groupOptions, selectedGroupId]);

  useEffect(() => {
    setTeamIds([]);
    setEmployeeIds([]);
    setFunctionKeys([]);
    setCpfValues([]);
    setDepartmentIds([]);
    setSectorIds([]);
    setSubsectorIds([]);
  }, [analysisScope, selectedGroupId, companyIds]);

  useEffect(() => {
    setTeamIds((current) => current.filter((teamId) => availableTeamIds.has(teamId)));
  }, [availableTeamIds]);

  useEffect(() => {
    setDepartmentIds((current) => current.filter((departmentId) => availableDepartmentIds.has(departmentId)));
  }, [availableDepartmentIds]);

  useEffect(() => {
    setSectorIds((current) => current.filter((sectorId) => availableSectorIds.has(sectorId)));
  }, [availableSectorIds]);

  useEffect(() => {
    setSubsectorIds((current) => current.filter((subsectorId) => availableSubsectorIds.has(subsectorId)));
  }, [availableSubsectorIds]);

  useEffect(() => {
    setFunctionKeys((current) => current.filter((functionKey) => availableFunctionKeys.has(functionKey)));
  }, [availableFunctionKeys]);

  useEffect(() => {
    setCpfValues((current) => current.filter((cpfValue) => availableCpfValues.has(cpfValue)));
  }, [availableCpfValues]);

  useEffect(() => {
    setEmployeeIds((current) => current.filter((employeeId) => availableEmployeeIds.has(employeeId)));
  }, [availableEmployeeIds]);

  useEffect(() => {
    if (weekKey !== "all" && !weekOptions.some((option) => option.value === weekKey)) {
      setWeekKey("all");
    }
  }, [weekKey, weekOptions]);

  useEffect(() => {
    if (activeView !== "absenceTypes") setAbsenceTypeFilters([]);
    if (activeView !== "cids") setCidCategoryFilters([]);
  }, [activeView]);

  useEffect(() => {
    if (warmSession && sessionIsFresh) {
      setSavedDayTables(warmSession.savedDayTables);
      setSavedDayTablesReady(true);
      setSavedDaysError(false);
      setSavedDaysLoading(false);
      return undefined;
    }

    setSavedDaysLoading(!savedDayTablesReady);
    if (!firestore) { setSavedDayTablesReady(false); setSavedDaysLoading(false); return undefined; }
    return onSnapshot(query(collection(firestore, "timekeepingDayTables"), orderBy("date", "desc"), limit(1000)),
      (snapshot) => {
        setSavedDayTables(snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }) as TimekeepingDayTable));
        setSavedDayTablesReady(true);
        setSavedDaysError(false);
        setSavedDaysLoading(false);
      },
      (error) => {
        console.warn("Não foi possível acompanhar os dias de ponto salvos para o Controle RH.", error);
        setSavedDayTablesReady(false);
        setSavedDaysError(true);
        setSavedDaysLoading(false);
      });
  }, [sessionIsFresh, warmSession]);

  const customRangeActive = periodMode === "custom" && Boolean(startDate && endDate && startDate <= endDate);
  const monthAnchorDate = useMemo(() => customRangeActive ? endDate : savedDayTables.find((table) =>
    table.date <= today && savedDayMatchesCompany(table, selectedCompanyIds, restrictCompanyScope))?.date || today,
  [customRangeActive, endDate, restrictCompanyScope, savedDayTables, selectedCompanyIds, today]);
  const monthlyKeys = useMemo(() => {
    if (customRangeActive && startDate && endDate) {
      const months = new Set<string>();
      const cursor = new Date(`${startDate}T00:00:00`);
      const last = new Date(`${endDate}T00:00:00`);
      const monthCursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      while (monthCursor <= last) {
        months.add(`${monthCursor.getFullYear()}-${String(monthCursor.getMonth() + 1).padStart(2, "0")}`);
        monthCursor.setMonth(monthCursor.getMonth() + 1);
      }
      return Array.from(months);
    }
    return rollingMonthKeys(monthAnchorDate);
  }, [customRangeActive, endDate, monthAnchorDate, startDate]);
  const firstMonthlyKey = monthlyKeys[0] || monthKey(monthAnchorDate);
  const lastMonthlyKey = monthlyKeys[monthlyKeys.length - 1] || monthKey(monthAnchorDate);
  const monthlyStartDate = customRangeActive && startDate ? startDate : `${firstMonthlyKey}-01`;
  const monthlyRangeKey = `${user?.id || ""}:${monthlyStartDate}:${monthAnchorDate}`;
  const comparisonWindow = useMemo(() => monthComparisonWindow(startDate, endDate), [startDate, endDate]);
  const comparisonUsesMonthlyRange = comparisonWindow.previousStart >= monthlyStartDate &&
    comparisonWindow.previousStart <= monthAnchorDate;
  const comparisonRangeKey = `${user?.id || ""}:${comparisonWindow.previousStart}:${comparisonWindow.currentEnd}`;
  const dataState = useHrControlData({
    userId: user?.id,
    savedDayTablesReady,
    savedDayTables,
    startDate,
    endDate,
    monthAnchorDate,
    monthlyStartDate,
    comparisonWindow,
    monthlyRangeKey,
    comparisonRangeKey,
    activeView,
    warmSession,
    sessionIsFresh,
    dataRevision,
    changedPointDatesRef,
  });
  const {
    records,
    setRecords,
    recordsLoading,
    setRecordsLoading,
    loadedRecordsKey,
    setLoadedRecordsKey,
    recordsError,
    setRecordsError,
    monthlySavedDayTables,
    setMonthlySavedDayTables,
    monthlySavedDaysStatus,
    setMonthlySavedDaysStatus,
    monthlySavedDaysKey,
    setMonthlySavedDaysKey,
    monthlyRangeData,
    setMonthlyRangeData,
    comparisonSavedDayTables,
    setComparisonSavedDayTables,
    comparisonSavedDaysStatus,
    setComparisonSavedDaysStatus,
    comparisonSavedDaysKey,
    setComparisonSavedDaysKey,
    comparisonRangeData,
    setComparisonRangeData,
    streakPointData,
    setStreakPointData,
    periodRangeKey,
  } = dataState;

  const baseFilteredRecords = useMemo(
    () =>
      records.filter((record) => {
        const employee = employeeById.get(record.employeeId);
        const companyId = recordCompanyId(record, employee);
        const savedForCompany = (savedTablesByDate.get(record.date) || [])
          .some((table) => savedDayMatchesCompanyId(table, companyId));
        const teamId = recordDayTeamId(record, employee);
        return (
          savedForCompany &&
          (!restrictCompanyScope || selectedCompanyIds.has(companyId)) &&
          (!selectedTeamIds.size || selectedTeamIds.has(teamId)) &&
          recordMatchesDetailFilters(record, employee, detailFilterSets) &&
          (weekKey === "all" || weekStartISO(record.date) === weekKey)
        );
      }),
    [detailFilterSets, employeeById, records, restrictCompanyScope, savedTablesByDate, selectedCompanyIds, selectedTeamIds, weekKey],
  );

  // Os filtros "Tipo de falta" e "Categoria CID" também restringem os cartões
  // (o CID só se aplica aos atestados).
  const matchesTypeAndCidFilters = useCallback((record: TimeRecord) => {
    if (selectedAbsenceTypes.size) {
      const classification = classifyAbsence(record);
      if (!classification || !selectedAbsenceTypes.has(classification.type)) return false;
    }
    if (selectedCidCategories.size && record.status === "medical_certificate") {
      const details = cidDetailsForReport(record.cid || "");
      const category = details.hasCode ? details.category : `Sem CID - ${details.category}`;
      if (!selectedCidCategories.has(category)) return false;
    }
    return true;
  }, [selectedAbsenceTypes, selectedCidCategories]);
  const cardFilteredRecords = useMemo(
    () => baseFilteredRecords.filter(matchesTypeAndCidFilters),
    [baseFilteredRecords, matchesTypeAndCidFilters],
  );

  const classifiedRecords = useMemo(
    () =>
      baseFilteredRecords
        .map((record) => ({ record, classification: classifyAbsence(record) }))
        .filter((entry): entry is { record: TimeRecord; classification: ClassifiedAbsence } => Boolean(entry.classification)),
    [baseFilteredRecords],
  );
  const absenceTypeRecords = useMemo(
    () =>
      classifiedRecords.filter((entry) =>
        !selectedAbsenceTypes.size || selectedAbsenceTypes.has(entry.classification.type),
      ),
    [classifiedRecords, selectedAbsenceTypes],
  );

  const baseEmployees = useMemo(() => {
    const employees = data.employees.filter((employee) =>
      employeeMatchesBaseFilters(employee, selectedCompanyIds, restrictCompanyScope, selectedTeamIds, endDate) &&
      employeeMatchesDetailFilters(employee, detailFilterSets),
    );
    const byId = new Map(employees.map((employee) => [employee.id, employee]));

    if (selectedTeamIds.size) {
      baseFilteredRecords.forEach((record) => {
        const employee = employeeById.get(record.employeeId);
        if (employee && !byId.has(employee.id)) byId.set(employee.id, employee);
      });
    }

    return Array.from(byId.values());
  }, [baseFilteredRecords, data.employees, detailFilterSets, employeeById, endDate, restrictCompanyScope, selectedCompanyIds, selectedTeamIds]);
  // Unlike absence denominators, the employee card can explicitly include
  // terminated staff. Apply its status choice after company/team/date filtering.
  const employeeCardCandidates = useMemo(() => {
    const byId = new Map(data.employees
      .filter((employee) => employeeMatchesBaseFilters(employee, selectedCompanyIds, restrictCompanyScope, selectedTeamIds, endDate, true) &&
        employeeMatchesDetailFilters(employee, detailFilterSets))
      .map((employee) => [employee.id, employee]));
    baseEmployees.forEach((employee) => byId.set(employee.id, employee));
    return Array.from(byId.values());
  }, [baseEmployees, data.employees, detailFilterSets, endDate, restrictCompanyScope, selectedCompanyIds, selectedTeamIds]);
  // Situação do funcionário na data (desligado pelo processo, afastado ou ativo).
  const employeeStatusOn = useCallback((employee: Employee, date: string): "active" | "leave" | "terminated" => {
    if (employeeEffectiveStatusForDate(employee, date) === "terminated") return "terminated";
    return employee.status === "leave" ? "leave" : "active";
  }, []);
  const employeeRegistrySource = useMemo(() =>
    data.employees.filter((employee) => !isEmployeeTerminated(employee)),
    [data.employees],
  );

  const monthlySavedTablesByDate = useMemo(() => {
    const map = new Map<string, TimekeepingDayTable[]>();
    monthlySavedDayTables
      .filter((table) => savedDayMatchesCompany(table, selectedCompanyIds, restrictCompanyScope))
      .forEach((table) => map.set(table.date, [...(map.get(table.date) || []), table]));
    return map;
  }, [monthlySavedDayTables, restrictCompanyScope, selectedCompanyIds]);
  const monthlyFilteredRecords = useMemo(() => monthlyRangeData.records.filter((record) => {
    if (record.date < monthlyStartDate || record.date > monthAnchorDate) return false;
    const employee = employeeById.get(record.employeeId);
    const companyId = recordCompanyId(record, employee);
    return (monthlySavedTablesByDate.get(record.date) || []).some((table) => savedDayMatchesCompanyId(table, companyId)) &&
      (!restrictCompanyScope || selectedCompanyIds.has(companyId)) &&
      (!selectedTeamIds.size || selectedTeamIds.has(recordDayTeamId(record, employee))) &&
      recordMatchesDetailFilters(record, employee, detailFilterSets);
  }), [detailFilterSets, employeeById, monthAnchorDate, monthlyRangeData.records, monthlySavedTablesByDate,
    monthlyStartDate, restrictCompanyScope, selectedCompanyIds, selectedTeamIds]);
  const monthlyChartsReady = monthlyRangeData.status === "ready" && monthlyRangeData.key === monthlyRangeKey &&
    monthlySavedDaysStatus === "ready" && monthlySavedDaysKey === monthlyRangeKey;
  const comparisonReady = comparisonUsesMonthlyRange ? monthlyChartsReady
    : comparisonSavedDaysStatus === "ready" && comparisonSavedDaysKey === comparisonRangeKey &&
      comparisonRangeData.status === "ready" && comparisonRangeData.key === comparisonRangeKey;
  const comparisonDayTablesScoped = useMemo(() =>
    (comparisonUsesMonthlyRange ? monthlySavedDayTables : comparisonSavedDayTables)
      .filter((table) => table.date >= comparisonWindow.previousStart && table.date <= comparisonWindow.currentEnd)
      .filter((table) => savedDayMatchesCompany(table, selectedCompanyIds, restrictCompanyScope)),
  [comparisonUsesMonthlyRange, monthlySavedDayTables, comparisonSavedDayTables, comparisonWindow.previousStart,
    comparisonWindow.currentEnd, restrictCompanyScope, selectedCompanyIds]);
  const comparisonFilteredRecords = useMemo(() => {
    if (comparisonUsesMonthlyRange) return monthlyFilteredRecords.filter((record) =>
      record.date >= comparisonWindow.previousStart && record.date <= comparisonWindow.currentEnd);
    const manifests = new Map<string, TimekeepingDayTable[]>();
    comparisonDayTablesScoped.forEach((table) => manifests.set(table.date, [...(manifests.get(table.date) || []), table]));
    return comparisonRangeData.records.filter((record) => {
      const employee = employeeById.get(record.employeeId);
      const companyId = recordCompanyId(record, employee);
      return record.date >= comparisonWindow.previousStart && record.date <= comparisonWindow.currentEnd &&
        (manifests.get(record.date) || []).some((table) => savedDayMatchesCompanyId(table, companyId)) &&
        (!restrictCompanyScope || selectedCompanyIds.has(companyId)) &&
        (!selectedTeamIds.size || selectedTeamIds.has(recordDayTeamId(record, employee))) &&
        recordMatchesDetailFilters(record, employee, detailFilterSets);
    });
  }, [comparisonUsesMonthlyRange, monthlyFilteredRecords, comparisonWindow.previousStart,
    comparisonWindow.currentEnd, comparisonDayTablesScoped, comparisonRangeData.records, employeeById,
    restrictCompanyScope, selectedCompanyIds, selectedTeamIds, detailFilterSets]);
  const monthlyEmployees = useMemo(() => {
    const byId = new Map(data.employees
      .filter((employee) => employeeMatchesBaseFilters(employee, selectedCompanyIds, restrictCompanyScope, selectedTeamIds, monthAnchorDate) &&
        employeeMatchesDetailFilters(employee, detailFilterSets))
      .map((employee) => [employee.id, employee]));
    if (selectedTeamIds.size) monthlyFilteredRecords.forEach((record) => {
      const employee = employeeById.get(record.employeeId);
      if (employee) byId.set(employee.id, employee);
    });
    return Array.from(byId.values());
  }, [data.employees, detailFilterSets, employeeById, monthAnchorDate, monthlyFilteredRecords,
    restrictCompanyScope, selectedCompanyIds, selectedTeamIds]);

  const monitoringReferenceDate = useMemo(() => {
    const savedDates = [...savedDayTables, ...annualSavedDayTables]
      .map((table) => table.date)
      .filter(Boolean)
      .sort((left, right) => right.localeCompare(left));
    return savedDates[0] || endDate;
  }, [annualSavedDayTables, endDate, savedDayTables]);

  // A sequência de faltas confirmadas do card de absenteísmo é ancorada na
  // data final filtrada. Assim a exclusão acompanha o recorte selecionado,
  // mesmo quando existirem pontos salvos depois dele.
  const streakDatesByEmployee = useMemo(() => {
    const tables = [...savedDayTables, ...annualSavedDayTables]
      .filter((table) => table.date <= endDate)
      .sort((left, right) => right.date.localeCompare(left.date));
    const byEmployee = new Map<string, string[]>();
    baseEmployees.forEach((employee) => {
      const dates: string[] = [];
      const seen = new Set<string>();
      for (const table of tables) {
        if (employee.admissionDate && table.date < employee.admissionDate) break;
        if (seen.has(table.date) || !savedDayMatchesCompanyId(table, employee.companyId) ||
          !isUsefulSavedWorkday(employee, table.date, timekeepingSettingsByCompanyId)) continue;
        seen.add(table.date);
        dates.push(table.date);
        if (dates.length === 11) break;
      }
      if (dates.length === 11) byEmployee.set(employee.id, dates);
    });
    return byEmployee;
  }, [annualSavedDayTables, baseEmployees, endDate, savedDayTables, timekeepingSettingsByCompanyId]);
  const streakDates = useMemo(() =>
    Array.from(new Set(Array.from(streakDatesByEmployee.values()).flat())).sort(),
  [streakDatesByEmployee]);
  const streakDatesKey = streakDates.join(",");
  // 06/11 (custo C3): antes abria listener do ponto INTEIRO de cada data da
  // sequência (~15 dias × ~380 registros, escutando sem parar). Agora busca só
  // as faltas de cada dia, com cache por versão do dia salvo (mesmo do Abandono).
  const streakVersionByDate = useMemo(
    () => dayVersionsFrom(savedDayTables, annualSavedDayTables),
    [annualSavedDayTables, savedDayTables],
  );
  const streakVersionsKey = streakDates.map((date) => `${date}${streakVersionByDate.get(date) || ""}`).join(",");
  // 22/12/2026: a sequência só serve quando o % Absenteísmo exclui quem abandonou
  // (card só com Falta + "considerar faltas consecutivas"), salvo ou no rascunho
  // da configuração. Fora disso não busca nada e o card não fica esperando.
  const exclusaoPorSequencia = (settings: CardPreferences | null) => Boolean(settings &&
    settings.types.includes("confirmed") && !settings.types.includes("certificate") && settings.considerConsecutiveAbsences);
  const precisaSequencia = exclusaoPorSequencia(cardSettings.absenteeism) ||
    (editingCard === "absenteeism" && exclusaoPorSequencia(draftCard));
  useEffect(() => {
    if (!savedDayTablesReady) return undefined;
    if (!precisaSequencia) {
      // Chave própria: se a regra for ligada depois, busca de verdade.
      setStreakPointData({ key: "desligada", status: "ready", records: [] });
      return undefined;
    }
    if (!streakDates.length) {
      setStreakPointData({ key: streakDatesKey, status: "ready", records: [] });
      return undefined;
    }
    let active = true;
    setStreakPointData((current) => current.key === streakDatesKey && current.status === "ready"
      ? current : { key: streakDatesKey, status: "loading", records: [] });
    ensureAbsenceDays(streakDates, streakVersionByDate)
      .then(() => {
        if (!active) return;
        const records = streakDates.flatMap((date) => (cachedAbsenceDay(date)?.employeeIds || [])
          .map((employeeId) => ({ employeeId, date, status: "absence_confirmed" }) as TimeRecord));
        setStreakPointData({ key: streakDatesKey, status: "ready", records });
      })
      .catch((error) => {
        console.warn("Não foi possível consultar as faltas usadas na sequência de faltas.", error);
        if (active) setStreakPointData({ key: streakDatesKey, status: "error", records: [] });
      });
    return () => { active = false; };
    // streakVersionsKey resume as datas e as versões de cada dia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedDayTablesReady, streakVersionsKey, precisaSequencia]);
  const excludedFromAbsenteeism = useMemo(() => {
    if (!savedDayTablesReady || streakPointData.status !== "ready" || streakPointData.key !== streakDatesKey) return new Set<string>();
    return employeesWithElevenConfirmedAbsences(streakDatesByEmployee, streakPointData.records);
  }, [savedDayTablesReady, streakDatesByEmployee, streakDatesKey, streakPointData]);
  const absenteeismStreakReady = savedDayTablesReady &&
    (!precisaSequencia || (streakPointData.status === "ready" && streakPointData.key === streakDatesKey));

  const recordByEmployeeDate = useMemo(() => {
    const map = new Map<string, TimeRecord>();
    baseFilteredRecords.forEach((record) => {
      map.set(`${record.employeeId}:${record.date}`, record);
    });
    return map;
  }, [baseFilteredRecords]);

  // O monitoramento deve refletir apenas quem ainda integra a folha de ponto
  // na data final consultada. Registros históricos de desligados são mantidos
  // para os demais indicadores, mas não geram alerta de ausência consecutiva.
  const activeMonitoringEmployeeIds = useMemo(
    () => new Set(
      data.employees
        .filter((employee) => employeeEffectiveStatusForDate(employee, monitoringReferenceDate) === "active")
        .map((employee) => employee.id),
    ),
    [data.employees, monitoringReferenceDate],
  );

  const expectedWorkDays = useMemo(() => {
    const byTeam = new Map<string, number>();
    const teamGroups = new Map<string, { label: string; detail?: string }>();
    const byMonth = new Map<string, number>();
    const byEmployee = new Map<string, number>();
    const savedUsefulDates = new Set<string>();
    let total = 0;

    baseEmployees.forEach((employee) => {
      activeDates.forEach((date) => {
        if (employee.admissionDate && employee.admissionDate > date) return;
        if (!isUsefulSavedWorkday(employee, date, timekeepingSettingsByCompanyId)) return;

        const record = recordByEmployeeDate.get(`${employee.id}:${date}`);
        const teamId = record ? recordDayTeamId(record, employee) : employee.teamId || "";
        if (selectedTeamIds.size && !selectedTeamIds.has(teamId)) return;

        const group = teamGroupFor(record, employee);
        const month = monthKey(date);
        total += 1;
        byEmployee.set(employee.id, (byEmployee.get(employee.id) || 0) + 1);
        savedUsefulDates.add(date);
        byTeam.set(group.key, (byTeam.get(group.key) || 0) + 1);
        teamGroups.set(group.key, group);
        byMonth.set(month, (byMonth.get(month) || 0) + 1);
      });
    });

    return { total, savedUsefulDateCount: savedUsefulDates.size, byTeam, teamGroups, byMonth, byEmployee };
  }, [
    activeDates,
    baseEmployees,
    recordByEmployeeDate,
    selectedTeamIds,
    teamGroupFor,
    timekeepingSettingsByCompanyId,
  ]);

  // Quadros por equipe (22/12/2026): o título diz "faltas + atestados", mas
  // contavam também folga, férias e afastamento, e em qualquer dia (inclusive
  // sábado, domingo e feriado), enquanto o divisor só tem dias úteis. Daí o
  // % passava de 100. Agora: só falta e atestado, nos mesmos dias úteis do divisor.
  const teamMissedRecords = useMemo(
    () => classifiedRecords.filter(({ record, classification }) => {
      if (classification.type !== "confirmed" && classification.type !== "certificate") return false;
      const employee = employeeById.get(record.employeeId);
      return Boolean(employee) && isUsefulSavedWorkday(employee!, record.date, timekeepingSettingsByCompanyId);
    }),
    [classifiedRecords, employeeById, timekeepingSettingsByCompanyId],
  );

  const unjustifiedAbsenceRuns = useMemo<UnjustifiedAbsenceRun[]>(() => {
    // Status por funcionário → data, agrupado numa passada (antes cada funcionário varria todos os registros).
    const statusByEmployee = new Map<string, Map<string, string>>();
    records.forEach((record) => {
      if (record.date > monitoringReferenceDate) return;
      if (!activeMonitoringEmployeeIds.has(record.employeeId)) return;
      const employee = employeeById.get(record.employeeId);
      if (!employee || !isUsefulSavedWorkday(employee, record.date, timekeepingSettingsByCompanyId)) return;
      if (!record.date) return;
      let statusByDate = statusByEmployee.get(record.employeeId);
      if (!statusByDate) {
        statusByDate = new Map();
        statusByEmployee.set(record.employeeId, statusByDate);
      }
      statusByDate.set(record.date, record.status);
    });

    const runs: UnjustifiedAbsenceRun[] = [];
    activeMonitoringEmployeeIds.forEach((employeeId) => {
      const statusByDate = statusByEmployee.get(employeeId);
      if (!statusByDate) return;
      // Falta pendente de confirmação não soma nem corta a sequência (mesma regra do processo de abandono).
      const dates = Array.from(statusByDate.keys())
        .filter((date) => statusByDate.get(date) !== "absence_pending")
        .sort()
        .reverse();

      if (!dates.length) return;
      const latestDate = dates[0];
      const latestStatus = statusByDate.get(latestDate);
      if (latestStatus !== "absence_confirmed") return;

      let streak = 0;
      const confirmedDates: string[] = [];
      for (const date of dates) {
        const status = statusByDate.get(date);
        if (status === "absence_confirmed") {
          streak += 1;
          confirmedDates.push(date);
          continue;
        }
        break;
      }

      if (streak > 0) {
        const runStartDate = confirmedDates[confirmedDates.length - 1];
        const runEndDate = confirmedDates[0];
        runs.push({
          employeeId,
          employeeName: employeeById.get(employeeId)?.name || "Funcionário removido",
          startDate: runStartDate,
          endDate: runEndDate,
          days: streak,
          recurringAbsencesInMonth: streak,
        });
      }
    });

    return runs.sort((left, right) => right.days - left.days || compareText(left.employeeName, right.employeeName));
  }, [activeMonitoringEmployeeIds, employeeById, monitoringReferenceDate, records, timekeepingSettingsByCompanyId]);

  const filteredMonitoringRuns = useMemo(
    () => unjustifiedAbsenceRuns.filter((run) => monitoringRiskMatches(run, monitoringRiskFilter)),
    [monitoringRiskFilter, unjustifiedAbsenceRuns],
  );

  const absenceMonitoringChartRows = useMemo<ChartRow[]>(
    () => filteredMonitoringRuns.slice(0, 20).map((run) => ({
      label: run.employeeName,
      value: run.days,
      detail: `${formatDate(run.startDate)} a ${formatDate(run.endDate)}`,
      color: run.days >= 30 ? "#d94f5c" : run.days >= 10 ? "#d59a22" : "#ec6b35",
    })),
    [filteredMonitoringRuns],
  );

  const absenceMonitoringPieRows = useMemo<ChartRow[]>(() => [
    { label: "Recorrência: 3 a 9 dias", value: filteredMonitoringRuns.filter((run) => run.days >= 3 && run.days < 10).length, color: "#ec6b35" },
    { label: "Alerta: 10 a 29 dias", value: filteredMonitoringRuns.filter((run) => run.days >= 10 && run.days < 30).length, color: "#d59a22" },
    { label: "Abandono: 30+ dias", value: filteredMonitoringRuns.filter((run) => run.days >= 30).length, color: "#d94f5c" },
  ], [filteredMonitoringRuns]);

  const monitoringTotalPages = useMemo(
    () => Math.max(1, Math.ceil(filteredMonitoringRuns.length / monitoringPageSize)),
    [filteredMonitoringRuns.length],
  );
  const monitoringCurrentPage = Math.min(monitoringPage, monitoringTotalPages);
  const monitoringFirstItem = (monitoringCurrentPage - 1) * monitoringPageSize;
  const monitoringVisibleRuns = useMemo(
    () => filteredMonitoringRuns.slice(monitoringFirstItem, monitoringFirstItem + monitoringPageSize),
    [filteredMonitoringRuns, monitoringFirstItem],
  );
  const monitoringFromItem = filteredMonitoringRuns.length ? monitoringFirstItem + 1 : 0;
  const monitoringToItem = filteredMonitoringRuns.length
    ? Math.min(monitoringFirstItem + monitoringVisibleRuns.length, filteredMonitoringRuns.length)
    : 0;

  useEffect(() => {
    if (monitoringPage !== monitoringCurrentPage) {
      setMonitoringPage(monitoringCurrentPage);
    }
  }, [monitoringCurrentPage, monitoringPage]);

  function toggleMonitoringRiskFilter(filter: Exclude<MonitoringRiskFilter, "all">) {
    setMonitoringRiskFilter((current) => current === filter ? "all" : filter);
    setMonitoringPage(1);
  }

  const overtimeByTeam = useMemo<ChartRow[]>(() => {
    const totals = new Map<string, ChartRow>();

    baseFilteredRecords.forEach((record) => {
      const hours = overtimeHours(record);
      if (hours <= 0) return;
      // Sem equipe: cada subsetor/setor/departamento aparece com as suas horas, em vez de um "Sem equipe" único.
      const group = teamGroupFor(record, employeeById.get(record.employeeId));
      const current = totals.get(group.key) || { id: group.key, label: group.label, value: 0, detail: group.detail, color: group.detail ? "#93c7ee" : "#b9ee93" };
      current.value += hours;
      totals.set(group.key, current);
    });

    // Sem corte: a lista rola, e as unidades sem equipe com poucas horas também precisam aparecer.
    return Array.from(totals.values())
      .sort((left, right) => right.value - left.value || compareText(left.label, right.label));
  }, [baseFilteredRecords, employeeById, teamGroupFor]);

  // HE por mês (22/12/2026): somava só os pontos do período filtrado, mas
  // abria uma barra para cada mês com ponto salvo, e os meses de fora
  // apareciam com 0:00. Agora soma os 12 meses carregados para os gráficos
  // mensais, só nos meses que têm ponto salvo.
  const overtimeByMonth = useMemo<ChartRow[]>(() => {
    const totals = new Map<string, number>();
    monthlySavedDayTables
      .filter((table) => savedDayMatchesCompany(table, selectedCompanyIds, restrictCompanyScope))
      .forEach((table) => totals.set(monthKey(table.date), totals.get(monthKey(table.date)) || 0));
    monthlyFilteredRecords.forEach((record) => {
      if (weekKey !== "all" && weekStartISO(record.date) !== weekKey) return;
      const hours = overtimeHours(record);
      if (hours <= 0) return;
      const key = monthKey(record.date);
      totals.set(key, (totals.get(key) || 0) + hours);
    });
    return Array.from(totals.keys())
      .sort((left, right) => left.localeCompare(right))
      .slice(-12)
      .map((key) => ({ id: key, label: monthLabel(key), value: totals.get(key) || 0, color: "#1f95ed" }));
  }, [monthlyFilteredRecords, monthlySavedDayTables, restrictCompanyScope, selectedCompanyIds, weekKey]);

  const teamAbsenceRows = useMemo<ChartRow[]>(() => {
    const totals = new Map<string, ChartRow>();

    teamMissedRecords.forEach(({ record }) => {
      const group = teamGroupFor(record, employeeById.get(record.employeeId));
      const current = totals.get(group.key) || { label: group.label, detail: group.detail, value: 0, color: group.detail ? "#93c7ee" : "#59e4a2" };
      current.value += 1;
      totals.set(group.key, current);
    });

    // Sem corte: a lista rola, e as unidades sem equipe também precisam aparecer.
    return Array.from(totals.values())
      .sort((left, right) => right.value - left.value || compareText(left.label, right.label));
  }, [teamMissedRecords, employeeById, teamGroupFor]);

  const teamAbsencePercentRows = useMemo<ChartRow[]>(() => {
    const missedByTeam = new Map<string, number>();
    const groups = new Map(expectedWorkDays.teamGroups);

    teamMissedRecords.forEach(({ record }) => {
      const group = teamGroupFor(record, employeeById.get(record.employeeId));
      missedByTeam.set(group.key, (missedByTeam.get(group.key) || 0) + 1);
      groups.set(group.key, group);
    });

    const keys = new Set([...missedByTeam.keys(), ...expectedWorkDays.byTeam.keys()]);
    return Array.from(keys)
      .map((key) => {
        const missed = missedByTeam.get(key) || 0;
        const worked = expectedWorkDays.byTeam.get(key) || 0;
        const group = groups.get(key);
        const counts = `${formatInteger(missed)} falta(s) + atestado(s) / ${formatInteger(worked)} dia(s) previsto(s)`;
        return {
          label: group?.label || key,
          value: worked ? (missed / worked) * 100 : 0,
          detail: group?.detail ? `${group.detail} — ${counts}` : counts,
          color: group?.detail ? "#93c7ee" : "#1f95ed",
        };
      })
      .filter((row) => row.value > 0)
      .sort((left, right) => right.value - left.value || compareText(left.label, right.label));
  }, [teamMissedRecords, employeeById, expectedWorkDays, teamGroupFor]);

  // Divisor dos gráficos mensais (22/12/2026): mesma conta de funcionário × dia
  // do card % Absenteísmo. Antes contava só quem está empregado HOJE (as faltas
  // de quem saiu depois entravam no numerador e o % dos meses passados subia),
  // contava dias de férias/afastamento e dias sem ponto salvo.
  const monthlyExpectedDaysByMonth = useMemo(() => {
    const totals = new Map<string, number>();
    const employees = new Map(data.employees
      .filter((employee) => employeeMatchesBaseFilters(employee, selectedCompanyIds, restrictCompanyScope, selectedTeamIds, monthAnchorDate, true) &&
        employeeMatchesDetailFilters(employee, detailFilterSets))
      .map((employee) => [employee.id, employee]));
    if (selectedTeamIds.size) monthlyFilteredRecords.forEach((record) => {
      const employee = employeeById.get(record.employeeId);
      if (employee) employees.set(employee.id, employee);
    });
    const recordByDay = new Map(monthlyFilteredRecords.map((record) => [`${record.employeeId}:${record.date}`, record]));
    const datesByMonth = new Map<string, string[]>();
    dateRange(monthlyStartDate, monthAnchorDate)
      .filter((date) => monthlySavedTablesByDate.has(date))
      .forEach((date) => datesByMonth.set(monthKey(date), [...(datesByMonth.get(monthKey(date)) || []), date]));
    datesByMonth.forEach((dates, key) => totals.set(key, countAbsenteeismPersonDays({
      employees: Array.from(employees.values()),
      dates,
      plannedWeekdays: cardSettings.planned.plannedWeekdays,
      holidays: annualHolidayDates,
      recordByDay,
      teamIds: selectedTeamIds,
      isEmployedOn: (employee, date) => employeeEffectiveStatusForDate(employee, date) !== "terminated",
    })));
    return totals;
  }, [annualHolidayDates, cardSettings.planned.plannedWeekdays, data.employees, detailFilterSets, employeeById,
    monthAnchorDate, monthlyFilteredRecords, monthlySavedTablesByDate, monthlyStartDate, restrictCompanyScope,
    selectedCompanyIds, selectedTeamIds]);

  // Gráficos mensais: falta/atestado só em dia útil (dias previstos do card "Dias previstos", sem feriado).
  const monthlyWorkday = useMemo<CardWorkdayRule>(
    () => ({ weekdays: cardSettings.planned.plannedWeekdays, holidays: annualHolidayDates }),
    [annualHolidayDates, cardSettings.planned.plannedWeekdays],
  );
  const buildMonthlyRows = (settings: MonthlyChartPreferences): MonthChartRow[] => {
    const months = new Map(monthlyKeys.map((key) => [key, {
      key, label: monthChartLabel(key), byType: {} as Record<string, number>,
      missedDays: 0, workedDays: monthlyExpectedDaysByMonth.get(key) || 0, percent: 0,
    }]));
    monthlyFilteredRecords.forEach((record) => {
      if (!matchesCardRecord(record, settings, monthlyWorkday)) return;
      const type = cardRecordType(record);
      const row = months.get(monthKey(record.date));
      if (row && type) row.byType[type] = (row.byType[type] || 0) + 1;
    });
    // Mês sem nenhum dia útil de ponto salvo sai do gráfico (22/12/2026): antes
    // de julho/2026 não há ponto no sistema, e a barra zerada parecia queda.
    const savedMonths = new Set(monthlySavedDayTables.map((table) => monthKey(table.date)));
    return Array.from(months.values()).filter((row) => savedMonths.has(row.key)).map((row) => {
      const missedDays = Object.values(row.byType).reduce((sum, count) => sum + count, 0);
      return { ...row, missedDays, percent: row.workedDays ? missedDays / row.workedDays * 100 : 0 };
    });
  };
  const monthlyCountRows = useMemo(() => buildMonthlyRows(chartSettings.monthlyCount),
    [chartSettings.monthlyCount, monthlyExpectedDaysByMonth, monthlyFilteredRecords, monthlyKeys, monthlyWorkday, monthlySavedDayTables]);
  const monthlyPercentRows = useMemo(() => buildMonthlyRows(chartSettings.monthlyPercent),
    [chartSettings.monthlyPercent, monthlyExpectedDaysByMonth, monthlyFilteredRecords, monthlyKeys, monthlyWorkday, monthlySavedDayTables]);
  const absencePieRows = useMemo<ChartRow[]>(
    () =>
      (Object.keys(absenceTypeLabels) as AbsenceType[]).map((type) => ({
        label: absenceTypeLabels[type],
        value: classifiedRecords.filter((entry) => entry.classification.type === type).length,
        color: absenceTypeColors[type],
      })),
    [classifiedRecords],
  );

  const absenceTypePercentRows = useMemo<ChartRow[]>(() => {
    const counts = new Map<string, number>();
    absenceTypeRecords.forEach(({ classification }) => {
      counts.set(classification.type, (counts.get(classification.type) || 0) + 1);
    });

    const selectedTypes = Object.keys(absenceTypeLabels)
      .filter((type) => !selectedAbsenceTypes.size || selectedAbsenceTypes.has(type))
      .filter((type) => counts.has(type) || Object.prototype.hasOwnProperty.call(absenceTypeLabels, type));
    const total = selectedTypes.reduce((sum, type) => sum + (counts.get(type) || 0), 0);

    return selectedTypes
      .map((type) => ({
        label: absenceTypeLabels[type],
        value: total ? ((counts.get(type) || 0) / total) * 100 : 0,
        detail: `${formatInteger(counts.get(type) || 0)} ocorrência(s)`,
        color: absenceTypeColors[type],
      }))
      .filter((row) => row.value > 0)
      .sort((left, right) => right.value - left.value || compareText(left.label, right.label));
  }, [absenceTypeRecords, selectedAbsenceTypes]);

  const warningRows = useMemo<ChartRow[]>(() => {
    const totals = new Map<string, number>();

    absenceTypeRecords
      .filter((entry) => entry.classification.type === "confirmed")
      .forEach(({ record }) => {
        const employee = employeeById.get(record.employeeId);
        const label = record.employeeName || employee?.name || "Funcionário sem nome";
        totals.set(label, (totals.get(label) || 0) + 1);
      });

    return Array.from(totals.entries())
      .map(([label, value]) => ({ label, value, color: absenceTypeColors.confirmed }))
      .sort((left, right) => right.value - left.value || compareText(left.label, right.label))
      .slice(0, 24);
  }, [absenceTypeRecords, employeeById]);

  const repeatedAbsenceAll = useMemo<DualChartRow[]>(() => {
    const totals = new Map<string, { confirmed: number; certificate: number }>();

    absenceTypeRecords.forEach(({ record, classification }) => {
      if (classification.type !== "confirmed" && classification.type !== "certificate") return;
      const employee = employeeById.get(record.employeeId);
      const label = record.employeeName || employee?.name || "Funcionário sem nome";
      const current = totals.get(label) || { confirmed: 0, certificate: 0 };
      if (classification.type === "certificate") current.certificate += 1;
      else current.confirmed += 1;
      totals.set(label, current);
    });

    return Array.from(totals.entries())
      .map(([label, value]) => ({ label, primary: value.confirmed, secondary: value.certificate }))
      .filter((row) => row.primary + row.secondary > 3)
      .sort((left, right) => (right.primary + right.secondary) - (left.primary + left.secondary) || compareText(left.label, right.label));
  }, [absenceTypeRecords, employeeById]);
  // O gráfico mostra no máximo 36; a frase da aba usa a contagem inteira.
  const repeatedAbsenceRows = useMemo(() => repeatedAbsenceAll.slice(0, 36), [repeatedAbsenceAll]);
  const repeatedAbsenceCount = repeatedAbsenceAll.length;

  const cidRows = useMemo<CidCategoryRow[]>(() => {
    const categories = new Map<string, { count: number; cids: Map<string, number> }>();

    baseFilteredRecords
      .filter((record) => record.status === "medical_certificate")
      .forEach((record) => {
        const details = cidDetailsForReport(record.cid || "");
        const category = details.hasCode ? details.category : `Sem CID - ${details.category}`;
        if (selectedCidCategories.size && !selectedCidCategories.has(category)) return;

        const current = categories.get(category) || { count: 0, cids: new Map<string, number>() };
        current.count += 1;
        current.cids.set(details.label, (current.cids.get(details.label) || 0) + 1);
        categories.set(category, current);
      });

    return Array.from(categories.entries())
      .map(([category, item]) => ({
        category,
        count: item.count,
        cids: Array.from(item.cids.entries())
          .map(([label, count]) => ({ label, count }))
          .sort((left, right) => right.count - left.count || compareText(left.label, right.label)),
      }))
      .sort((left, right) => right.count - left.count || compareText(left.category, right.category));
  }, [baseFilteredRecords, selectedCidCategories]);

  const cidPieRows = useMemo<CidPieRow[]>(() => {
    const totals = new Map<string, { category: string; count: number; employees: CidEmployeeEntry[] }>();

    baseFilteredRecords
      .filter((record) => record.status === "medical_certificate")
      .forEach((record) => {
        const details = cidDetailsForReport(record.cid || "");
        const category = details.hasCode ? details.category : `Sem CID - ${details.category}`;
        if (selectedCidCategories.size && !selectedCidCategories.has(category)) return;

        const employee = employeeById.get(record.employeeId);
        const current = totals.get(details.label) || { category, count: 0, employees: [] };
        current.count += 1;
        current.employees.push({
          employeeId: record.employeeId,
          employeeName: record.employeeName || employee?.name || "Funcionário sem nome",
          category,
          date: record.date,
          cidLabel: details.label,
        });
        totals.set(details.label, current);
      });

    return Array.from(totals.entries())
      .map(([label, item], index) => ({
        label,
        value: item.count,
        category: item.category,
        employees: item.employees.sort((left, right) => compareText(left.employeeName, right.employeeName) || left.date.localeCompare(right.date)),
        color: cidPieColors[index % cidPieColors.length],
      }))
      .sort((left, right) => right.value - left.value || compareText(left.label, right.label));
  }, [baseFilteredRecords, employeeById, selectedCidCategories]);

  const selectedCidRow = useMemo(
    () => cidPieRows.find((row) => row.label === selectedCidLabel) || cidPieRows[0],
    [cidPieRows, selectedCidLabel],
  );

  const selectedCidEmployees = useMemo(() => {
    if (!selectedCidRow) return [];
    const grouped = new Map<string, { employeeName: string; category: string; count: number; dates: string[] }>();

    selectedCidRow.employees.forEach((entry) => {
      const current = grouped.get(entry.employeeId) || {
        employeeName: entry.employeeName,
        category: entry.category,
        count: 0,
        dates: [],
      };
      current.count += 1;
      current.dates.push(entry.date);
      grouped.set(entry.employeeId, current);
    });

    return Array.from(grouped.values())
      .map((entry) => ({ ...entry, dates: entry.dates.sort((left, right) => left.localeCompare(right)) }))
      .sort((left, right) => right.count - left.count || compareText(left.employeeName, right.employeeName));
  }, [selectedCidRow]);

  useEffect(() => {
    if (!cidPieRows.length) {
      if (selectedCidLabel) setSelectedCidLabel("");
      return;
    }

    if (!cidPieRows.some((row) => row.label === selectedCidLabel)) {
      setSelectedCidLabel(cidPieRows[0].label);
    }
  }, [cidPieRows, selectedCidLabel]);

  const cidCategoryOptions = useMemo(() => {
    const categories = new Set<string>();

    baseFilteredRecords
      .filter((record) => record.status === "medical_certificate")
      .forEach((record) => {
        const details = cidDetailsForReport(record.cid || "");
        categories.add(details.hasCode ? details.category : `Sem CID - ${details.category}`);
      });

    return sortOptions(Array.from(categories).map((category) => ({ value: category, label: category })));
  }, [baseFilteredRecords]);

  // Cards: falta/atestado só contam nos dias previstos do próprio card, sem feriado (mesma regra da base do absenteísmo).
  const cardWorkday = useCallback((settings: CardPreferences): CardWorkdayRule =>
    ({ weekdays: settings.plannedWeekdays, holidays: annualHolidayDates }), [annualHolidayDates]);
  const countCardRecords = (settings: CardPreferences) =>
    cardFilteredRecords.filter((record) => matchesCardRecord(record, settings, cardWorkday(settings))).length;
  const sumCardLoss = (settings: CardPreferences) => cardFilteredRecords.reduce((sum, record) => {
    const employee = employeeById.get(record.employeeId);
    return matchesCardRecord(record, settings, cardWorkday(settings)) && matchesEmployeeKindSelection(settings.kinds, employee)
      ? sum + absenceLossValue(record, employee) : sum;
  }, 0);
  const shouldExcludeConsecutiveConfirmedAbsences = useCallback((settings: CardPreferences) =>
    settings.types.includes("confirmed") && !settings.types.includes("certificate") &&
    settings.considerConsecutiveAbsences, []);
  const matchesAbsenteeismRecord = useCallback((record: TimeRecord, settings: CardPreferences) => {
    if (!matchesCardRecord(record, settings, cardWorkday(settings))) return false;
    const employee = employeeById.get(record.employeeId);
    if (!matchesEmployeeKindSelection(settings.kinds, employee)) return false;
    return !shouldExcludeConsecutiveConfirmedAbsences(settings) || !excludedFromAbsenteeism.has(record.employeeId);
  }, [cardWorkday, employeeById, excludedFromAbsenteeism, shouldExcludeConsecutiveConfirmedAbsences]);
  const absenteeismEmployees = (settings: CardPreferences) => {
    const excludeStreakedEmployees = shouldExcludeConsecutiveConfirmedAbsences(settings);
    return baseEmployees.filter((employee) =>
      matchesEmployeeKindSelection(settings.kinds, employee) &&
      (!excludeStreakedEmployees || !excludedFromAbsenteeism.has(employee.id)));
  };
  const countAbsenteeismRecords = (settings: CardPreferences) =>
    cardFilteredRecords.filter((record) => matchesAbsenteeismRecord(record, settings)).length;
  const isEmployedOn = useCallback((employee: Employee, date: string) =>
    employeeEffectiveStatusForDate(employee, date) !== "terminated", []);
  const baseRecordByDay = useMemo(
    () => new Map(baseFilteredRecords.map((record) => [`${record.employeeId}:${record.date}`, record])),
    [baseFilteredRecords],
  );
  // Inclui quem foi desligado depois: a checagem por dia decide se ainda tinha vínculo.
  const absenteeismBaseEmployees = useMemo(() => {
    const byId = new Map(data.employees
      .filter((employee) => employeeMatchesBaseFilters(employee, selectedCompanyIds, restrictCompanyScope, selectedTeamIds, endDate, true) &&
        employeeMatchesDetailFilters(employee, detailFilterSets))
      .map((employee) => [employee.id, employee]));
    baseEmployees.forEach((employee) => byId.set(employee.id, employee));
    return Array.from(byId.values());
  }, [baseEmployees, data.employees, detailFilterSets, endDate, restrictCompanyScope, selectedCompanyIds, selectedTeamIds]);
  const absenteeismDenominator = (settings: CardPreferences) => {
    const dates = settings.absenteeismBase === "planned"
      ? dateRange(`${plannedYear}-01-01`, `${plannedYear}-12-31`)
      : settings.absenteeismBase === "worked"
        ? (annualDaysReady ? (annualWorkedPeriod.first ? dateRange(annualWorkedPeriod.first, annualWorkedPeriod.last) : []) : null)
        // Período: só dias com ponto salvo, os mesmos que entram na contagem de faltas.
        : activeDates.filter((date) => savedTablesByDate.has(date));
    if (!dates) return null;
    const excludeStreakedEmployees = shouldExcludeConsecutiveConfirmedAbsences(settings);
    return countAbsenteeismPersonDays({
      employees: absenteeismBaseEmployees.filter((employee) =>
        matchesEmployeeKindSelection(settings.kinds, employee) &&
        (!excludeStreakedEmployees || !excludedFromAbsenteeism.has(employee.id))),
      dates,
      plannedWeekdays: settings.plannedWeekdays,
      holidays: annualHolidayDates,
      recordByDay: baseRecordByDay,
      teamIds: selectedTeamIds,
      isEmployedOn,
    });
  };
  const absenteeismBaseLabels: Record<CardPreferences["absenteeismBase"], string> = {
    period: "funcionário × dia previstos no período", worked: "funcionário × dia trabalhados no ano", planned: "funcionário × dia previstos no ano",
  };
  const plannedPeriodDays = useMemo(() => {
    const weekdays = new Set(cardSettings.planned.plannedWeekdays);
    return activeDates.filter((date) =>
      weekdays.has(String(parseLocalDate(date).getDay())) && !annualHolidayDates.has(date)).length;
  }, [activeDates, annualHolidayDates, cardSettings.planned.plannedWeekdays]);
  const workedPeriod = useMemo(() => {
    const weekdays = new Set(cardSettings.planned.plannedWeekdays);
    const dates = activeDates.filter((date) => savedTablesByDate.has(date) &&
      weekdays.has(String(parseLocalDate(date).getDay())) && !annualHolidayDates.has(date));
    return { days: dates.length, first: dates[0] || "", last: dates[dates.length - 1] || "" };
  }, [activeDates, annualHolidayDates, cardSettings.planned.plannedWeekdays, savedTablesByDate]);
  const cardMetrics = (() => {
    const countEmployees = (settings: CardPreferences) => {
      return employeeCardCandidates.filter((employee) => {
        return matchesEmployeeKindSelection(settings.kinds, employee) &&
          settings.statuses.includes(employeeStatusOn(employee, endDate));
      }).length;
    };
    const selectedAbsences = countAbsenteeismRecords(cardSettings.absenteeism);
    const denominator = absenteeismDenominator(cardSettings.absenteeism);
    return {
      employees: countEmployees(cardSettings.employees), absences: countCardRecords(cardSettings.absences),
      certificates: countCardRecords(cardSettings.certificates), combined: countCardRecords(cardSettings.combined),
      dayOffs: countCardRecords(cardSettings.dayOffs),
      planned: plannedPeriodDays, absenteeism: absenteeismStreakReady && denominator ? selectedAbsences / denominator * 100 : null,
      loss: sumCardLoss(cardSettings.loss),
      // Conta aberta do absenteísmo, para conferir na tela (faltas/atestados ÷ funcionário-dia).
      absenteeismMissed: selectedAbsences, absenteeismBaseDays: denominator,
    };
  })();
  const monthComparisonValues = useMemo(() => {
    if (!comparisonReady) return null;
    const periods = [
      { start: comparisonWindow.currentStart, end: comparisonWindow.currentEnd },
      { start: comparisonWindow.previousStart, end: comparisonWindow.previousEnd },
    ];
    const scoped = comparisonFilteredRecords;
    const recordByDay = new Map(scoped.map((record) => [`${record.employeeId}:${record.date}`, record]));
    const employeesAt = (end: string, periodRecords: TimeRecord[], includeTerminated = false) => {
      const byId = new Map(data.employees
        .filter((employee) => employeeMatchesBaseFilters(employee, selectedCompanyIds, restrictCompanyScope, selectedTeamIds, end, includeTerminated) &&
          employeeMatchesDetailFilters(employee, detailFilterSets))
        .map((employee) => [employee.id, employee]));
      if (selectedTeamIds.size) periodRecords.forEach((record) => {
        const employee = employeeById.get(record.employeeId);
        if (employee && !byId.has(employee.id)) byId.set(employee.id, employee);
      });
      return Array.from(byId.values());
    };
    const savedSpanDays = (start: string, end: string, tables: TimekeepingDayTable[]) => {
      const dates = [...new Set(tables.filter((table) => table.date >= start && table.date <= end)
        .map((table) => table.date))].sort();
      return dates.length ? countCalendarDaysBetween(dates[0], dates[dates.length - 1],
        cardSettings.planned.plannedWeekdays, annualHolidayDates) : 0;
    };
    const monthValues = periods.map(({ start, end }) => {
      const monthRecords = scoped.filter((record) => record.date >= start && record.date <= end);
      const monthCardRecords = monthRecords.filter(matchesTypeAndCidFilters);
      const absenteeismSettings = cardSettings.absenteeism;
      const absenteeismEmployees = employeesAt(end, monthRecords, true).filter((employee) =>
        matchesEmployeeKindSelection(absenteeismSettings.kinds, employee) &&
        (!shouldExcludeConsecutiveConfirmedAbsences(absenteeismSettings) || !excludedFromAbsenteeism.has(employee.id)));
      const missed = monthCardRecords.filter((record) => matchesAbsenteeismRecord(record, absenteeismSettings)).length;
      const savedDates = [...new Set(comparisonDayTablesScoped
        .filter((table) => table.date >= start && table.date <= end).map((table) => table.date))].sort();
      const denominatorDates = absenteeismSettings.absenteeismBase === "planned"
        ? dateRange(start, end)
        : absenteeismSettings.absenteeismBase === "worked"
          ? (savedDates.length ? dateRange(savedDates[0], savedDates[savedDates.length - 1]) : [])
          : savedDates;
      const denominator = countAbsenteeismPersonDays({
        employees: absenteeismEmployees,
        dates: denominatorDates,
        plannedWeekdays: absenteeismSettings.plannedWeekdays,
        holidays: annualHolidayDates,
        recordByDay,
        teamIds: selectedTeamIds,
        isEmployedOn,
      });
      return {
        employees: employeesAt(end, monthRecords, true).filter((employee) => {
          return matchesEmployeeKindSelection(cardSettings.employees.kinds, employee) &&
            cardSettings.employees.statuses.includes(employeeStatusOn(employee, end));
        }).length,
        absences: monthCardRecords.filter((record) => matchesCardRecord(record, cardSettings.absences, cardWorkday(cardSettings.absences))).length,
        certificates: monthCardRecords.filter((record) => matchesCardRecord(record, cardSettings.certificates, cardWorkday(cardSettings.certificates))).length,
        combined: monthCardRecords.filter((record) => matchesCardRecord(record, cardSettings.combined, cardWorkday(cardSettings.combined))).length,
        dayOffs: monthCardRecords.filter((record) => matchesCardRecord(record, cardSettings.dayOffs, cardWorkday(cardSettings.dayOffs))).length,
        planned: countCalendarDaysBetween(start, end, cardSettings.planned.plannedWeekdays, annualHolidayDates),
        workedPeriod: savedDates.filter((date) => cardSettings.planned.plannedWeekdays.includes(String(parseLocalDate(date).getDay())) &&
          !annualHolidayDates.has(date)).length,
        absenteeism: absenteeismStreakReady && denominator ? missed / denominator * 100 : null,
        loss: monthCardRecords.reduce((total, record) => {
          const employee = employeeById.get(record.employeeId);
          return total + (matchesCardRecord(record, cardSettings.loss, cardWorkday(cardSettings.loss)) &&
            matchesEmployeeKindSelection(cardSettings.loss.kinds, employee)
            ? absenceLossValue(record, employee) : 0);
        }, 0),
      };
    });
    // O cartão anual de dias trabalhados compara o mesmo mês do ano escolhido.
    const annualEnd = shiftMonthClamped(`${plannedYear}-${endDate.slice(5)}`, 0);
    const annualCurrentStart = monthStartISO(annualEnd);
    const annualPreviousStart = shiftMonthClamped(annualCurrentStart, -1);
    const annualPreviousEnd = shiftMonthClamped(annualEnd, -1);
    const annualValues = [
      { start: annualCurrentStart, end: annualEnd },
      { start: annualPreviousStart, end: annualPreviousEnd },
    ].map(({ start, end }) => ({
      worked: start.slice(0, 4) === String(plannedYear) && annualDaysReady
        ? savedSpanDays(start, end, annualSavedDayTables.filter((table) => savedDayMatchesCompany(table, selectedCompanyIds, restrictCompanyScope)))
        : null,
    }));
    return {
      current: { ...monthValues[0], ...annualValues[0] },
      previous: { ...monthValues[1], ...annualValues[1] },
    };
  }, [absenteeismStreakReady, annualDaysReady, annualHolidayDates, annualSavedDayTables, cardSettings, cardWorkday,
    comparisonDayTablesScoped, comparisonFilteredRecords, comparisonReady, comparisonWindow,
    data.employees, detailFilterSets, employeeById, endDate,
    employeeStatusOn, excludedFromAbsenteeism, isEmployedOn, matchesAbsenteeismRecord, matchesTypeAndCidFilters, plannedYear, restrictCompanyScope,
    selectedCompanyIds, selectedTeamIds, shouldExcludeConsecutiveConfirmedAbsences]);
  const annualTrendEnd = shiftMonthClamped(`${plannedYear}-${endDate.slice(5)}`, 0);
  const annualTrendStart = monthStartISO(annualTrendEnd);
  const annualTrendPreviousStart = shiftMonthClamped(annualTrendStart, -1);
  const annualTrendPreviousEnd = shiftMonthClamped(annualTrendEnd, -1);
  function trendForCard(id: CardId): HrMetricTrend {
    const current = monthComparisonValues?.current[id];
    const previous = monthComparisonValues?.previous[id];
    const formatter = id === "absenteeism" ? formatPercent : id === "loss" ? formatCurrencyCompact : formatInteger;
    const annual = id === "worked";
    const currentStart = annual ? annualTrendStart : comparisonWindow.currentStart;
    const currentEnd = annual ? annualTrendEnd : comparisonWindow.currentEnd;
    const previousStart = annual ? annualTrendPreviousStart : comparisonWindow.previousStart;
    const previousEnd = annual ? annualTrendPreviousEnd : comparisonWindow.previousEnd;
    const title = current === null || current === undefined || previous === null || previous === undefined
      ? "Comparação ainda indisponível" : `${formatDate(currentStart)} a ${formatDate(currentEnd)}: ${formatter(current)}; ` +
        `${formatDate(previousStart)} a ${formatDate(previousEnd)}: ${formatter(previous)}`;
    const change = id === "absenteeism" && current != null && previous != null
      ? current - previous : current != null && previous != null ? relativePercentChange(current, previous) : null;
    if (change === null || !Number.isFinite(change)) {
      return { label: monthComparisonValues ? "—" : "…", caption: monthComparisonValues ? "sem base no mês anterior" : "comparando meses", title, tone: "neutral" };
    }
    const rounded = Math.abs(change) < 0.05 ? 0 : change;
    const up = rounded > 0;
    const goodWhenIncreasing = id === "employees" || id === "planned" || id === "worked" || id === "workedPeriod";
    return {
      label: `${rounded > 0 ? "↑ " : rounded < 0 ? "↓ " : ""}${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(Math.abs(rounded))}${id === "absenteeism" ? " p.p." : "%"}`,
      caption: `vs. ${monthChartLabel(monthKey(previousEnd))}`,
      title,
      tone: rounded === 0 ? "neutral" : up === goodWhenIncreasing ? "good" : "bad",
    };
  }
  const metricCards: Array<{ id: CardId; label: string; value: string; icon: typeof Users; tone: string; trend: HrMetricTrend }> = [
    { id: "employees", label: "Total de Funcionários", value: formatCompact(cardMetrics.employees), icon: Users, tone: "blue", trend: trendForCard("employees") },
    { id: "absences", label: "Total de Faltas", value: formatCompact(cardMetrics.absences), icon: FileText, tone: "red", trend: trendForCard("absences") },
    { id: "certificates", label: "Total de Atestados", value: formatCompact(cardMetrics.certificates), icon: Stethoscope, tone: "green", trend: trendForCard("certificates") },
    { id: "combined", label: "Faltas + Atestados", value: formatCompact(cardMetrics.combined), icon: HeartPulse, tone: "yellow", trend: trendForCard("combined") },
    { id: "dayOffs", label: "Folgas", value: formatCompact(cardMetrics.dayOffs), icon: CalendarDays, tone: "gray", trend: trendForCard("dayOffs") },
    { id: "planned", label: "Dias Previstos", value: formatInteger(cardMetrics.planned), icon: Clock, tone: "teal", trend: trendForCard("planned") },
    { id: "worked", label: "Dias Trabalhados-Ano", value: annualDaysReady ? formatInteger(annualWorkedPeriod.days) : "—", icon: CalendarDays, tone: "green", trend: trendForCard("worked") },
    { id: "workedPeriod", label: "Dias Trabalhados no Período", value: formatInteger(workedPeriod.days), icon: CalendarDays, tone: "green", trend: trendForCard("workedPeriod") },
    { id: "absenteeism", label: "% Absenteísmo", value: cardMetrics.absenteeism === null ? "—" : formatPercent(cardMetrics.absenteeism), icon: ChartPie, tone: "purple", trend: trendForCard("absenteeism") },
    { id: "loss", label: "Perda $", value: formatCurrencyCompact(cardMetrics.loss), icon: DollarSign, tone: "blue", trend: trendForCard("loss") },
  ];

  // Aba Geral contando a história do período (22/12/2026). Tudo aqui sai dos
  // mesmos números dos cards e gráficos; o texto só junta e compara.
  const mesExtenso = (key: string) => new Intl.DateTimeFormat("pt-BR", { month: "long" })
    .format(new Date(`${key}-01T12:00:00`));
  // Aba H extra contando a história (22/12/2026), com os mesmos números dos gráficos.
  const mesDoGrafico = (row: ChartRow) => row.id
    ? new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(new Date(`${row.id}-01T12:00:00`)) : row.label;
  const historiaHoraExtra = (() => {
    const porPessoa = new Map<string, { nome: string; horas: number }>();
    let total = 0;
    baseFilteredRecords.forEach((record) => {
      const horas = overtimeHours(record);
      if (horas <= 0) return;
      total += horas;
      const atual = porPessoa.get(record.employeeId) || {
        nome: employeeById.get(record.employeeId)?.name || record.employeeName || "Funcionário sem nome", horas: 0,
      };
      atual.horas += horas;
      porPessoa.set(record.employeeId, atual);
    });
    const pessoas = Array.from(porPessoa.values()).sort((left, right) => right.horas - left.horas);

    // Mesmo trecho do mês anterior (a mesma janela dos cards da aba Geral).
    let atualJanela = 0;
    let anteriorJanela = 0;
    if (comparisonReady) comparisonFilteredRecords.forEach((record) => {
      const horas = overtimeHours(record);
      if (horas <= 0) return;
      if (record.date >= comparisonWindow.currentStart && record.date <= comparisonWindow.currentEnd) atualJanela += horas;
      else if (record.date >= comparisonWindow.previousStart && record.date <= comparisonWindow.previousEnd) anteriorJanela += horas;
    });
    const variacao = comparisonReady && anteriorJanela > 0 ? relativePercentChange(atualJanela, anteriorJanela) : null;

    const meses = overtimeByMonth.filter((row) => row.value > 0);
    const pico = meses.reduce<ChartRow | null>((top, row) => (!top || row.value > top.value ? row : top), null);
    const totalEquipes = overtimeByTeam.reduce((sum, row) => sum + row.value, 0);
    const top3 = overtimeByTeam.slice(0, 3);

    return {
      periodo: `${formatDate(startDate)} a ${formatDate(endDate)}`,
      total,
      pessoas: pessoas.length,
      media: pessoas.length ? total / pessoas.length : 0,
      variacao,
      mesAnterior: monthChartLabel(monthKey(comparisonWindow.previousEnd)),
      pico: pico ? { mes: mesDoGrafico(pico), horas: pico.value } : null,
      ultimoMes: meses[meses.length - 1] ? { mes: mesDoGrafico(meses[meses.length - 1]), horas: meses[meses.length - 1].value } : null,
      top3: top3.map((row) => row.label),
      somaTop3: top3.reduce((sum, row) => sum + row.value, 0),
      totalEquipes,
      maisHoras: pessoas[0] || null,
    };
  })();

  const historiaGeral = (() => {
    const anterior = monthComparisonValues?.previous;
    const absAnterior = anterior?.absenteeism ?? null;
    const absAtual = cardMetrics.absenteeism;
    const difAbs = absAtual !== null && absAnterior !== null && absAnterior !== undefined ? absAtual - absAnterior : null;

    const meses = monthlyPercentRows;
    const pior = meses.reduce<MonthChartRow | null>((top, row) => (!top || row.percent > top.percent ? row : top), null);
    const melhor = meses.reduce<MonthChartRow | null>((low, row) => (!low || row.percent < low.percent ? row : low), null);
    const ultimo = meses[meses.length - 1] || null;

    const totalEquipes = teamAbsenceRows.reduce((sum, row) => sum + row.value, 0);
    const top3 = teamAbsenceRows.slice(0, 3);
    const somaTop3 = top3.reduce((sum, row) => sum + row.value, 0);
    const maiorPercentual = teamAbsencePercentRows[0] || null;

    const sequencias = {
      recorrencia: unjustifiedAbsenceRuns.filter((run) => run.days >= 3 && run.days < 10).length,
      alerta: unjustifiedAbsenceRuns.filter((run) => run.days >= 10 && run.days < 30).length,
      abandono: unjustifiedAbsenceRuns.filter((run) => run.days >= 30).length,
    };
    const sequenciasLongas = unjustifiedAbsenceRuns.filter((run) => run.days >= 10).slice(0, 8);

    // Quem mais faltou: só FALTA em dia útil (mesma regra do card Total de Faltas).
    const faltasPorPessoa = new Map<string, ChartRow>();
    teamMissedRecords.forEach(({ record, classification }) => {
      if (classification.type !== "confirmed") return;
      const employee = employeeById.get(record.employeeId);
      const atual = faltasPorPessoa.get(record.employeeId) || {
        label: employee?.name || record.employeeName || "Funcionário sem nome",
        detail: teamGroupFor(record, employee).label,
        value: 0,
        color: "#ff6679",
      };
      atual.value += 1;
      faltasPorPessoa.set(record.employeeId, atual);
    });
    const maisFaltas = Array.from(faltasPorPessoa.values())
      .sort((left, right) => right.value - left.value || compareText(left.label, right.label))
      .slice(0, 15);

    return {
      periodo: `${formatDate(startDate)} a ${formatDate(endDate)}`,
      faltas: cardMetrics.absences,
      atestados: cardMetrics.certificates,
      absenteismo: absAtual,
      difAbs,
      mesAnterior: monthChartLabel(monthKey(comparisonWindow.previousEnd)),
      perda: cardMetrics.loss,
      pior: pior && pior.percent > 0 ? { mes: mesExtenso(pior.key), percent: pior.percent } : null,
      melhor: melhor && meses.length > 1 ? { mes: mesExtenso(melhor.key), percent: melhor.percent } : null,
      ultimo: ultimo ? { mes: mesExtenso(ultimo.key), percent: ultimo.percent } : null,
      totalEquipes,
      top3: top3.map((row) => row.label),
      somaTop3,
      maiorPercentual: maiorPercentual ? { equipe: maiorPercentual.label, percent: maiorPercentual.value } : null,
      sequencias,
      sequenciasLongas,
      maisFaltas,
    };
  })();
  const selectedMetric = metricCards.find((card) => card.id === editingCard);
  const draftEmployeeTotal = draftCard && editingCard === "employees"
    ? employeeCardCandidates.filter((employee) =>
      matchesEmployeeKindSelection(draftCard.kinds, employee) &&
      draftCard.statuses.includes(employeeStatusOn(employee, endDate))).length : 0;
  const draftEmployeeTotalInRegistry = draftCard && editingCard === "employees"
    ? employeeRegistrySource.filter((employee) => {
      return countEmployeeRegistryMatches(draftCard.kinds, draftCard.statuses, employee);
    }).length : 0;
  const draftAbsenteeismCount = draftCard && editingCard === "absenteeism" ? countAbsenteeismRecords(draftCard) : 0;
  const draftAbsenteeismDays = draftCard && editingCard === "absenteeism" ? absenteeismDenominator(draftCard) : null;
  const draftAbsenteeismExclusionActive = draftCard && editingCard === "absenteeism"
    ? draftCard.types.includes("confirmed") && !draftCard.types.includes("certificate") && draftCard.considerConsecutiveAbsences
    : false;
  const draftExcludedCount = draftCard && editingCard === "absenteeism" && draftAbsenteeismExclusionActive ? baseEmployees.filter((employee) =>
    matchesEmployeeKindSelection(draftCard.kinds, employee) && excludedFromAbsenteeism.has(employee.id)).length : 0;
  const draftAbsenteeismPreview = draftCard && editingCard === "absenteeism" ?
    `${absenteeismStreakReady ? `${formatInteger(draftAbsenteeismCount)} falta(s) no período ÷ ` : "consultando faltas consecutivas…"}${!absenteeismStreakReady ? "" : draftAbsenteeismDays === null
      ? annualDaysStatus === "error" && draftCard.absenteeismBase === "worked" ? "consulta dos pontos indisponível" : "consultando pontos…"
      : draftAbsenteeismDays
        ? `${formatInteger(draftAbsenteeismDays)} (${absenteeismBaseLabels[draftCard.absenteeismBase]}) = ${formatPercent(draftAbsenteeismCount / draftAbsenteeismDays * 100)}`
        : `0 (${absenteeismBaseLabels[draftCard.absenteeismBase]}) = —`}${absenteeismStreakReady && draftAbsenteeismExclusionActive ? ` · ${formatInteger(draftExcludedCount)} funcionário(s) excluído(s) por mais de 10 faltas seguidas` : ""}` : "";
  const draftMonthlyRows = draftChart && editingChart ? buildMonthlyRows(draftChart) : [];
  function openMonthlySettings(id: MonthlyChartId) {
    const settings = chartSettings[id];
    setDraftChart({ types: [...settings.types], leaveReasons: [...settings.leaveReasons],
      licenses: [...settings.licenses], dayOffDays: [...settings.dayOffDays] });
    setEditingChart(id);
    setSharedMessage("");
  }
  function applyMonthlySettings() {
    if (!editingChart || !draftChart) return;
    setChartSettings((previous) => ({ ...previous, [editingChart]: draftChart }));
    setEditingChart(null);
  }
  async function saveSharedMonthlySettings() {
    if (!editingChart || !draftChart || !firestore) { setSharedMessage("Conexão indisponível para salvar o padrão."); return; }
    const id = editingChart;
    const next = { ...sharedChartSettings, [id]: draftChart };
    setSavingShared(true);
    setSharedMessage("");
    try {
      await setDoc(doc(firestore, "hrControlSettings", "sharedCards"),
        { charts: { [id]: draftChart }, updatedAt: new Date().toISOString() }, { merge: true });
      setSharedChartSettings(next);
      setChartSettings((previous) => ({ ...previous, [id]: draftChart }));
      setEditingChart(null);
    } catch (error) {
      console.error("Falha ao salvar a visualização padrão do gráfico mensal.", error);
      setSharedMessage("Não foi possível salvar para todos. Verifique a permissão da coleção hrControlSettings.");
    } finally { setSavingShared(false); }
  }
  function openCardSettings(id: CardId) {
    const settings = cardSettings[id === "worked" || id === "workedPeriod" ? "planned" : id];
    setDraftCard({ ...settings, kinds: [...settings.kinds], statuses: [...settings.statuses],
      types: [...settings.types], leaveReasons: [...settings.leaveReasons],
      licenses: [...settings.licenses], dayOffDays: [...settings.dayOffDays],
      plannedWeekdays: [...settings.plannedWeekdays] });
    if (id === "planned" || id === "worked" || id === "workedPeriod") setDraftPlannedYear(plannedYear);
    setEditingCard(id);
    setSharedMessage("");
  }
  function applyCardSettings() {
    if (!editingCard || !draftCard) return;
    if ((editingCard === "planned" || editingCard === "worked" || editingCard === "workedPeriod") && (!Number.isInteger(draftPlannedYear) || draftPlannedYear < 2000 || draftPlannedYear > 2100)) {
      setSharedMessage("Informe um ano entre 2000 e 2100.");
      return;
    }
    const settingsId = editingCard === "worked" || editingCard === "workedPeriod" ? "planned" : editingCard;
    setCardSettings((previous) => ({ ...previous, [settingsId]: draftCard }));
    if (settingsId === "planned") setPlannedYear(draftPlannedYear);
    setEditingCard(null);
  }
  async function saveSharedCardSettings() {
    if (!editingCard || !draftCard || !firestore) { setSharedMessage("Conexão indisponível para salvar o padrão."); return; }
    if ((editingCard === "planned" || editingCard === "worked" || editingCard === "workedPeriod") && (!Number.isInteger(draftPlannedYear) || draftPlannedYear < 2000 || draftPlannedYear > 2100)) {
      setSharedMessage("Informe um ano entre 2000 e 2100.");
      return;
    }
    const settingsId = editingCard === "worked" || editingCard === "workedPeriod" ? "planned" : editingCard;
    const next = { ...sharedCardSettings, [settingsId]: draftCard };
    setSavingShared(true);
    setSharedMessage("");
    try {
      await setDoc(doc(firestore, "hrControlSettings", "sharedCards"), { cards: { [settingsId]: draftCard }, updatedAt: new Date().toISOString() }, { merge: true });
      setSharedCardSettings(next);
      setCardSettings((previous) => ({ ...previous, [settingsId]: draftCard }));
      if (settingsId === "planned") setPlannedYear(draftPlannedYear);
      setEditingCard(null);
    } catch (error) {
      console.error("Falha ao salvar visualização padrão.", error);
      setSharedMessage("Não foi possível salvar para todos. Verifique a permissão da coleção hrControlSettings.");
    } finally { setSavingShared(false); }
  }

  function clearFilters() {
    setAnalysisScope("group");
    setSelectedGroupId(defaultGroupId);
    setCompanyIds([]);
    setTeamIds([]);
    setEmployeeIds([]);
    setFunctionKeys([]);
    setCpfValues([]);
    setDepartmentIds([]);
    setSectorIds([]);
    setSubsectorIds([]);
    setWeekKey("all");
    setAbsenceTypeFilters([]);
    setCidCategoryFilters([]);
    setPeriodMode("currentMonth");
    setStartDate(monthStartISO(today));
    setEndDate(today);
    setMonitoringPage(1);
    setMonitoringRiskFilter("all");
  }

  function selectPeriod(period: "currentMonth" | "previousMonth" | "currentWeek") {
    const current = parseLocalDate(localTodayISO());
    const currentISO = toISODate(current);
    if (period === "currentMonth") {
      setPeriodMode("currentMonth");
      setStartDate(monthStartISO(currentISO));
      setEndDate(currentISO);
    } else if (period === "previousMonth") {
      setPeriodMode("custom");
      setStartDate(toISODate(new Date(current.getFullYear(), current.getMonth() - 1, 1)));
      setEndDate(toISODate(new Date(current.getFullYear(), current.getMonth(), 0)));
    } else {
      setPeriodMode("custom");
      setStartDate(weekStartISO(currentISO));
      setEndDate(currentISO);
    }
    setWeekKey("all");
    setMonitoringPage(1);
  }

  function selectEndPeriod(period: "currentMonth" | "previousMonth" | "currentWeek") {
    const current = parseLocalDate(localTodayISO());
    const currentISO = toISODate(current);
    const nextEnd = period === "previousMonth"
      ? toISODate(new Date(current.getFullYear(), current.getMonth(), 0))
      : currentISO;
    setPeriodMode(period === "currentMonth" && startDate === monthStartISO(currentISO) ? "currentMonth" : "custom");
    setEndDate(nextEnd);
    setWeekKey("all");
    setMonitoringPage(1);
    setEndCalendarOpen(false);
  }

  const periodText = `${formatDate(startDate)} até ${formatDate(endDate)}`;
  const periodReady = (!data.loading || Boolean(warmSession)) && savedDayTablesReady && loadedRecordsKey === periodRangeKey;
  useEffect(() => {
    if (!user?.id || !periodReady) return;
    writeHrSession(user.id, {
      records, loadedRecordsKey, savedDayTables, annualSavedDayTables, annualLoadedYear,
      monthlySavedDayTables, monthlySavedDaysKey, monthlyRangeData,
      comparisonSavedDayTables, comparisonSavedDaysKey, comparisonRangeData, streakPointData,
    });
  }, [user?.id, periodReady, records, loadedRecordsKey, savedDayTables, annualSavedDayTables,
    annualLoadedYear, monthlySavedDayTables, monthlySavedDaysKey, monthlyRangeData,
    comparisonSavedDayTables, comparisonSavedDaysKey, comparisonRangeData, streakPointData]);

  return {
    warmSession,
    saveSharedCardSettings,
    saveSharedMonthlySettings,
    setPeriodMode,
    setActiveView,
    setStartDate,
    setEndDate,
    setAnalysisScope,
    setSelectedGroupId,
    setCompanyIds,
    setTeamIds,
    setEmployeeIds,
    setFunctionKeys,
    setCpfValues,
    setDepartmentIds,
    setSectorIds,
    setSubsectorIds,
    setWeekKey,
    setAbsenceTypeFilters,
    setCidCategoryFilters,
    setSelectedCidLabel,
    setMonitoringPage,
    setMonitoringRiskFilter,
    setSharedCardSettings,
    setCardSettings,
    setSharedChartSettings,
    setChartSettings,
    setEditingChart,
    setDraftChart,
    setEditingCard,
    setDraftCard,
    setPlannedYear,
    setDraftPlannedYear,
    setSavingShared,
    setSharedMessage,
    setRecords,
    setRecordsLoading,
    setLoadedRecordsKey,
    setRecordsError,
    setSavedDayTables,
    setSavedDayTablesReady,
    setSavedDaysError,
    setAnnualSavedDayTables,
    setAnnualDaysStatus,
    setAnnualLoadedYear,
    setSavedDaysLoading,
    setDataRevision,
    setStartCalendarOpen,
    setEndCalendarOpen,
    setCalendarMonth,
    setMonthlySavedDayTables,
    setMonthlySavedDaysStatus,
    setMonthlySavedDaysKey,
    setMonthlyRangeData,
    setComparisonSavedDayTables,
    setComparisonSavedDaysStatus,
    setComparisonSavedDaysKey,
    setComparisonRangeData,
    setStreakPointData,
    periodMode,
    activeView,
    startDate,
    endDate,
    analysisScope,
    selectedGroupId,
    companyIds,
    teamIds,
    employeeIds,
    functionKeys,
    cpfValues,
    departmentIds,
    sectorIds,
    subsectorIds,
    weekKey,
    absenceTypeFilters,
    cidCategoryFilters,
    selectedCidLabel,
    monitoringPage,
    monitoringRiskFilter,
    sharedCardSettings,
    cardSettings,
    sharedChartSettings,
    chartSettings,
    editingChart,
    draftChart,
    editingCard,
    draftCard,
    plannedYear,
    draftPlannedYear,
    savingShared,
    sharedMessage,
    records,
    recordsLoading,
    loadedRecordsKey,
    recordsError,
    savedDayTables,
    savedDayTablesReady,
    savedDaysError,
    annualSavedDayTables,
    annualDaysStatus,
    annualLoadedYear,
    savedDaysLoading,
    dataRevision,
    startCalendarOpen,
    endCalendarOpen,
    calendarMonth,
    monthlySavedDayTables,
    monthlySavedDaysStatus,
    monthlySavedDaysKey,
    monthlyRangeData,
    comparisonSavedDayTables,
    comparisonSavedDaysStatus,
    comparisonSavedDaysKey,
    comparisonRangeData,
    streakPointData,
    data,
    today,
    defaultStartDate,
    sharedLoaded,
    changedPointDatesRef,
    periodHandledRevision,
    monthlyHandledRevision,
    startCalendarRef,
    endCalendarRef,
    invalidRange,
    calendarDays,
    teamById,
    teamGroupFor,
    employeeById,
    groupOptions,
    defaultGroupId,
    selectedGroupCompanyIds,
    selectedCompanyScopeIds,
    restrictCompanyScope,
    selectedCompanyIds,
    structureGroupsForScope,
    structureDepartments,
    structureSectors,
    structureSubsectors,
    structureTeams,
    selectedTeamIds,
    selectedDepartmentIds,
    selectedSectorIds,
    selectedSubsectorIds,
    detailFilterSets,
    selectedAbsenceTypes,
    selectedCidCategories,
    timekeepingSettingsByCompanyId,
    annualHolidayDates,
    annualPlannedDays,
    annualDaysReady,
    annualWorkedPeriod,
    workedPeriod,
    weekOptions,
    activeDates,
    activeDateSet,
    activeSavedDayTables,
    savedDaySet,
    savedTablesByDate,
    savedActiveDates,
    companyOptions,
    scopedEmployeesForOptions,
    departmentOptions,
    sectorOptions,
    subsectorOptions,
    functionOptions,
    cpfOptions,
    employeeOptions,
    teamOptions,
    absenceTypeOptions,
    availableTeamIds,
    availableEmployeeIds,
    availableFunctionKeys,
    availableCpfValues,
    availableDepartmentIds,
    availableSectorIds,
    availableSubsectorIds,
    hasActiveFilters,
    periodRangeKey,
    monthAnchorDate,
    monthlyKeys,
    monthlyStartDate,
    monthlyRangeKey,
    comparisonWindow,
    comparisonUsesMonthlyRange,
    comparisonRangeKey,
    comparisonHandledRevision,
    baseFilteredRecords,
    classifiedRecords,
    absenceTypeRecords,
    baseEmployees,
    employeeCardCandidates,
    monthlySavedTablesByDate,
    monthlyFilteredRecords,
    monthlyChartsReady,
    comparisonReady,
    comparisonDayTablesScoped,
    comparisonFilteredRecords,
    monthlyEmployees,
    streakDatesByEmployee,
    streakDates,
    streakDatesKey,
    excludedFromAbsenteeism,
    absenteeismStreakReady,
    recordByEmployeeDate,
    activeMonitoringEmployeeIds,
    expectedWorkDays,
    unjustifiedAbsenceRuns,
    monitoringReferenceDate,
    filteredMonitoringRuns,
    absenceMonitoringChartRows,
    absenceMonitoringPieRows,
    monitoringTotalPages,
    monitoringCurrentPage,
    monitoringFirstItem,
    monitoringVisibleRuns,
    monitoringFromItem,
    monitoringToItem,
    toggleMonitoringRiskFilter,
    overtimeByTeam,
    overtimeByMonth,
    teamAbsenceRows,
    teamAbsencePercentRows,
    monthlyExpectedDaysByMonth,
    buildMonthlyRows,
    monthlyCountRows,
    monthlyPercentRows,
    absenceTypePercentRows,
    absencePieRows,
    warningRows,
    repeatedAbsenceRows,
    repeatedAbsenceCount,
    cidRows,
    cidPieRows,
    selectedCidRow,
    selectedCidEmployees,
    cidCategoryOptions,
    countCardRecords,
    sumCardLoss,
    absenteeismEmployees,
    countAbsenteeismRecords,
    absenteeismDenominator,
    absenteeismBaseLabels,
    cardMetrics,
    monthComparisonValues,
    annualTrendEnd,
    annualTrendStart,
    annualTrendPreviousStart,
    annualTrendPreviousEnd,
    trendForCard,
    metricCards,
    historiaGeral,
    historiaHoraExtra,
    selectedMetric,
    draftEmployeeTotal,
    draftEmployeeTotalInRegistry,
    draftAbsenteeismCount,
    draftAbsenteeismDays,
    draftExcludedCount,
    draftAbsenteeismPreview,
    draftMonthlyRows,
    openMonthlySettings,
    applyMonthlySettings,
    openCardSettings,
    applyCardSettings,
    clearFilters,
    selectPeriod,
    selectEndPeriod,
    periodText,
    periodReady,
    user,
  };
}

export type HrControlController = ReturnType<typeof useHrControl>;
