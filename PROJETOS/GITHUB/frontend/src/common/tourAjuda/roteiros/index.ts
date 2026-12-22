import type { PassoTour, TelaTour } from "./tipos";
import { roteiroFerias } from "./ferias";
import { roteiroFuncionarios } from "./funcionarios";
import { roteiroNotificacoes } from "./notificacoes";
import { roteiroPainel } from "./painel";
import { roteiroPonto } from "./ponto";
import { roteiroAbandono } from "./abandono";
import { roteiroAfastados } from "./afastados";
import { roteiroAso } from "./aso";
import { roteiroBeneficios } from "./beneficios";
import { roteiroClassificacao } from "./classificacao";
import { roteiroControleRh } from "./controleRh";
import { roteiroDemitidos } from "./demitidos";
import { roteiroDocumentos } from "./documentos";
import { roteiroEmpresas } from "./empresas";
import { roteiroFerramentas } from "./ferramentas";
import { roteiroJornada } from "./jornada";
import { roteiroMonitoramento } from "./monitoramento";
import { roteiroPermissoes } from "./permissoes";
import { roteiroProcessos } from "./processos";
import { roteiroTabelaSalarial } from "./tabelaSalarial";

export { NOME_MASCOTE, type PassoTour, type TelaTour } from "./tipos";
export { PASSOS_GERAIS } from "./gerais";

// Roteiro por tela, com uma variante por "sub-tela"; vale a 1ª variante que
// tem elemento visível. Tela sem roteiro cai no passo genérico (ver
// TourAjuda.tsx). Os textos falam com quem usa o sistema, não com dev.
export const ROTEIROS: Partial<Record<TelaTour, PassoTour[][]>> = {
  dashboard: roteiroPainel,
  employees: roteiroFuncionarios,
  timekeeping: roteiroPonto,
  vacation: roteiroFerias,
  notifications: roteiroNotificacoes,
  abandonment: roteiroAbandono,
  afastados: roteiroAfastados,
  aso: roteiroAso,
  benefits: roteiroBeneficios,
  classification: roteiroClassificacao,
  hrControl: roteiroControleRh,
  dismissed: roteiroDemitidos,
  records: roteiroDocumentos,
  companies: roteiroEmpresas,
  toolbox: roteiroFerramentas,
  workJourney: roteiroJornada,
  monitoring: roteiroMonitoramento,
  permissions: roteiroPermissoes,
  employeeProcesses: roteiroProcessos,
  salaryTable: roteiroTabelaSalarial,
};
