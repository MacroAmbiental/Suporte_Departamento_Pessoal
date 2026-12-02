// Acompanhamento do afastado (02/12/2026, pedido do DP): conversas e ligações
// com o funcionário afastado e documentos dele (laudo, perícia, comunicado do
// INSS...), num histórico igual ao do Processo de abandono: SÓ INCLUSÃO — a
// tela não edita nem apaga; um erro vira um novo registro de correção.
//
// leaveFollowups/{employeeId}            → resumo (contagens, último contato) para o card
// leaveFollowups/{employeeId}/events/{…} → cada registro
import { collection, doc, increment, onSnapshot, orderBy, query, writeBatch } from "firebase/firestore";
import { useEffect, useState } from "react";
import { firestore } from "@/services/firebase";
import { uploadEmployeeDocumentFile } from "@/services/documentStorage";
import type { Employee } from "@/types/domain";

export const FOLLOWUPS_COLLECTION = "leaveFollowups";
export const FOLLOWUP_EVENTS_SUBCOLLECTION = "events";
export const FOLLOWUP_MAX_FILE_BYTES = 10 * 1024 * 1024;
// O mesmo que o Storage do DP aceita (storage.rules).
export const FOLLOWUP_FILE_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.heic,.heif,.bmp,.tif,.tiff,.doc,.docx,.xls,.xlsx";

export type FollowupChannel = "call" | "whatsapp" | "email" | "visit" | "in_person" | "family" | "other";

export const followupChannelLabels: Record<FollowupChannel, string> = {
  call: "Ligação",
  whatsapp: "WhatsApp",
  email: "E-mail",
  visit: "Visita",
  in_person: "Conversa presencial",
  family: "Contato com família",
  other: "Outro",
};

export const followupResultOptions = [
  "Conversamos",
  "Não atendeu",
  "Caixa postal / recado deixado",
  "Número inexistente / errado",
  "Mensagem enviada",
  "Mensagem respondida",
  "Outro",
];

export const followupDocumentTypes = [
  "Atestado / laudo médico",
  "Perícia / comunicado do INSS",
  "Requerimento ao INSS",
  "Exame",
  "Documento pessoal",
  "Outro",
];

export type FollowupPerson = { id: string; name: string };

export type FollowupEventKind = "contact" | "document" | "note" | "correction";

export const followupKindLabels: Record<FollowupEventKind, string> = {
  contact: "Contato",
  document: "Documento",
  note: "Anotação",
  correction: "Correção",
};

export type FollowupEvent = {
  id: string;
  kind: FollowupEventKind;
  createdAt: string;
  createdBy: FollowupPerson;
  /** dia em que a conversa/ligação aconteceu (pode ser antes do registro) */
  contactDate?: string;
  /** hora da conversa (opcional) */
  contactTime?: string;
  channel?: FollowupChannel;
  result?: string;
  documentType?: string;
  fileUrl?: string;
  fileName?: string;
  notes?: string;
  correctsEventId?: string;
};

export type FollowupSummary = {
  id: string;
  employeeId: string;
  employeeName: string;
  contacts?: number;
  documents?: number;
  lastContactDate?: string;
  updatedAt: string;
};

type NewEvent = Omit<FollowupEvent, "id" | "createdAt" | "createdBy">;

// Firestore não aceita undefined: só grava os campos preenchidos.
function clean<T extends object>(value: T) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== ""));
}

export async function addFollowupEvent(employee: Employee, person: FollowupPerson, event: NewEvent, lastContactDate?: string) {
  if (!firestore) throw new Error("Banco de dados não configurado.");
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  batch.set(doc(collection(firestore, FOLLOWUPS_COLLECTION, employee.id, FOLLOWUP_EVENTS_SUBCOLLECTION)), {
    ...clean(event), createdAt: now, createdBy: person,
  });
  batch.set(doc(firestore, FOLLOWUPS_COLLECTION, employee.id), {
    employeeId: employee.id,
    employeeName: employee.name,
    updatedAt: now,
    ...(event.kind === "contact" ? { contacts: increment(1) } : {}),
    ...(event.kind === "document" ? { documents: increment(1) } : {}),
    ...(lastContactDate ? { lastContactDate } : {}),
  }, { merge: true });
  await batch.commit();
}

export async function addFollowupDocument(employee: Employee, person: FollowupPerson, file: File, documentType: string, notes: string) {
  if (file.size > FOLLOWUP_MAX_FILE_BYTES) throw new Error("O arquivo passa de 10 MB. Envie um arquivo menor.");
  const fileUrl = await uploadEmployeeDocumentFile(employee.id, file);
  await addFollowupEvent(employee, person, { kind: "document", documentType, fileUrl, fileName: file.name, notes: notes.trim() });
}

/** Resumo de todos os afastados com acompanhamento (para o card). */
export function useFollowupSummaries() {
  const [byEmployee, setByEmployee] = useState<Map<string, FollowupSummary>>(new Map());
  useEffect(() => {
    if (!firestore) return undefined;
    return onSnapshot(
      collection(firestore, FOLLOWUPS_COLLECTION),
      (snapshot) => setByEmployee(new Map(snapshot.docs.map((entry) => [entry.id, { id: entry.id, ...entry.data() } as FollowupSummary]))),
      (error) => console.warn("Não foi possível carregar o acompanhamento dos afastados.", error),
    );
  }, []);
  return byEmployee;
}

export function useFollowupEvents(employeeId: string | null) {
  const [events, setEvents] = useState<FollowupEvent[] | null>(null);
  useEffect(() => {
    setEvents(null);
    if (!firestore || !employeeId) return undefined;
    return onSnapshot(
      query(collection(firestore, FOLLOWUPS_COLLECTION, employeeId, FOLLOWUP_EVENTS_SUBCOLLECTION), orderBy("createdAt", "desc")),
      (snapshot) => setEvents(snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }) as FollowupEvent)),
      (error) => {
        console.warn("Não foi possível carregar o histórico do afastado.", error);
        setEvents([]);
      },
    );
  }, [employeeId]);
  return events;
}
