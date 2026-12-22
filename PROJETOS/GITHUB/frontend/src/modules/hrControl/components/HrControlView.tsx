import {
  AlertTriangle,
  CalendarDays,
  ChartColumn,
  ChartPie,
  Clock,
  HeartPulse,
  Info,
  Search,
  Settings2,
  Stethoscope,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import ClearFiltersButton from "@/common/components/ClearFiltersButton";
import MultiSelect from "@/common/components/MultiSelect";
import EmployeesPagination from "@/modules/employees/components/EmployeesPagination";
import { employeeKindLabels } from "@/common/utils/employeeKind";
import { formatDate } from "@/utils/format";
import {
  absenceTypeLabels,
  leaveReasons,
  licenseReasons,
  absenceLabels,
  weekdayOptions,
  microScreens,
  localTodayISO,
  monthStartISO,
  monthKey,
  countCalendarDaysBetween,
  countCalendarDaysInYear,
  monthChartLabel,
  formatInteger,
  formatHours,
  formatPercent,
  formatCurrencyCompact,
  monitoringPageSize,
  type CardId,
  type MonthlyChartId,
  type HrAnalysisScope,
} from "@/modules/hrControl/domain/hrControlModel";
import EmployeeMovementChart from "@/modules/hrControl/components/EmployeeMovementChart";
import {
  HorizontalBarChart,
  DualBarChart,
  PieSummary,
  CidPieChart,
  MonthlyGroupedChart,
  MonthlyPercentChart,
  ColumnChart,
  DAILY_OVERTIME_MAX_DAYS,
  dailyOvertimeWindow,
  EmployeeDailyOvertimeChart,
  EmployeeOvertimeChart,
  CalendarMonthHeader,
  CardChoices,
  ChartChoices,
} from "@/modules/hrControl/components/hrControlCharts";
import type { HrControlController } from "@/modules/hrControl/hooks/useHrControl";

import "./HrControlView.css";
import { NumeroGiratorio } from "@/common/movimento/NumeroGiratorio";

export function HrControlView(props: HrControlController) {
  // Aba H extra: funcionário clicado no gráfico por funcionário troca "por mês" pelo gráfico dia a dia.
  const [overtimeEmployee, setOvertimeEmployee] = useState<{ id: string; name: string } | null>(null);
  // Equipe clicada em "por equipe": o gráfico por funcionário mostra só as horas feitas naquela equipe.
  const [overtimeTeam, setOvertimeTeam] = useState<{ key: string; label: string } | null>(null);
  const { baseFilteredRecords: allOvertimeRecords, teamGroupFor, employeeById: overtimeEmployeeById } = props;
  const overtimeTeamRecords = useMemo(() => overtimeTeam
    ? allOvertimeRecords.filter((record) => teamGroupFor(record, overtimeEmployeeById.get(record.employeeId)).key === overtimeTeam.key)
    : allOvertimeRecords,
  [allOvertimeRecords, overtimeEmployeeById, overtimeTeam, teamGroupFor]);
  const {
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
    saveSharedCardSettings,
    saveSharedMonthlySettings,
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
    warmSession,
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
  } = props;


  // ---- Aba Geral em capítulos (22/12/2026) ----
  const principais = new Set(["absences", "certificates", "absenteeism", "loss"]);
  const cartao = (metric: (typeof metricCards)[number]) => {
    const Icon = metric.icon;
    return (
                <article className={`hr-metric-card is-${metric.tone} is-customizable`} key={metric.id} onDoubleClick={() => openCardSettings(metric.id)} title="Dê dois cliques para personalizar" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") openCardSettings(metric.id); }}>
                  <div className="hr-metric-icon"><Icon size={24} /></div>
                  <div className="hr-metric-copy">
                    <span>{metric.label}</span>
                    <div className="hr-metric-value-row">
                      <strong><NumeroGiratorio valor={metric.value} /></strong>
                      <div className={`hr-metric-trend is-${metric.trend.tone}`} title={metric.trend.title}>
                        <b>{metric.trend.label}</b><small>{metric.trend.caption}</small>
                      </div>
                    </div>
                    {metric.id === "planned" ? <small className="hr-card-year">Dias úteis do período · feriados excluídos</small> : null}
                    {metric.id === "worked" ? <small className="hr-card-year">{annualDaysReady ? annualWorkedPeriod.first ? `${formatDate(annualWorkedPeriod.first)} a ${formatDate(annualWorkedPeriod.last)}` : `Sem ponto salvo em ${plannedYear}` : annualDaysStatus === "error" ? "Não foi possível consultar os pontos" : "Consultando pontos salvos…"}</small> : null}
                    {metric.id === "workedPeriod" ? <small className="hr-card-year">{workedPeriod.first ? `Dias úteis com ponto salvo · ${formatDate(workedPeriod.first)} a ${formatDate(workedPeriod.last)}` : "Sem ponto salvo no período"}</small> : null}
                    {metric.id === "absenteeism" ? <small className="hr-card-year"
                      title={absenteeismStreakReady && cardMetrics.absenteeismBaseDays ? `${formatInteger(cardMetrics.absenteeismMissed)} falta(s)/atestado(s) em dias úteis ÷ ${formatInteger(cardMetrics.absenteeismBaseDays)} ${absenteeismBaseLabels[cardSettings.absenteeism.absenteeismBase]}` : undefined}>
                      {streakPointData.status === "error" ? "Não foi possível consultar os pontos" : !absenteeismStreakReady ? "Consultando faltas consecutivas…"
                        : cardMetrics.absenteeismBaseDays ? `${formatInteger(cardMetrics.absenteeismMissed)} ÷ ${formatInteger(cardMetrics.absenteeismBaseDays)} funcionário-dia` : `Base: ${absenteeismBaseLabels[cardSettings.absenteeism.absenteeismBase]}`}</small> : null}
                  </div>
                  <Settings2 className="hr-card-settings-icon" size={16} aria-label="Personalizar" />
                </article>
    );
  };
  const umaCasa = (valor: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(valor);
  const h = historiaGeral;
  const fraseResumo = (
    <>
      De {h.periodo}: <b>{formatInteger(h.faltas)} faltas</b> e <b>{formatInteger(h.atestados)} atestados</b>.
      {h.absenteismo !== null ? <> O absenteísmo ficou em <b>{formatPercent(h.absenteismo)}</b>
        {h.difAbs !== null ? (Math.abs(h.difAbs) < 0.05 ? <>, igual ao mesmo trecho de {h.mesAnterior}</>
          : <>, <b className={h.difAbs > 0 ? "is-pior" : "is-melhor"}>{umaCasa(Math.abs(h.difAbs))} {umaCasa(Math.abs(h.difAbs)) === "1" ? "ponto" : "pontos"} {h.difAbs > 0 ? "acima" : "abaixo"}</b> do mesmo trecho de {h.mesAnterior}</>) : null}.</> : null}
      {h.perda > 0 ? <> A perda estimada é de <b>{formatCurrencyCompact(h.perda)}</b>.</> : null}
    </>
  );
  const fraseMeses = !h.pior ? <>Ainda não há meses com ponto salvo para comparar.</> : (
    <>
      O mês com mais ausência foi <b>{h.pior.mes}</b>, com <b>{formatPercent(h.pior.percent)}</b>
      {h.melhor && h.melhor.mes !== h.pior.mes ? <>, e o com menos foi <b>{h.melhor.mes}</b>, com <b>{formatPercent(h.melhor.percent)}</b></> : null}.
      {h.ultimo && h.ultimo.mes !== h.pior.mes ? <> {h.ultimo.mes.charAt(0).toUpperCase() + h.ultimo.mes.slice(1)} está em <b>{formatPercent(h.ultimo.percent)}</b>.</> : null}
    </>
  );
  const fraseEquipes = !h.totalEquipes ? <>Nenhuma falta ou atestado no período.</> : (
    <>
      {h.maiorPercentual ? <><b>{h.maiorPercentual.equipe}</b> tem o maior percentual de ausência: <b>{formatPercent(h.maiorPercentual.percent)}</b> dos dias previstos. </> : null}
      {h.top3.length >= 3 ? <>As 3 equipes com mais faltas e atestados ({h.top3[0]}, {h.top3[1]} e {h.top3[2]}) somam <b>{formatInteger(h.somaTop3)} de {formatInteger(h.totalEquipes)}</b> ({formatPercent(h.somaTop3 / h.totalEquipes * 100)}).</> : null}
    </>
  );
  const longas = h.sequencias.alerta + h.sequencias.abandono;
  const fraseAtencao = (
    <>
      {longas ? <><b>{formatInteger(longas)} {longas === 1 ? "pessoa está" : "pessoas estão"}</b> com 10 ou mais faltas seguidas</> : <>Ninguém está com 10 ou mais faltas seguidas</>}
      {h.sequencias.recorrencia ? <> e <b>{formatInteger(h.sequencias.recorrencia)}</b> com 3 a 9</> : null}.
      {h.maisFaltas[0] ? <> Quem mais faltou no período foi <b>{h.maisFaltas[0].label}</b>, com {formatInteger(h.maisFaltas[0].value)} faltas.</> : null}
    </>
  );

  const hx = historiaHoraExtra;
  const fraseHoraExtra = !hx.total ? <>Nenhuma hora extra no período {hx.periodo}.</> : (
    <>
      De {hx.periodo}: <b>{formatHours(hx.total)} horas extras</b>, feitas por <b>{formatInteger(hx.pessoas)} pessoas</b>, uma média de {formatHours(hx.media)} por pessoa.
      {hx.variacao !== null && Number.isFinite(hx.variacao) ? (Math.abs(hx.variacao) < 0.05 ? <> Igual ao mesmo trecho de {hx.mesAnterior}.</>
        : <> São <b className={hx.variacao > 0 ? "is-pior" : "is-melhor"}>{umaCasa(Math.abs(hx.variacao))}% {hx.variacao > 0 ? "a mais" : "a menos"}</b> que no mesmo trecho de {hx.mesAnterior}.</>) : null}
    </>
  );
  const fraseHoraExtraMeses = !hx.pico ? <>Ainda não há meses com hora extra para comparar.</> : (
    <>
      O mês com mais hora extra foi <b>{hx.pico.mes}</b>, com <b>{formatHours(hx.pico.horas)}</b>.
      {hx.ultimoMes && hx.ultimoMes.mes !== hx.pico.mes ? <> {hx.ultimoMes.mes.charAt(0).toUpperCase() + hx.ultimoMes.mes.slice(1)} está com <b>{formatHours(hx.ultimoMes.horas)}</b>.</> : null}
    </>
  );
  const fraseHoraExtraEquipes = !hx.totalEquipes ? <>Nenhuma hora extra no período.</> : hx.top3.length >= 3 ? (
    <>
      As 3 equipes com mais horas ({hx.top3[0]}, {hx.top3[1]} e {hx.top3[2]}) fizeram <b>{formatHours(hx.somaTop3)}</b>, ou <b>{formatPercent(hx.somaTop3 / hx.totalEquipes * 100)}</b> do total. Clique numa equipe para ver quem fez as horas.
    </>
  ) : <>Clique numa equipe para ver quem fez as horas.</>;
  const fraseHoraExtraPessoas = !hx.maisHoras ? <>Ninguém fez hora extra no período.</> : (
    <>
      Quem mais fez foi <b>{hx.maisHoras.nome}</b>, com <b>{formatHours(hx.maisHoras.horas)}</b>. Clique num nome para ver as horas dia a dia.
    </>
  );

  // Aba Tipos de Faltas (22/12/2026): frases a partir dos próprios gráficos da aba.
  const tiposEscolhidos = new Set((absenceTypeFilters || []).map((type: string) => absenceTypeLabels[type]));
  const tiposVisiveis = absencePieRows
    .filter((row) => row.value > 0 && (!tiposEscolhidos.size || tiposEscolhidos.has(row.label)))
    .sort((left, right) => right.value - left.value);
  const totalTipos = tiposVisiveis.reduce((sum, row) => sum + row.value, 0);
  const fraseTipos = !totalTipos ? <>Nenhuma ausência no período.</> : (
    <>
      Foram <b>{formatInteger(totalTipos)} ausências</b> no período. A mais comum foi <b>{tiposVisiveis[0].label}</b>, com {formatInteger(tiposVisiveis[0].value)} ({formatPercent(tiposVisiveis[0].value / totalTipos * 100)})
      {tiposVisiveis.length > 2 ? <>, seguida de {tiposVisiveis[1].label} ({formatInteger(tiposVisiveis[1].value)}) e {tiposVisiveis[2].label} ({formatInteger(tiposVisiveis[2].value)})</>
        : tiposVisiveis.length === 2 ? <>, seguida de {tiposVisiveis[1].label} ({formatInteger(tiposVisiveis[1].value)})</> : null}.
    </>
  );
  const lider = repeatedAbsenceRows[0];
  const fraseTiposPessoas = !repeatedAbsenceRows.length ? <>Ninguém somou mais de 3 faltas e atestados no período.</> : (
    <>
      <b>{formatInteger(repeatedAbsenceCount)} {repeatedAbsenceCount === 1 ? "pessoa somou" : "pessoas somaram"}</b> mais de 3 faltas e atestados no período.
      {repeatedAbsenceCount > repeatedAbsenceRows.length ? <> O gráfico mostra as {formatInteger(repeatedAbsenceRows.length)} com mais.</> : null}
      {lider ? <> Quem mais somou foi <b>{lider.label}</b>, com {formatInteger(lider.primary)} {lider.primary === 1 ? "falta" : "faltas"} e {formatInteger(lider.secondary)} {lider.secondary === 1 ? "atestado" : "atestados"}.</> : null}
    </>
  );

  // Aba Monitoramento (22/12/2026): sequências em andamento até o último ponto salvo.
  const seqRecorrencia = unjustifiedAbsenceRuns.filter((run) => run.days >= 3 && run.days < 10).length;
  const seqAlerta = unjustifiedAbsenceRuns.filter((run) => run.days >= 10 && run.days < 30).length;
  const seqAbandono = unjustifiedAbsenceRuns.filter((run) => run.days >= 30).length;
  const seqTotal = seqRecorrencia + seqAlerta + seqAbandono;
  const seqMaior = unjustifiedAbsenceRuns[0];
  const contaPessoas = (n: number) => `${formatInteger(n)} ${n === 1 ? "pessoa" : "pessoas"}`;
  const fraseMonitoramento = !seqTotal ? <>Ninguém está com 3 ou mais faltas seguidas até o último ponto salvo ({formatDate(monitoringReferenceDate)}).</> : (
    <>
      Até o último ponto salvo ({formatDate(monitoringReferenceDate)}), <b>{contaPessoas(seqTotal)}</b> {seqTotal === 1 ? "está" : "estão"} com 3 ou mais faltas seguidas:
      {" "}<b>{formatInteger(seqAbandono)}</b> com 30 dias ou mais, <b>{formatInteger(seqAlerta)}</b> com 10 a 29 e <b>{formatInteger(seqRecorrencia)}</b> com 3 a 9.
      {seqMaior ? <> A sequência mais longa é de <b>{seqMaior.employeeName}</b>, com {formatInteger(seqMaior.days)} dias desde {formatDate(seqMaior.startDate)}.</> : null}
      {" "}Falta pendente de confirmação não entra na conta. Clique numa faixa para filtrar a lista.
    </>
  );

  // Aba CID's (22/12/2026): resumo dos atestados por categoria de CID.
  const cidTotal = cidRows.reduce((sum, row) => sum + row.count, 0);
  const cidComCodigo = cidRows.filter((row) => !row.category.startsWith("Sem CID"));
  const cidSemCodigo = cidTotal - cidComCodigo.reduce((sum, row) => sum + row.count, 0);
  // "Cadastrados no ponto" = CID digitado que não está na lista do sistema, sem categoria.
  const cidForaDaLista = cidComCodigo.find((row) => row.category === "Cadastrados no ponto")?.count || 0;
  const cidCategoriaTopo = cidComCodigo.find((row) => row.category !== "Cadastrados no ponto");
  const cidMaisComum = cidComCodigo.flatMap((row) => row.cids).sort((left, right) => right.count - left.count)[0];
  const fraseCids = !cidTotal ? <>Nenhum atestado no período.</> : (
    <>
      Foram <b>{formatInteger(cidTotal)} {cidTotal === 1 ? "atestado" : "atestados"}</b> no período
      {cidSemCodigo ? <>, {formatInteger(cidSemCodigo)} sem CID informado</> : null}
      {cidForaDaLista ? <> e {formatInteger(cidForaDaLista)} com CID que o sistema ainda não sabe agrupar (aparecem como Cadastrados no ponto)</> : null}.
      {cidCategoriaTopo ? <> Entre os agrupados, a categoria que mais apareceu foi <b>{cidCategoriaTopo.category}</b>, com {formatInteger(cidCategoriaTopo.count)} ({formatPercent(cidCategoriaTopo.count / cidTotal * 100)}).</> : null}
      {cidMaisComum ? <> O CID mais comum foi <b>{cidMaisComum.label}</b>, {formatInteger(cidMaisComum.count)} {cidMaisComum.count === 1 ? "vez" : "vezes"}.</> : null}
    </>
  );

  return (
    <section className="page hr-control-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Controle RH</h1>
          <p className="page-subtitle">Indicadores de ponto, absenteísmo e atestados por categoria de CID.</p>
        </div>
        
      </div>
<div className="hr-control-content d-flex align-items-center gap-2">
      <div className="hr-screen-tabs" role="tablist" aria-label="Telas do Controle RH">
        {microScreens.map((screen) => {
          const Icon = screen.icon;
          return (
            <button
              key={screen.key}
              type="button"
              className={activeView === screen.key ? "is-active" : ""}
              onClick={() => setActiveView(screen.key)}
              role="tab"
              aria-selected={activeView === screen.key}
            >
              <Icon size={16} />
              {screen.label}
            </button>
          );
        })}
      </div>
      
      <div className="hr-header-actions">
          <div className="hr-scope-controls" aria-label="Escopo da análise">
            <label className="field">
              Analisar por
              <select
                value={analysisScope}
                onChange={(event) => {
                  const nextScope = event.target.value as HrAnalysisScope;
                  setAnalysisScope(nextScope);
                  setTeamIds([]);
                  if (nextScope === "group") setSelectedGroupId(defaultGroupId);
                  if (nextScope === "company") setCompanyIds([]);
                }}
              >
                <option value="group">Grupo</option>
                <option value="company">Empresa</option>
              </select>
            </label>
            {analysisScope === "group" ? (
              <label className="field">
                Grupo
                <select
                  value={selectedGroupId}
                  onChange={(event) => {
                    setSelectedGroupId(event.target.value);
                    setTeamIds([]);
                  }}
                >
                  <option value="">Selecione um grupo</option>
                  {groupOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="field">
                Empresa
                <select
                  value={companyIds[0] || ""}
                  onChange={(event) => {
                    setCompanyIds(event.target.value ? [event.target.value] : []);
                    setTeamIds([]);
                  }}
                >
                  <option value="">Selecione uma empresa</option>
                  {companyOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <span className={`hr-load-badge ${recordsLoading || savedDaysLoading || (data.loading && !warmSession) || !periodReady ? "is-loading" : ""}`}>
            {recordsLoading || savedDaysLoading || (data.loading && !warmSession) || !periodReady ? "Atualizando dados" : recordsError ? "Não foi possível atualizar os pontos" : `${formatInteger(baseFilteredRecords.length)} registro(s) de ${formatInteger(savedActiveDates.length)} dia(s) salvo(s)`}
          </span>
        </div>
</div>
      <div className="filters-panel hr-control-filters">
        <Search size={18} />
        <div className="hr-date-picker" ref={startCalendarRef}>
          <span className="hr-date-label" id="hr-start-date-label">Data inicial</span>
          <button
            className="hr-date-trigger"
            type="button"
            aria-labelledby="hr-start-date-label"
            aria-expanded={startCalendarOpen}
            aria-haspopup="dialog"
            disabled={activeView === "absenceMonitoring"}
            onClick={() => {
              if (activeView === "absenceMonitoring") return;
              setCalendarMonth(monthStartISO(startDate || localTodayISO()));
              setEndCalendarOpen(false);
              setStartCalendarOpen((open) => !open);
            }}
          >
            <span>{startDate ? formatDate(startDate) : "Selecione a data"}</span>
            <CalendarDays size={16} />
          </button>
          {startCalendarOpen && activeView !== "absenceMonitoring" && (
            <div className="hr-calendar-popover" role="dialog" aria-label="Selecionar data inicial">
              <CalendarMonthHeader calendarMonth={calendarMonth} onChange={setCalendarMonth} />
              <div className="hr-calendar-grid" role="grid" aria-label="Dias do mês">
                {["D", "S", "T", "Q", "Q", "S", "S"].map((day, index) => <span key={index} className="hr-calendar-weekday">{day}</span>)}
                {calendarDays.map((day) => (
                  <button
                    key={day}
                    type="button"
                    className={`${day.slice(0, 7) !== calendarMonth.slice(0, 7) ? "is-outside" : ""} ${day === startDate ? "is-selected" : ""}`}
                    aria-label={formatDate(day)}
                    aria-pressed={day === startDate}
                    onClick={() => { setPeriodMode("custom"); setStartDate(day); setStartCalendarOpen(false); }}
                  >{Number(day.slice(-2))}</button>
                ))}
              </div>
              <div className="hr-calendar-actions" aria-label="Atalhos de data inicial">
                <button type="button" onClick={() => { setPeriodMode("custom"); setStartDate(""); setStartCalendarOpen(false); }}>Limpar</button>
                <button type="button" onClick={() => { const current = localTodayISO(); setPeriodMode("custom"); setStartDate(current); setEndDate(current); setStartCalendarOpen(false); }}>Hoje</button>
                <button type="button" onClick={() => { selectPeriod("currentMonth"); setStartCalendarOpen(false); }}>Este Mês</button>
                <button type="button" onClick={() => { selectPeriod("previousMonth"); setStartCalendarOpen(false); }}>Mês passado</button>
                <button type="button" onClick={() => { selectPeriod("currentWeek"); setStartCalendarOpen(false); }}>Esta semana</button>
              </div>
            </div>
          )}
        </div>
        <div className="hr-date-picker" ref={endCalendarRef}>
          <span className="hr-date-label" id="hr-end-date-label">Data final</span>
          <button
            className="hr-date-trigger"
            type="button"
            aria-labelledby="hr-end-date-label"
            aria-expanded={endCalendarOpen}
            aria-haspopup="dialog"
            disabled={activeView === "absenceMonitoring"}
            onClick={() => {
              if (activeView === "absenceMonitoring") return;
              setCalendarMonth(monthStartISO(endDate || localTodayISO()));
              setStartCalendarOpen(false);
              setEndCalendarOpen((open) => !open);
            }}
          >
            <span>{endDate ? formatDate(endDate) : "Selecione a data"}</span>
            <CalendarDays size={16} />
          </button>
          {endCalendarOpen && activeView !== "absenceMonitoring" && (
            <div className="hr-calendar-popover" role="dialog" aria-label="Selecionar data final">
              <CalendarMonthHeader calendarMonth={calendarMonth} onChange={setCalendarMonth} maxMonth={monthStartISO(localTodayISO())} />
              <div className="hr-calendar-grid" role="grid" aria-label="Dias do mês">
                {["D", "S", "T", "Q", "Q", "S", "S"].map((day, index) => <span key={index} className="hr-calendar-weekday">{day}</span>)}
                {calendarDays.map((day) => (
                  <button
                    key={day}
                    type="button"
                    className={`${day.slice(0, 7) !== calendarMonth.slice(0, 7) ? "is-outside" : ""} ${day === endDate ? "is-selected" : ""}`}
                    aria-label={formatDate(day)}
                    aria-pressed={day === endDate}
                    disabled={day > localTodayISO()}
                    onClick={() => { setPeriodMode("custom"); setEndDate(day); setEndCalendarOpen(false); }}
                  >{Number(day.slice(-2))}</button>
                ))}
              </div>
              <div className="hr-calendar-actions" aria-label="Atalhos de data final">
                <button type="button" onClick={() => { setPeriodMode("custom"); setEndDate(""); setEndCalendarOpen(false); }}>Limpar</button>
                <button type="button" onClick={() => { setPeriodMode("custom"); setEndDate(localTodayISO()); setEndCalendarOpen(false); }}>Hoje</button>
                <button type="button" onClick={() => selectEndPeriod("currentMonth")}>Este Mês</button>
                <button type="button" onClick={() => selectEndPeriod("previousMonth")}>Mês passado</button>
                <button type="button" onClick={() => selectEndPeriod("currentWeek")}>Esta semana</button>
              </div>
            </div>
          )}
        </div>
        <label className="field">
          Semana
          <select value={weekKey} onChange={(event) => setWeekKey(event.target.value)} disabled={activeView === "absenceMonitoring"}>
            <option value="all">Todas</option>
            {weekOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <MultiSelect
          showLabel
          label="Funcionários"
          placeholder="Funcionários"
          value={employeeIds}
          onChange={setEmployeeIds}
          options={employeeOptions}
        />
        <MultiSelect
          showLabel
          label="Função"
          placeholder="Função"
          value={functionKeys}
          onChange={setFunctionKeys}
          options={functionOptions}
        />
        <MultiSelect
          showLabel
          label="CPF"
          placeholder="CPF"
          value={cpfValues}
          onChange={setCpfValues}
          options={cpfOptions}
        />
        <MultiSelect
          showLabel
          label="Departamento"
          placeholder="Departamento"
          value={departmentIds}
          onChange={(nextValues) => {
            setDepartmentIds(nextValues);
            setSectorIds([]);
            setSubsectorIds([]);
          }}
          options={departmentOptions}
        />
        <MultiSelect
          showLabel
          label="Setor"
          placeholder="Setor"
          value={sectorIds}
          onChange={(nextValues) => {
            setSectorIds(nextValues);
            setSubsectorIds([]);
          }}
          options={sectorOptions}
        />
        <MultiSelect
          showLabel
          label="Subsetor"
          placeholder="Subsetor"
          value={subsectorIds}
          onChange={setSubsectorIds}
          options={subsectorOptions}
        />
        <MultiSelect
          showLabel
          label="Equipe do dia"
          placeholder="Equipe do dia"
          value={teamIds}
          onChange={setTeamIds}
          options={teamOptions}
        />
        {activeView === "absenceTypes" ? (
          <MultiSelect
            showLabel
            label="Tipo de falta"
            placeholder="Tipo de falta"
            value={absenceTypeFilters}
            onChange={setAbsenceTypeFilters}
            options={absenceTypeOptions}
          />
        ) : null}
        {activeView === "cids" ? (
          <MultiSelect
            showLabel
            label="Categoria CID"
            placeholder="Categoria CID"
            value={cidCategoryFilters}
            onChange={setCidCategoryFilters}
            options={cidCategoryOptions}
          />
        ) : null}
        <ClearFiltersButton active={hasActiveFilters} onClear={clearFilters} />
      </div>

      {invalidRange ? (
        <div className="empty-state">
          <h2>Período inválido</h2>
          <p>A data inicial precisa ser menor ou igual à data final.</p>
        </div>
      ) : null}

      {!invalidRange && !periodReady ? (
        <div className="hr-dashboard-loading" role="status" aria-live="polite">
          <span className="hr-dashboard-loading-spinner" aria-hidden="true" />
          <strong>{savedDaysError || recordsError ? "Não foi possível carregar os registros do período." : "Carregando os dados do Controle RH…"}</strong>
          <small>{savedDaysError || recordsError ? "Verifique a conexão e reabra a tela para tentar novamente." : "Os indicadores serão exibidos após a conferência dos pontos salvos."}</small>
        </div>
      ) : null}

      {editingCard && draftCard && selectedMetric ? (
        <div className="hr-card-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingCard(null); }}>
          <section className="hr-card-modal" role="dialog" aria-modal="true" aria-labelledby="hr-card-modal-title" onKeyDown={(event) => { if (event.key === "Escape") setEditingCard(null); }}>
            <button className="hr-card-modal-close" type="button" aria-label="Fechar" onClick={() => setEditingCard(null)}><X size={20} /></button>
            <h2 id="hr-card-modal-title">Personalizar: {selectedMetric.label.toLocaleLowerCase("pt-BR")}</h2>
            <p>{editingCard === "worked" ? "Conta os dias úteis entre a primeira e a última data de ponto salva no ano." : editingCard === "workedPeriod" ? "Conta os dias úteis do período filtrado que têm ponto salvo." : editingCard === "planned" ? "Escolha o ano e os dias da semana. Feriados marcados no Controle de Ponto são excluídos." : editingCard === "absenteeism" ? "Escolha os tipos de falta e a base usada para calcular o percentual." : "Escolha quais registros entram neste indicador."}</p>
            <div className="hr-card-modal-sections">
              {editingCard === "employees" ? <>
                <CardChoices title="Tipo de vínculo" field="kinds" value={draftCard} onChange={setDraftCard} options={[
                  { value: "contract", label: employeeKindLabels.contract }, { value: "company", label: employeeKindLabels.company },
                  { value: "diarist", label: "Diaristas" },
                ]} />
              </> : (editingCard === "planned" || editingCard === "worked" || editingCard === "workedPeriod") ? <>
                <details className="hr-card-choice-group">
                  <summary>Ano das bases anuais do absenteísmo<span>{draftPlannedYear}</span></summary>
                  <div className="hr-card-choice-list">
                    <label className="hr-planned-year-label">Ano
                      <input type="number" min="2000" max="2100" step="1" value={draftPlannedYear}
                        onChange={(event) => setDraftPlannedYear(Number(event.target.value))} />
                    </label>
                  </div>
                </details>
                <CardChoices title="Dias úteis considerados" field="plannedWeekdays" value={draftCard}
                  onChange={setDraftCard} options={weekdayOptions} />
              </> : <>
                {(editingCard === "absenteeism" || editingCard === "loss") ? <CardChoices title="Tipo de vínculo" field="kinds" value={draftCard} onChange={setDraftCard} options={[
                  { value: "contract", label: employeeKindLabels.contract }, { value: "company", label: employeeKindLabels.company },
                  { value: "diarist", label: "Diaristas" },
                ]} /> : null}
                <CardChoices title="Tipos de falta" field="types" value={draftCard} onChange={setDraftCard}
                  options={Object.entries(absenceLabels).map(([value, label]) => ({ value, label }))} />
                {editingCard === "absenteeism" ? <>
                  <details className="hr-card-choice-group">
                    <summary>Base de cálculo<span>{absenteeismBaseLabels[draftCard.absenteeismBase]}</span></summary>
                    <div className="hr-card-choice-list" role="radiogroup" aria-label="Base de cálculo do absenteísmo">
                      {(["period", "worked", "planned"] as const).map((base) => <label key={base}>
                        <input type="radio" name="hr-absenteeism-base" checked={draftCard.absenteeismBase === base}
                          onChange={() => setDraftCard({ ...draftCard, absenteeismBase: base })} />{absenteeismBaseLabels[base]}
                      </label>)}
                    </div>
                  </details>
                  <label className="hr-card-choice-group hr-card-choice-toggle" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, cursor: "pointer" }}>
                    <span>Considerar funcionários com mais de 10 faltas consecutivas</span>
                    <input type="checkbox" checked={draftCard.considerConsecutiveAbsences}
                      onChange={(event) => setDraftCard({ ...draftCard, considerConsecutiveAbsences: event.target.checked })} />
                  </label>
                </> : null}
                {draftCard.types.includes("leave") ? <CardChoices title="Afastado · motivo" field="leaveReasons" value={draftCard} onChange={setDraftCard}
                  options={[...leaveReasons, "Não especificado"].map((label) => ({ value: label, label }))} /> : null}
                {draftCard.types.includes("license") ? <CardChoices title="Licença · modalidade" field="licenses" value={draftCard} onChange={setDraftCard}
                  options={[...licenseReasons, "Não especificado"].map((label) => ({ value: label, label }))} /> : null}
                {draftCard.types.includes("dayOff") ? <CardChoices title="Folga · dias da semana" field="dayOffDays" value={draftCard} onChange={setDraftCard} options={weekdayOptions} /> : null}
              </>}
            </div>
            <div className="hr-card-modal-preview">{editingCard === "workedPeriod" ? "Período filtrado" : editingCard === "employees" ? "Funcionários ativos" : editingCard === "planned" ? "Calendário anual" : editingCard === "worked" ? "Período de ponto" : editingCard === "absenteeism" ? "Cálculo do absenteísmo" : editingCard === "loss" ? "Perda calculada" : "Critérios selecionados"}: <strong>{editingCard === "workedPeriod" ? `${formatInteger(workedPeriod.days)} dia(s) úteis com ponto salvo` : editingCard === "employees" ? formatInteger(draftEmployeeTotal) : editingCard === "planned" ? `${formatInteger(countCalendarDaysInYear(draftPlannedYear, draftCard.plannedWeekdays, annualHolidayDates))} dia(s) em ${draftPlannedYear} · feriados excluídos` : editingCard === "worked" ? draftPlannedYear === plannedYear && annualDaysReady && annualWorkedPeriod.first ? `${formatInteger(countCalendarDaysBetween(annualWorkedPeriod.first, annualWorkedPeriod.last, draftCard.plannedWeekdays, annualHolidayDates))} dia(s) de ${formatDate(annualWorkedPeriod.first)} a ${formatDate(annualWorkedPeriod.last)}` : `Consultar datas salvas em ${draftPlannedYear} ao aplicar` : editingCard === "absenteeism" ? draftAbsenteeismPreview : editingCard === "loss" ? `${draftCard.types.map((type) => absenceLabels[type]).join(" + ") || "Nenhum tipo"} · ${draftCard.kinds.length} vínculo(s) · ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(sumCardLoss(draftCard))}` : `${draftCard.types.map((type) => absenceLabels[type]).join(" + ") || "Nenhum tipo"}`}</strong></div>
            {editingCard === "employees" ? <small>Este card mostra o total de funcionários ativos no cadastro, conforme o tipo de vínculo selecionado.</small> : null}
            {sharedMessage ? <p className="hr-card-modal-error" role="alert">{sharedMessage}</p> : null}
            <div className="hr-card-modal-actions">
              <button type="button" className="hr-card-default-button" disabled={savingShared} onClick={saveSharedCardSettings}>Visualização Padrão</button>
              <button type="button" onClick={() => setEditingCard(null)}>Cancelar</button>
              <button type="button" className="hr-card-apply-button" onClick={applyCardSettings}>Aplicar filtros</button>
            </div>
            <small>{editingCard === "planned" || editingCard === "worked" || editingCard === "workedPeriod" ? "O ano volta ao ano vigente ao sair desta tela. No grupo, feriados de qualquer empresa selecionada são excluídos. " : editingCard === "absenteeism" ? "Com esta opção marcada, quem faltou em mais de 10 dias úteis de ponto seguidos, terminando na data final filtrada, sai da conta. Uma presença no último ponto salvo até essa data zera a sequência. As faltas seguem o período filtrado; as bases anuais seguem o ano e os feriados dos cards de dias. " : ""}Aplicar filtros dura até sair do Controle RH. Visualização Padrão salva os critérios para todos, sem fixar o ano.</small>
          </section>
        </div>
      ) : null}

      {editingChart && draftChart ? (
        <div className="hr-card-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingChart(null); }}>
          <section className="hr-card-modal" role="dialog" aria-modal="true" aria-labelledby="hr-chart-modal-title"
            onKeyDown={(event) => { if (event.key === "Escape") setEditingChart(null); }}>
            <button className="hr-card-modal-close" type="button" aria-label="Fechar" onClick={() => setEditingChart(null)}><X size={20} /></button>
            <h2 id="hr-chart-modal-title">Personalizar: {editingChart === "monthlyCount" ? "faltas por mês" : "% de faltas por mês"}</h2>
            <p>Escolha os tipos de falta exibidos nos últimos 12 meses até o último ponto salvo.</p>
            <div className="hr-card-modal-sections">
              <ChartChoices title="Tipos de falta" field="types" value={draftChart} onChange={setDraftChart}
                options={Object.entries(absenceLabels).map(([value, label]) => ({ value, label }))} />
              {draftChart.types.includes("leave") ? <ChartChoices title="Afastado · motivo" field="leaveReasons" value={draftChart} onChange={setDraftChart}
                options={[...leaveReasons, "Não especificado"].map((label) => ({ value: label, label }))} /> : null}
              {draftChart.types.includes("license") ? <ChartChoices title="Licença · modalidade" field="licenses" value={draftChart} onChange={setDraftChart}
                options={[...licenseReasons, "Não especificado"].map((label) => ({ value: label, label }))} /> : null}
              {draftChart.types.includes("dayOff") ? <ChartChoices title="Folga · dias da semana" field="dayOffDays" value={draftChart} onChange={setDraftChart}
                options={weekdayOptions} /> : null}
            </div>
            <div className="hr-card-modal-preview">{monthlyChartsReady ? <>
              Últimos 12 meses: <strong>{formatInteger(draftMonthlyRows.reduce((sum, row) => sum + row.missedDays, 0))} ocorrência(s) · {monthChartLabel(monthlyKeys[0] || monthKey(monthAnchorDate))} a {monthChartLabel(monthlyKeys[monthlyKeys.length - 1] || monthKey(monthAnchorDate))}{editingChart === "monthlyPercent" ? ` · último mês: ${formatPercent(draftMonthlyRows[draftMonthlyRows.length - 1]?.percent || 0)}` : ""}</strong>
            </> : monthlyRangeData.status === "error" || monthlySavedDaysStatus === "error" ? "Não foi possível consultar os meses." : "Consultando os últimos 12 meses…"}</div>
            {sharedMessage ? <p className="hr-card-modal-error" role="alert">{sharedMessage}</p> : null}
            <div className="hr-card-modal-actions">
              <button type="button" className="hr-card-default-button" disabled={savingShared} onClick={saveSharedMonthlySettings}>Visualização Padrão</button>
              <button type="button" onClick={() => setEditingChart(null)}>Cancelar</button>
              <button type="button" className="hr-card-apply-button" onClick={applyMonthlySettings}>Aplicar filtros</button>
            </div>
            <small>Empresa, equipe e funcionário seguem os filtros da tela. Os gráficos mostram sempre 12 meses, independentemente das datas inicial e final. Aplicar filtros dura até sair do Controle RH; Visualização Padrão salva os critérios para todos.</small>
          </section>
        </div>
      ) : null}

      {periodReady && activeView === "general" ? (
        <>
          {/* Aba Geral em capítulos (22/12/2026): cada um abre com uma frase que
              resume o que os números e gráficos de baixo mostram. */}
          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">1</span>
              <div>
                <h2>Como foi o período</h2>
                <p className="hr-capitulo__frase">{fraseResumo}</p>
              </div>
            </header>
            <div className="hr-metric-grid hr-summary-metrics hr-metricas-principais" aria-label="Números principais do período">
              {metricCards.filter((metric) => principais.has(metric.id)).map((metric) => cartao(metric))}
            </div>
            <details className="hr-mais-numeros">
              <summary>Mais números do período</summary>
              <div className="hr-metric-grid hr-summary-metrics hr-metricas-compactas" aria-label="Outros números do período">
                {metricCards.filter((metric) => !principais.has(metric.id)).map((metric) => cartao(metric))}
              </div>
            </details>
          </section>

          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">2</span>
              <div>
                <h2>Mês a mês</h2>
                <p className="hr-capitulo__frase">{fraseMeses}</p>
              </div>
            </header>
            <div className="hr-dashboard-grid hr-general-dashboard">
            <section className="hr-chart-panel" onDoubleClick={() => openMonthlySettings("monthlyPercent")}>
              <header className="hr-chart-header">
                <div>
                  <h2><ChartColumn size={18} /> Tipos selecionados / dias previstos do mês (%)</h2>
                  <span>Meses com ponto salvo · {monthChartLabel(monthlyCountRows[0]?.key || monthKey(monthAnchorDate))} a {monthChartLabel(monthlyCountRows[monthlyCountRows.length - 1]?.key || monthKey(monthAnchorDate))}</span>
                </div>
                <button type="button" className="hr-chart-settings-button" onClick={() => openMonthlySettings("monthlyPercent")}><Settings2 size={16} /> Personalizar</button>
              </header>
              {monthlyChartsReady ? <MonthlyPercentChart rows={monthlyPercentRows} types={chartSettings.monthlyPercent.types} />
                : <div className="hr-empty-chart">{monthlyRangeData.status === "error" || monthlySavedDaysStatus === "error" ? "Não foi possível carregar os 12 meses." : "Carregando os 12 meses…"}</div>}
            </section>
            <section className="hr-chart-panel" onDoubleClick={() => openMonthlySettings("monthlyCount")}>
              <header className="hr-chart-header">
                <div>
                  <h2><ChartColumn size={18} /> Faltas e atestados por mês</h2>
                  <span>Meses com ponto salvo · {monthChartLabel(monthlyCountRows[0]?.key || monthKey(monthAnchorDate))} a {monthChartLabel(monthlyCountRows[monthlyCountRows.length - 1]?.key || monthKey(monthAnchorDate))}</span>
                </div>
                <button type="button" className="hr-chart-settings-button" onClick={() => openMonthlySettings("monthlyCount")}><Settings2 size={16} /> Personalizar</button>
              </header>
              {monthlyChartsReady ? <MonthlyGroupedChart rows={monthlyCountRows} types={chartSettings.monthlyCount.types} />
                : <div className="hr-empty-chart">{monthlyRangeData.status === "error" || monthlySavedDaysStatus === "error" ? "Não foi possível carregar os 12 meses." : "Carregando os 12 meses…"}</div>}
            </section>
            </div>
          </section>

          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">3</span>
              <div>
                <h2>Onde as ausências se concentram</h2>
                <p className="hr-capitulo__frase">{fraseEquipes}</p>
              </div>
            </header>
            <div className="hr-dashboard-grid hr-general-dashboard">
            <section className="hr-chart-panel">
              <header className="hr-chart-header">
                <div>
                  <h2><ChartColumn size={18} /> % por equipe do dia</h2>
                  <span>Faltas + atestados / dias previstos</span>
                </div>
              </header>
              <HorizontalBarChart rows={teamAbsencePercentRows} formatter={formatPercent} />
            </section>
            <section className="hr-chart-panel">
              <header className="hr-chart-header">
                <div>
                  <h2><ChartColumn size={18} /> Ausência por equipe do dia</h2>
                  <span>Atestados + faltas - {periodText}</span>
                </div>
              </header>
              <HorizontalBarChart rows={teamAbsenceRows} />
            </section>
            </div>
          </section>

          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">4</span>
              <div>
                <h2>Quem precisa de atenção</h2>
                <p className="hr-capitulo__frase">{fraseAtencao}</p>
              </div>
            </header>
            <div className="hr-dashboard-grid hr-general-dashboard">
              <section className="hr-chart-panel hr-atencao">
                <header className="hr-chart-header">
                  <div>
                    <h2><AlertTriangle size={18} /> Faltas seguidas</h2>
                    <span>Até o último ponto salvo. Clique para ver no Monitoramento</span>
                  </div>
                </header>
                <div className="hr-atencao__faixas">
                  {([
                    { filtro: "recurrence", rotulo: "3 a 9 dias", valor: historiaGeral.sequencias.recorrencia, tom: "is-laranja" },
                    { filtro: "alert", rotulo: "10 a 29 dias", valor: historiaGeral.sequencias.alerta, tom: "is-amarelo" },
                    { filtro: "abandonment", rotulo: "30 dias ou mais", valor: historiaGeral.sequencias.abandono, tom: "is-vermelho" },
                  ] as const).map((faixa) => (
                    <button key={faixa.filtro} type="button" className={`hr-atencao__faixa ${faixa.tom}`}
                      onClick={() => { setMonitoringRiskFilter(faixa.filtro); setActiveView("absenceMonitoring"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                      <strong>{formatInteger(faixa.valor)}</strong>
                      <span>{faixa.rotulo}</span>
                    </button>
                  ))}
                </div>
                {historiaGeral.sequenciasLongas.length ? (
                  <ul className="hr-atencao__lista">
                    {historiaGeral.sequenciasLongas.map((run) => (
                      <li key={`${run.employeeId}-${run.startDate}`}>
                        <span>{run.employeeName}</span>
                        <b>{formatInteger(run.days)} dias</b>
                        <small>desde {formatDate(run.startDate)}</small>
                      </li>
                    ))}
                  </ul>
                ) : <div className="hr-empty-chart">Ninguém com 10 ou mais faltas seguidas.</div>}
              </section>

              <section className="hr-chart-panel">
                <header className="hr-chart-header">
                  <div>
                    <h2><Users size={18} /> Quem mais faltou</h2>
                    <span>Faltas em dia útil no período, com a equipe do dia</span>
                  </div>
                </header>
                {historiaGeral.maisFaltas.length ? <HorizontalBarChart rows={historiaGeral.maisFaltas} />
                  : <div className="hr-empty-chart">Nenhuma falta no período.</div>}
              </section>
            </div>
          </section>

          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">5</span>
              <div>
                <h2>Entradas e saídas</h2>
                <p className="hr-capitulo__frase">Quantas pessoas foram admitidas e desligadas em cada mês.</p>
              </div>
            </header>
            <div className="hr-dashboard-grid hr-general-dashboard hr-capitulo--largo">
            <section className="hr-chart-panel">
              <header className="hr-chart-header">
                <div>
                  <h2><ChartColumn size={18} /> Admissões x demissões por mês</h2>
                  <span>Evolução do quadro de funcionários</span>
                </div>
              </header>
              <EmployeeMovementChart employees={data.employees} startDate={startDate} endDate={endDate} />
            </section>
            </div>
          </section>
        </>
      ) : null}

      {periodReady && activeView === "overtime" ? (
        <>
          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">1</span>
              <div>
                <h2>Quanto foi feito</h2>
                <p className="hr-capitulo__frase">{fraseHoraExtra}</p>
              </div>
            </header>
            <div className="hr-metric-grid hr-summary-metrics hr-metricas-principais hr-metricas-tres" aria-label="Resumo das horas extras">
              {([
                { id: "he-total", rotulo: "Horas extras", valor: formatHours(historiaHoraExtra.total), tom: "is-blue", icone: Clock },
                { id: "he-pessoas", rotulo: "Pessoas que fizeram", valor: formatInteger(historiaHoraExtra.pessoas), tom: "is-green", icone: Users },
                { id: "he-media", rotulo: "Média por pessoa", valor: formatHours(historiaHoraExtra.media), tom: "is-yellow", icone: ChartColumn },
              ] as const).map((item) => {
                const Icone = item.icone;
                return (
                  <article key={item.id} className={`hr-metric-card ${item.tom}`}>
                    <div className="hr-metric-icon"><Icone size={24} /></div>
                    <div className="hr-metric-copy">
                      <span>{item.rotulo}</span>
                      <div className="hr-metric-value-row"><strong><NumeroGiratorio valor={item.valor} /></strong></div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">2</span>
              <div>
                <h2>Mês a mês</h2>
                <p className="hr-capitulo__frase">{fraseHoraExtraMeses}</p>
              </div>
            </header>
            <div className="hr-dashboard-grid hr-general-dashboard hr-capitulo--largo">
            <section className="hr-chart-panel hr-wide-chart">
                <header className="hr-chart-header">
                  <div>
                    <h2><ChartColumn size={18} /> Horas extras por mês</h2>
                    <span>{monthlyChartsReady ? "Somatório de HE nos meses com ponto salvo" : "Carregando os meses..."}</span>
                  </div>
                </header>
                <ColumnChart rows={overtimeByMonth} formatter={formatHours} color="#1f95ed" />
              </section>
            </div>
          </section>

          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">3</span>
              <div>
                <h2>Em quais equipes</h2>
                <p className="hr-capitulo__frase">{fraseHoraExtraEquipes}</p>
              </div>
            </header>
            <div className="hr-dashboard-grid hr-general-dashboard hr-capitulo--largo">
            <section className="hr-chart-panel hr-wide-chart">
              <header className="hr-chart-header">
                <div>
                  <h2><ChartColumn size={18} /> Horas extras por equipe do dia</h2>
                  <span>{periodText} · clique em uma equipe para ver quem fez as horas</span>
                </div>
              </header>
              <HorizontalBarChart
                rows={overtimeByTeam}
                formatter={formatHours}
                selectedId={overtimeTeam?.key}
                onSelect={(row) => {
                  if (!row.id) return;
                  setOvertimeTeam((current) => current?.key === row.id ? null : { key: row.id!, label: row.label });
                  setOvertimeEmployee(null);
                }}
              />
            </section>
            </div>
          </section>

          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">4</span>
              <div>
                <h2>Quem fez</h2>
                <p className="hr-capitulo__frase">{fraseHoraExtraPessoas}</p>
              </div>
            </header>
            <div className="hr-dashboard-grid hr-general-dashboard hr-capitulo--largo">
            <section className="hr-chart-panel hr-wide-chart">
              <header className="hr-chart-header">
                <div>
                  <h2><ChartColumn size={18} /> Horas extras por funcionário{overtimeTeam ? `: ${overtimeTeam.label}` : ""}</h2>
                  <span>
                    {overtimeTeam ? "Horas feitas nesta equipe no período · " : ""}Clique em um nome para ver as horas extras dele dia a dia
                  </span>
                </div>
                {overtimeTeam ? (
                  <button type="button" className="hr-chart-settings-button" onClick={() => setOvertimeTeam(null)}>
                    <X size={15} /> Mostrar todas as equipes
                  </button>
                ) : null}
              </header>
              <EmployeeOvertimeChart
                employees={baseEmployees}
                records={overtimeTeamRecords}
                selectedEmployeeId={overtimeEmployee?.id}
                onSelectEmployee={(id, name) => setOvertimeEmployee((current) => current?.id === id ? null : { id, name })}
              />
            </section>
            {overtimeEmployee ? (() => {
              const dayWindow = dailyOvertimeWindow(startDate, endDate);
              return (
                <section className="hr-chart-panel hr-wide-chart">
                  <header className="hr-chart-header">
                    <div>
                      <h2><ChartColumn size={18} /> Horas extras por dia: {overtimeEmployee.name}</h2>
                      <span>
                        {overtimeTeam ? `Na equipe ${overtimeTeam.label} · ` : ""}{formatDate(dayWindow.start)} até {formatDate(dayWindow.end)}
                        {dayWindow.truncated ? ` · últimos ${DAILY_OVERTIME_MAX_DAYS} dias do período` : ""}
                      </span>
                    </div>
                    <button type="button" className="hr-chart-settings-button" onClick={() => setOvertimeEmployee(null)}>
                      <X size={15} /> Fechar dia a dia
                    </button>
                  </header>
                  <EmployeeDailyOvertimeChart employeeId={overtimeEmployee.id} records={overtimeTeamRecords} startDate={startDate} endDate={endDate} />
                </section>
              );
            })() : null}
            </div>
          </section>
        </>
      ) : null}

      {periodReady && activeView === "absenceTypes" ? (
        <>
          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">1</span>
              <div>
                <h2>Que tipo de ausência mais aconteceu</h2>
                <p className="hr-capitulo__frase">{fraseTipos}</p>
              </div>
            </header>
            <div className="hr-dashboard-grid hr-general-dashboard">
            <p className="hr-aviso-todas-ausencias">
              <Info size={18} aria-hidden="true" />
              <span>
                <strong>Aqui entram todas as ausências do ponto:</strong> falta, atestado, afastamento, férias e folga, em qualquer dia, inclusive sábado, domingo e feriado.
                Por isso falta e atestado podem dar um pouco mais que nos cards da aba Geral, que contam só dias úteis.
              </span>
            </p>
            <section className="hr-chart-panel">
              <header className="hr-chart-header">
                <div>
                  <h2><ChartColumn size={18} /> Distribuição por tipo de ausência</h2>
                  <span>Percentual sobre todas as ausências do período, em qualquer dia</span>
                </div>
              </header>
              <HorizontalBarChart rows={absenceTypePercentRows} formatter={formatPercent} />
            </section>
            <section className="hr-chart-panel">
              <header className="hr-chart-header">
                <div>
                  <h2><ChartPie size={18} /> Total por tipo</h2>
                  <span>Quantidade de ausências por tipo, em qualquer dia</span>
                </div>
              </header>
              <PieSummary rows={absencePieRows} />
            </section>
            </div>
          </section>

          <section className="hr-capitulo">
            <header className="hr-capitulo__topo">
              <span className="hr-capitulo__num">2</span>
              <div>
                <h2>Faltas e atestados por pessoa</h2>
                <p className="hr-capitulo__frase">{fraseTiposPessoas}</p>
              </div>
            </header>
            <div className="hr-dashboard-grid hr-general-dashboard">
            <section className="hr-chart-panel">
              <header className="hr-chart-header">
                <div>
                  <h2><HeartPulse size={18} /> Faltas</h2>
                  <span>Quantas faltas cada pessoa teve no período, em qualquer dia</span>
                </div>
              </header>
              <HorizontalBarChart rows={warningRows} />
            </section>
            <section className="hr-chart-panel">
              <header className="hr-chart-header">
                <div>
                  <h2><HeartPulse size={18} /> Mais de 3 faltas e atestados</h2>
                  <span>Quem somou mais de 3 entre faltas e atestados no período</span>
                </div>
              </header>
              <DualBarChart
                rows={repeatedAbsenceRows}
                primaryLabel={absenceTypeLabels.confirmed}
                secondaryLabel={absenceTypeLabels.certificate}
              />
            </section>
            </div>
          </section>
        </>
      ) : null}

      {periodReady && activeView === "absenceMonitoring" ? (
        <>
        <section className="hr-capitulo">
          <header className="hr-capitulo__topo">
            <span className="hr-capitulo__num">1</span>
            <div>
              <h2>Quem está faltando sem parar</h2>
              <p className="hr-capitulo__frase">{fraseMonitoramento}</p>
            </div>
          </header>
        <div className="hr-dashboard-grid hr-general-dashboard hr-capitulo--largo">
          <section className="hr-chart-panel hr-wide-chart">
            <header className="hr-chart-header">
              <div>
                <h2><Users size={18} /> Funcionários com faltas</h2>
                <span>Monitoramento pelo último ponto salvo da empresa; no absenteísmo, a sequência segue a data final filtrada</span>
              </div>
            </header>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(180px, 1fr))", gap: 12, marginBottom: 16 }}>
              {absenceMonitoringPieRows.map((row) => {
                const filter = row.label.includes("3 a 9") ? "recurrence" : row.label.includes("10 a 29") ? "alert" : "abandonment";
                const isActive = monitoringRiskFilter === filter;
                const tone = filter === "recurrence" ? { border: "#ec6b35", background: "color-mix(in srgb, #fff6f2 var(--tint-keep), var(--surface))", icon: "#ec6b35", text: "color-mix(in srgb, #c65f29 var(--ink-keep), #e5e7eb)" }
                  : filter === "alert" ? { border: "#d59a22", background: "color-mix(in srgb, #fffaf0 var(--tint-keep), var(--surface))", icon: "#d59a22", text: "color-mix(in srgb, #9a6b00 var(--ink-keep), #e5e7eb)" }
                  : { border: "#d94f5c", background: "color-mix(in srgb, #fff3f3 var(--tint-keep), var(--surface))", icon: "#d94f5c", text: "color-mix(in srgb, #b0333a var(--ink-keep), #e5e7eb)" };

                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => setMonitoringRiskFilter((current) => current === filter ? "all" : filter)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      padding: "14px 16px",
                      borderRadius: 12,
                      border: `2px solid ${isActive ? tone.border : "var(--border)"}`,
                      background: isActive ? tone.background : "var(--surface-muted)",
                      color: tone.text,
                      cursor: "pointer",
                      minHeight: 90,
                      boxShadow: isActive ? `0 0 0 1px ${tone.border} inset` : "none",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 24, height: 24, borderRadius: 999, background: "rgba(255,255,255,0.8)", color: tone.icon }}>
                        <AlertTriangle size={14} />
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", lineHeight: 1.2, whiteSpace: "nowrap" }}>
                        Falta: {row.label.replace("Recorrência:", "").replace("Alerta:", "").replace("Abandono:", "")}
                      </span>
                    </div>
                    <strong style={{ fontSize: 34, lineHeight: 1, fontWeight: 800, color: tone.icon }}>{formatInteger(row.value)}</strong>
                  </button>
                );
              })}
            </div>

            <HorizontalBarChart rows={absenceMonitoringChartRows} formatter={(value) => `${formatInteger(value)} dias`} />
          </section>

        </div>
        </section>
        </>
      ) : null}

      {periodReady && activeView === "cids" ? (
        <section className="hr-capitulo">
          <header className="hr-capitulo__topo">
            <span className="hr-capitulo__num">1</span>
            <div>
              <h2>Por que as pessoas pegaram atestado</h2>
              <p className="hr-capitulo__frase">{fraseCids}</p>
            </div>
          </header>
        <section className="hr-chart-panel hr-wide-chart hr-general-dashboard">
          <header className="hr-chart-header">
            <div>
              <h2><Stethoscope size={18} /> CIDs em atestados</h2>
              <span>Clique numa fatia para ver quem pegou atestado com aquele CID</span>
            </div>
          </header>
          <div className="hr-cid-pie-grid">
            <CidPieChart rows={cidPieRows} selectedLabel={selectedCidRow?.label || ""} onSelect={setSelectedCidLabel} />
            <aside className="hr-cid-selection-panel">
              <header>
                <span>CID selecionado</span>
                <strong>{selectedCidRow?.label || "Nenhum CID"}</strong>
                {selectedCidRow ? <small>{selectedCidRow.category} - {formatInteger(selectedCidRow.value)} registro(s)</small> : null}
              </header>

              <div className="hr-cid-employee-list">
                {selectedCidEmployees.map((entry) => (
                  <article key={`${entry.employeeName}-${entry.category}`}>
                    <strong>{entry.employeeName}</strong>
                    <span>{entry.category}</span>
                    <small>{formatInteger(entry.count)} registro(s): {entry.dates.map(formatDate).join(", ")}</small>
                  </article>
                ))}
                {!selectedCidEmployees.length ? <p className="muted">Clique em uma fatia do gráfico para ver os funcionários.</p> : null}
              </div>
            </aside>
          </div>
          {cidRows.length ? (
            <div className="hr-cid-breakdown">
              {cidRows.map((row) => (
                <article className="hr-cid-group" key={row.category}>
                  <header>
                    <strong>{row.category}</strong>
                    <span>{formatInteger(row.count)}</span>
                  </header>
                  <div>
                    {row.cids.slice(0, 8).map((cid) => (
                      <p key={cid.label}>
                        <span>{cid.label}</span>
                        <strong>{formatInteger(cid.count)}</strong>
                      </p>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          ) : null}
        </section>
        </section>
      ) : null}
    </section>
  );
}
