import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  getCountFromServer,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type DocumentData,
  type QuerySnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { firestore } from "@/services/firebase";
import type { TimeRecord } from "@/types/domain";

type Subscriber = {
  onChange: (records: TimeRecord[]) => void;
  onError?: (error: unknown) => void;
};

type DayListener = {
  records: TimeRecord[];
  legacyRecords: TimeRecord[];
  loaded: boolean;
  legacyChecked: boolean;
  subscribers: Set<Subscriber>;
  unsubscribe: Unsubscribe | null;
  closeTimer: ReturnType<typeof setTimeout> | null;
  lastAccessedAt: number;
  retryAfter: number;
};

type RangeCacheEntry = { records: TimeRecord[]; loadedAt: number };

const TIME_RECORDS_COLLECTION = "timeRecords";
const EMPLOYEE_POINTS_SUBCOLLECTION = "employeePoints";
const dayListeners = new Map<string, DayListener>();
const rangeCache = new Map<string, RangeCacheEntry>();
const rangeLoadPool = new Map<string, Promise<TimeRecord[]>>();
const duplicateRecordIdsByDate = new Map<string, string[]>();
const legacyRecordIdsByDate = new Map<string, string[]>();
const LISTENER_GRACE_PERIOD_MS = 30_000;
const RANGE_CACHE_TTL_MS = 5 * 60_000;
const MAX_DAY_CACHE_ENTRIES = 10;
const MAX_RANGE_CACHE_ENTRIES = 8;
const MAX_DUPLICATE_DATE_ENTRIES = 30;
const MAX_LEGACY_DATE_ENTRIES = 30;
const ERROR_RETRY_DELAY_MS = 2 * 60_000;
// O formato diario e o padrao. A colecao plana antiga fica disponivel apenas
// quando a migracao precisar ser revalidada explicitamente no ambiente.
const LEGACY_FALLBACK_ENABLED = import.meta.env.VITE_TIME_RECORDS_LEGACY_FALLBACK === "true";

function safeIdPart(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export function timeRecordDocumentId(date: string, employeeId: string) {
  return `time-${safeIdPart(date)}-${safeIdPart(employeeId)}`;
}

function employeePointDocumentId(record: Pick<TimeRecord, "employeeId">) {
  return safeIdPart(record.employeeId);
}

function hasFilledRecordValue(value: unknown) {
  const text = String(value ?? "").trim();
  return Boolean(text && text !== "00:00" && text !== "0" && text !== "0.00" && text !== "[]");
}

function timeRecordContentScore(record: TimeRecord) {
  const customFields = record.customFields || {};
  const filledPunches = [
    record.checkIn,
    record.checkOut,
    customFields.ent2,
    customFields.sai2,
    customFields.ent3,
    customFields.sai3,
  ].filter(hasFilledRecordValue).length;
  const filledMetrics = [
    record.usefulHours,
    record.baseHours,
    record.overtimeHours,
    record.overtimeAmount,
    customFields.normais,
    customFields.faltas,
    customFields.extras,
    customFields.carga,
  ].filter(hasFilledRecordValue).length;
  const filledNotes = [record.cid, record.notes].filter(hasFilledRecordValue).length;
  const statusScore = record.status && record.status !== "absence_pending" ? 2 : 0;
  const sourceScore = record.source === "seculum" ? 2 : 0;
  const metricScore = record.status === "absence_pending" && filledPunches === 0 ? 0 : filledMetrics * 2;
  const otherCustomFields = Object.entries(customFields)
    .filter(([key, value]) => !["ent2", "sai2", "ent3", "sai3", "normais", "faltas", "extras", "carga"].includes(key) && hasFilledRecordValue(value))
    .length;

  return (filledPunches * 8)
    + metricScore
    + (filledNotes * 4)
    + statusScore
    + sourceScore
    + otherCustomFields;
}

export function pickPreferredTimeRecord(current: TimeRecord | undefined, candidate: TimeRecord) {
  if (!current) return candidate;

  const currentScore = timeRecordContentScore(current);
  const candidateScore = timeRecordContentScore(candidate);
  if (candidateScore !== currentScore) return candidateScore > currentScore ? candidate : current;

  return String(candidate.updatedAt || "") >= String(current.updatedAt || "") ? candidate : current;
}

function dayRecordsCollection(date: string) {
  if (!firestore) return null;
  return collection(
    firestore,
    TIME_RECORDS_COLLECTION,
    safeIdPart(date),
    EMPLOYEE_POINTS_SUBCOLLECTION,
  );
}

function normalize(snapshot: QuerySnapshot<DocumentData, DocumentData>) {
  const records = snapshot.docs
    .filter((entry) => entry.id !== "__schema" && entry.data().__systemMeta !== true)
    .map((entry) => {
      const data = entry.data();
      return {
        ...data,
        id: String(data.id || entry.id),
      } as TimeRecord;
    })
    // O documento-pai do dia fica na coleção timeRecords. Somente os documentos
    // da subcoleção employeePoints representam pontos de funcionários.
    .filter((record) => Boolean(record.employeeId && record.date));

  const latestByEmployeeDate = new Map<string, TimeRecord>();
  const duplicateIds = new Map<string, string[]>();
  records.forEach((record) => {
    const key = `${record.employeeId}:${record.date}`;
    const current = latestByEmployeeDate.get(key);
    if (!current) {
      latestByEmployeeDate.set(key, record);
      return;
    }
    const kept = pickPreferredTimeRecord(current, record);
    const discarded = kept === current ? record : current;
    latestByEmployeeDate.set(key, kept);
    const ids = duplicateIds.get(record.date) || [];
    ids.push(discarded.id);
    duplicateIds.set(record.date, ids);
  });
  duplicateIds.forEach((ids, date) => duplicateRecordIdsByDate.set(date, Array.from(new Set(ids))));
  while (duplicateRecordIdsByDate.size > MAX_DUPLICATE_DATE_ENTRIES) {
    const oldestKey = duplicateRecordIdsByDate.keys().next().value as string | undefined;
    if (!oldestKey) break;
    duplicateRecordIdsByDate.delete(oldestKey);
  }
  return Array.from(latestByEmployeeDate.values());
}

function mergeLatestRecords(...groups: TimeRecord[][]) {
  const latest = new Map<string, TimeRecord>();
  groups.flat().forEach((record) => {
    const key = `${record.employeeId}:${record.date}`;
    latest.set(key, pickPreferredTimeRecord(latest.get(key), record));
  });
  return Array.from(latest.values());
}

function rememberLegacyDocumentIds(snapshot: QuerySnapshot<DocumentData, DocumentData>) {
  const idsByDate = new Map<string, string[]>();
  snapshot.docs.forEach((entry) => {
    const data = entry.data();
    const date = String(data.date || "");
    if (!data.employeeId || !date) return;
    const ids = idsByDate.get(date) || [];
    ids.push(entry.id);
    idsByDate.set(date, ids);
  });
  idsByDate.forEach((ids, date) => legacyRecordIdsByDate.set(date, Array.from(new Set(ids))));
  while (legacyRecordIdsByDate.size > MAX_LEGACY_DATE_ENTRIES) {
    const oldestKey = legacyRecordIdsByDate.keys().next().value as string | undefined;
    if (!oldestKey) break;
    legacyRecordIdsByDate.delete(oldestKey);
  }
}

async function loadLegacyDayRecords(date: string) {
  if (!firestore || !LEGACY_FALLBACK_ENABLED) return [] as TimeRecord[];
  const snapshot = await getDocs(query(
    collection(firestore, TIME_RECORDS_COLLECTION),
    where("date", "==", date),
  ));
  rememberLegacyDocumentIds(snapshot);
  return normalize(snapshot);
}

async function loadLegacyRange(startDate: string, endDate: string) {
  if (!firestore || !LEGACY_FALLBACK_ENABLED) return [] as TimeRecord[];
  const snapshot = await getDocs(query(
    collection(firestore, TIME_RECORDS_COLLECTION),
    where("date", ">=", startDate),
    where("date", "<=", endDate),
  ));
  rememberLegacyDocumentIds(snapshot);
  return normalize(snapshot);
}

function isMissingCollectionGroupIndex(error: unknown) {
  const code = String((error as { code?: unknown } | null)?.code || "");
  const message = String((error as { message?: unknown } | null)?.message || error || "");
  return (
    code.includes("failed-precondition")
    || message.includes("COLLECTION_GROUP_ASC")
  ) && /index/i.test(message);
}

async function mapWithConcurrency<T, R>(
  items: T[],
  maxConcurrency: number,
  worker: (item: T) => Promise<R>,
) {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const runners = Array.from(
    { length: Math.max(1, Math.min(maxConcurrency, items.length || 1)) },
    async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await worker(items[index]);
      }
    },
  );
  await Promise.all(runners);
  return results;
}

/**
 * Fallback sem índice de collection group. Primeiro lê somente os documentos-pai
 * dos dias existentes no intervalo e depois suas subcoleções employeePoints.
 * Isso evita que uma configuração de índice ainda não publicada interrompa a
 * exclusão, a exportação ou a sincronização do ponto.
 */
async function loadNestedRangeByDayFolders(startDate: string, endDate: string) {
  if (!firestore) return [] as TimeRecord[];

  const dayFolders = await getDocs(query(
    collection(firestore, TIME_RECORDS_COLLECTION),
    where(documentId(), ">=", safeIdPart(startDate)),
    where(documentId(), "<=", safeIdPart(endDate)),
  ));
  const dates = Array.from(new Set(
    dayFolders.docs
      .map((entry) => String(entry.data().date || entry.id))
      .filter((date) => date >= startDate && date <= endDate),
  )).sort();

  const snapshots = await mapWithConcurrency(dates, 6, async (date) => {
    const recordsCollection = dayRecordsCollection(date);
    if (!recordsCollection) return [] as TimeRecord[];
    return normalize(await getDocs(recordsCollection));
  });
  return snapshots.flat();
}

export function cachedDuplicateTimeRecordIds(date: string) {
  return duplicateRecordIdsByDate.get(date) || [];
}

export function cachedLegacyTimeRecordIds(date: string) {
  return legacyRecordIdsByDate.get(date) || [];
}

function trimCaches() {
  if (dayListeners.size > MAX_DAY_CACHE_ENTRIES) {
    [...dayListeners.entries()]
      .filter(([, entry]) => !entry.subscribers.size && !entry.unsubscribe)
      .sort(([, left], [, right]) => left.lastAccessedAt - right.lastAccessedAt)
      .slice(0, Math.max(0, dayListeners.size - MAX_DAY_CACHE_ENTRIES))
      .forEach(([key]) => dayListeners.delete(key));
  }
  if (rangeCache.size > MAX_RANGE_CACHE_ENTRIES) {
    [...rangeCache.entries()]
      .sort(([, left], [, right]) => left.loadedAt - right.loadedAt)
      .slice(0, rangeCache.size - MAX_RANGE_CACHE_ENTRIES)
      .forEach(([key]) => rangeCache.delete(key));
  }
}

function listenerForDay(date: string): DayListener {
  const existing = dayListeners.get(date);
  if (existing) return existing;

  const created: DayListener = {
    records: [],
    legacyRecords: [],
    loaded: false,
    legacyChecked: false,
    subscribers: new Set(),
    unsubscribe: null,
    closeTimer: null,
    lastAccessedAt: Date.now(),
    retryAfter: 0,
  };
  dayListeners.set(date, created);
  return created;
}

export function cachedDayRecords(date: string) {
  return dayListeners.get(date)?.records || [];
}

/**
 * Estrutura atual no Firestore:
 * timeRecords/{AAAA-MM-DD}/employeePoints/{employeeId}
 *
 * Assim cada dia é um documento próprio e, dentro dele, existe exatamente um
 * ponto por funcionário. O listener acompanha somente o dia aberto.
 */
export function subscribeTimeRecordsForDay(
  date: string,
  onChange: (records: TimeRecord[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  if (!date) {
    onChange([]);
    return () => undefined;
  }

  const entry = listenerForDay(date);
  entry.lastAccessedAt = Date.now();
  trimCaches();
  if (entry.closeTimer) {
    clearTimeout(entry.closeTimer);
    entry.closeTimer = null;
  }

  const subscriber: Subscriber = { onChange, onError };
  entry.subscribers.add(subscriber);
  if (entry.loaded) onChange(entry.records);

  const recordsCollection = dayRecordsCollection(date);
  if (!recordsCollection) {
    entry.loaded = true;
    entry.records = [];
    onChange([]);
  } else if (!entry.unsubscribe && Date.now() >= entry.retryAfter) {
    entry.unsubscribe = onSnapshot(
      recordsCollection,
      (snapshot) => {
        const nestedRecords = normalize(snapshot);
        entry.records = mergeLatestRecords(entry.legacyRecords, nestedRecords);
        entry.loaded = true;
        entry.subscribers.forEach((current) => current.onChange(entry.records));

        // Compatibilidade temporaria: faz somente uma leitura plana por dia
        // quando o fallback legado estiver explicitamente habilitado.
        if (!entry.legacyChecked && LEGACY_FALLBACK_ENABLED) {
          entry.legacyChecked = true;
          void loadLegacyDayRecords(date)
            .then((legacyRecords) => {
              entry.legacyRecords = legacyRecords;
              entry.records = mergeLatestRecords(legacyRecords, entry.records);
              entry.subscribers.forEach((current) => current.onChange(entry.records));
            })
            .catch((error) => {
              console.warn(`Não foi possível consultar o ponto legado de ${date}.`, error);
            });
        }
      },
      (error) => {
        entry.unsubscribe = null;
        entry.retryAfter = Date.now() + ERROR_RETRY_DELAY_MS;
        console.warn(`Não foi possível carregar os registros de ponto de ${date}.`, error);
        entry.subscribers.forEach((current) => current.onError?.(error));
      },
    );
  }

  return () => {
    entry.subscribers.delete(subscriber);
    if (entry.subscribers.size || entry.closeTimer) return;
    entry.closeTimer = setTimeout(() => {
      entry.closeTimer = null;
      if (entry.subscribers.size) return;
      entry.unsubscribe?.();
      entry.unsubscribe = null;
      entry.lastAccessedAt = Date.now();
      trimCaches();
    }, LISTENER_GRACE_PERIOD_MS);
  };
}

export async function loadTimeRecordsRange(startDate: string, endDate: string, options: { forceRefresh?: boolean } = {}) {
  if (!firestore || !startDate || !endDate || startDate > endDate) return [] as TimeRecord[];

  if (!options.forceRefresh && startDate === endDate) {
    const cachedDay = dayListeners.get(startDate);
    if (cachedDay?.loaded) return cachedDay.records;
  }

  const key = `${startDate}:${endDate}`;
  const cached = rangeCache.get(key);
  if (!options.forceRefresh && cached && Date.now() - cached.loadedAt < RANGE_CACHE_TTL_MS) return cached.records;

  const running = rangeLoadPool.get(key);
  if (running) return running;

  const nestedRangeRequest = (options.forceRefresh ? getDocsFromServer : getDocs)(query(
    collectionGroup(firestore, EMPLOYEE_POINTS_SUBCOLLECTION),
    where("date", ">=", startDate),
    where("date", "<=", endDate),
  ))
    .then(normalize)
    .catch(async (error) => {
      if (!isMissingCollectionGroupIndex(error)) throw error;
      console.warn(
        "Índice de employeePoints.date ainda não publicado. Usando leitura por pastas diárias.",
      );
      return loadNestedRangeByDayFolders(startDate, endDate);
    });

  const request = Promise.all([
    nestedRangeRequest,
    // Le o formato plano antigo somente com VITE_TIME_RECORDS_LEGACY_FALLBACK=true.
    loadLegacyRange(startDate, endDate),
  ])
    .then(([nestedRecords, legacyRecords]) => {
      const records = mergeLatestRecords(legacyRecords, nestedRecords);
      rangeCache.set(key, { records, loadedAt: Date.now() });
      trimCaches();
      return records;
    })
    .finally(() => rangeLoadPool.delete(key));

  rangeLoadPool.set(key, request);
  return request;
}

// ---------------------------------------------------------------------------
// 06/11 (custo C4): leitura conferida para relatórios. Antes cada clique em
// Exportar (Excel/PDF) relia o período inteiro do servidor (~13–15 mil leituras
// num mês). Agora confere a versão de cada dia (documento-pai timeRecords/{data}
// .updatedAt, atualizado em toda gravação, + contagem de registros do dia, que
// pega exclusão) e só baixa de novo o dia que mudou. Cobre os mesmos dias da
// leitura por pastas diárias (loadNestedRangeByDayFolders), que é a que roda hoje
// porque o banco não tem índice de collectionGroup employeePoints.date.
const VERIFIED_INDEX_KEY = "macro-dp:verified-day-index:v1";
const verifiedDays = new Map<string, { version: string; records: TimeRecord[] }>();

function readVerifiedIndex(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(VERIFIED_INDEX_KEY) || "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function saveVerifiedIndex(index: Record<string, string>) {
  try {
    const entries = Object.entries(index).sort(([a], [b]) => b.localeCompare(a)).slice(0, 400);
    window.localStorage.setItem(VERIFIED_INDEX_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Índice é só otimização.
  }
}

export async function loadTimeRecordsRangeVerified(startDate: string, endDate: string): Promise<TimeRecord[]> {
  const db = firestore;
  if (!db || !startDate || !endDate || startDate > endDate) return [];
  if (LEGACY_FALLBACK_ENABLED) return loadTimeRecordsRange(startDate, endDate, { forceRefresh: true });

  const folders = await getDocsFromServer(query(
    collection(db, TIME_RECORDS_COLLECTION),
    where(documentId(), ">=", safeIdPart(startDate)),
    where(documentId(), "<=", safeIdPart(endDate)),
  ));
  const days = folders.docs
    .filter((entry) => /^\d{4}-\d{2}-\d{2}$/.test(entry.id) && entry.id >= startDate && entry.id <= endDate)
    .map((entry) => ({ date: entry.id, updatedAt: String(entry.data().updatedAt || "") }));

  const counted = await mapWithConcurrency(days, 8, async (day) => {
    const table = dayRecordsCollection(day.date)!;
    const count = (await getCountFromServer(table)).data().count;
    return { ...day, table, count, version: `${day.updatedAt}|${count}` };
  });
  const index = readVerifiedIndex();
  const groups = await mapWithConcurrency(counted, 6, async (day) => {
    const memory = verifiedDays.get(day.date);
    if (memory?.version === day.version) return memory.records;
    let records: TimeRecord[] | null = null;
    if (index[day.date] === day.version) {
      try {
        const cached = await getDocsFromCache(day.table);
        if (cached.size === day.count) records = normalize(cached);
      } catch {
        records = null;
      }
    }
    if (!records) records = normalize(await getDocsFromServer(day.table));
    verifiedDays.set(day.date, { version: day.version, records });
    index[day.date] = day.version;
    return records;
  });
  saveVerifiedIndex(index);
  return mergeLatestRecords(groups.flat());
}

/**
 * Persiste os registros no formato diário, sem criar documentos extras a cada
 * clique. Cada combinação data + funcionário sempre sobrescreve o mesmo
 * documento da subcoleção employeePoints.
 */
type SaveTimeRecordsTreeOptions = {
  /**
   * Grava o documento-pai leve do dia. No salvamento da tabela completa esse
   * manifesto é persistido por saveTimekeepingDayTable, portanto pode ser
   * desativado para evitar uma escrita duplicada no mesmo clique.
   */
  writeDayManifest?: boolean;
};

export async function saveTimeRecordsTree(
  records: TimeRecord[],
  obsoleteLegacyRecordIds: string[] = [],
  options: SaveTimeRecordsTreeOptions = {},
) {
  const db = firestore;
  if (!db) throw new Error("Firebase/Firestore não configurado.");
  if (!records.length && !obsoleteLegacyRecordIds.length) return;

  type Mutation =
    | { type: "set"; path: ReturnType<typeof doc>; value: Record<string, unknown> }
    | { type: "delete"; path: ReturnType<typeof doc> };

  const mutations: Mutation[] = [];
  const dates = new Map<string, TimeRecord[]>();

  records.forEach((record) => {
    if (!record.date || !record.employeeId) return;
    const date = safeIdPart(record.date);
    const list = dates.get(date) || [];
    list.push(record);
    dates.set(date, list);

    mutations.push({
      type: "set",
      path: doc(
        db,
        TIME_RECORDS_COLLECTION,
        date,
        EMPLOYEE_POINTS_SUBCOLLECTION,
        employeePointDocumentId(record),
      ),
      value: record as unknown as Record<string, unknown>,
    });
  });

  if (options.writeDayManifest !== false) {
    dates.forEach((dateRecords, date) => {
      const latestUpdate = dateRecords.reduce(
        (latest, record) => String(record.updatedAt || "") > latest ? String(record.updatedAt || "") : latest,
        "",
      );
      mutations.push({
        type: "set",
        path: doc(db, TIME_RECORDS_COLLECTION, date),
        value: {
          id: date,
          date,
          documentType: "timekeepingDay",
          updatedAt: latestUpdate || new Date().toISOString(),
        },
      });
    });
  }

  const legacyIdsToDelete = new Set(obsoleteLegacyRecordIds.filter(Boolean));
  records.forEach((record) => {
    const legacyIds = legacyRecordIdsByDate.get(record.date) || [];
    if (legacyIds.includes(record.id)) legacyIdsToDelete.add(record.id);
  });

  Array.from(legacyIdsToDelete).forEach((legacyId) => {
    // IDs legados ficam diretamente na raiz. Nunca remove o documento-pai do dia.
    if (/^\d{4}-\d{2}-\d{2}$/.test(legacyId)) return;
    mutations.push({
      type: "delete",
      path: doc(db, TIME_RECORDS_COLLECTION, legacyId),
    });
  });

  const chunkSize = 450;
  for (let offset = 0; offset < mutations.length; offset += chunkSize) {
    const batch = writeBatch(db);
    mutations.slice(offset, offset + chunkSize).forEach((mutation) => {
      if (mutation.type === "set") batch.set(mutation.path, mutation.value, { merge: true });
      else batch.delete(mutation.path);
    });
    await batch.commit();
  }

  dates.forEach((_, date) => {
    legacyRecordIdsByDate.delete(date);
    const entry = dayListeners.get(date);
    if (entry) entry.legacyRecords = [];
  });
  patchCachedTimeRecords(records);
}

/** Atualiza os caches locais após escrita otimista, sem nova leitura. */
export function patchCachedTimeRecords(records: TimeRecord[]) {
  if (!records.length) return;
  const byDate = new Map<string, TimeRecord[]>();
  records.forEach((record) => {
    const list = byDate.get(record.date) || [];
    list.push(record);
    byDate.set(record.date, list);
  });

  byDate.forEach((changedRecords, date) => {
    const entry = dayListeners.get(date);
    if (!entry) return;
    const next = new Map(entry.records.map((record) => [record.employeeId, record]));
    changedRecords.forEach((record) => next.set(record.employeeId, record));
    entry.records = [...next.values()];
    entry.loaded = true;
    entry.subscribers.forEach((subscriber) => subscriber.onChange(entry.records));
  });

  rangeCache.clear();
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("timekeeping-data-updated", { detail: { dates: [...byDate.keys()] } }));
}

/** Restores the last downloaded points from Firestore's persistent browser cache. */
export async function loadCachedTimeRecordsRange(startDate: string, endDate: string,
  savedDates: string[] = []): Promise<TimeRecord[] | null> {
  if (!firestore) return null;
  let nested: TimeRecord[];
  try {
    const snapshot = await getDocsFromCache(query(
      collectionGroup(firestore, EMPLOYEE_POINTS_SUBCOLLECTION),
      where("date", ">=", startDate), where("date", "<=", endDate),
    ));
    nested = normalize(snapshot);
  } catch {
    if (!savedDates.length) return null;
    try {
      const groups = await mapWithConcurrency(savedDates, 6, async (date) => {
        const table = dayRecordsCollection(date);
        return table ? normalize(await getDocsFromCache(table)) : [];
      });
      nested = groups.flat();
    } catch { return null; }
  }
  if (!LEGACY_FALLBACK_ENABLED) return nested;
  try {
    const snapshot = await getDocsFromCache(query(
      collection(firestore, TIME_RECORDS_COLLECTION),
      where("date", ">=", startDate), where("date", "<=", endDate),
    ));
    return mergeLatestRecords(normalize(snapshot), nested);
  } catch { return null; }
}

/** Fetches just one modified day, bypassing range and day caches. */
export async function loadFreshTimeRecordsForDay(date: string): Promise<TimeRecord[]> {
  if (!firestore) return [];
  const table = dayRecordsCollection(date);
  if (!table) return [];
  const nested = normalize(await getDocsFromServer(table));
  // Legacy fallback is used only when explicitly enabled for a migration.
  const legacy = await loadLegacyDayRecords(date);
  for (const key of rangeCache.keys()) {
    const [start, end] = key.split(":");
    if (start <= date && date <= end) rangeCache.delete(key);
  }
  return mergeLatestRecords(legacy, nested);
}

export function removeCachedTimeRecord(id: string, date?: string) {
  const entries = date ? [[date, dayListeners.get(date)] as const] : [...dayListeners.entries()];
  entries.forEach(([, entry]) => {
    if (!entry) return;
    const next = entry.records.filter((record) => record.id !== id);
    if (next.length === entry.records.length) return;
    entry.records = next;
    entry.subscribers.forEach((subscriber) => subscriber.onChange(entry.records));
  });
  rangeCache.clear();
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("timekeeping-data-updated", { detail: { dates: date ? [date] : [] } }));
}

export async function loadConfirmedAbsencesForEmployee(
  employeeId: string,
  startDate: string,
  endDate: string,
): Promise<TimeRecord[]> {
  if (!firestore || !employeeId || !startDate || !endDate || startDate > endDate) {
    return [];
  }
  try {
    const snapshot = await getDocs(query(
      collectionGroup(firestore, EMPLOYEE_POINTS_SUBCOLLECTION),
      where("employeeId", "==", employeeId),
      where("date", ">=", startDate),
      where("date", "<=", endDate),
    ));
    return normalize(snapshot).filter((record) => record.status === "absence_confirmed");
  } catch (error) {
    if (!isMissingCollectionGroupIndex(error)) throw error;
    console.warn(
      "Índice composto (employeeId + date) ausente para faltas. Usando leitura por intervalo.",
    );
    const records = await loadTimeRecordsRange(startDate, endDate);
    return records.filter(
      (record) => record.employeeId === employeeId && record.status === "absence_confirmed",
    );
  }
}

// Faltas confirmadas e atestados do funcionário no período (Processo de Classificação).
// Lê só o documento dele em cada dia (timeRecords/{dia}/employeePoints/{id}): sem
// índice, a consulta por grupo cairia em carregar o ponto de todo mundo.
export async function loadAbsencesAndCertificatesForEmployee(
  employeeId: string,
  startDate: string,
  endDate: string,
): Promise<TimeRecord[]> {
  if (!firestore || !employeeId || !startDate || !endDate || startDate > endDate) return [];
  const dates: string[] = [];
  for (let day = new Date(`${startDate}T12:00:00Z`); day.toISOString().slice(0, 10) <= endDate; day.setUTCDate(day.getUTCDate() + 1)) {
    dates.push(day.toISOString().slice(0, 10));
  }
  const records: TimeRecord[] = [];
  for (let index = 0; index < dates.length; index += 31) {
    const snapshots = await Promise.all(dates.slice(index, index + 31).map((date) => getDoc(
      doc(firestore!, TIME_RECORDS_COLLECTION, safeIdPart(date), EMPLOYEE_POINTS_SUBCOLLECTION, employeePointDocumentId({ employeeId })),
    )));
    snapshots.forEach((snapshot) => {
      if (!snapshot.exists()) return;
      const record = { ...snapshot.data(), id: String(snapshot.data().id || snapshot.id) } as TimeRecord;
      if (record.status === "absence_confirmed" || record.status === "medical_certificate") records.push(record);
    });
  }
  return records;
}

export async function deleteTimeRecordTree(record: Pick<TimeRecord, "date" | "employeeId">) {
  const db = firestore;
  if (!db || !record.date || !record.employeeId) return;
  await deleteDoc(doc(
    db,
    TIME_RECORDS_COLLECTION,
    safeIdPart(record.date),
    EMPLOYEE_POINTS_SUBCOLLECTION,
    safeIdPart(record.employeeId),
  ));
}

// Ponto do funcionário que está sendo excluído (TI, 2026-12-21): o cadastro duplicado do Mateus foi apagado e o
// ponto dele ficou em timeRecords/{dia}/employeePoints; o Medições leu esse ponto e criou outro colaborador com
// 4 faltas. Lê só o documento dele em cada dia do intervalo (sem índice de collectionGroup) e apaga o que existir.
export async function deleteEmployeeTimeRecords(employeeId: string, startDate: string, endDate: string): Promise<number> {
  const db = firestore;
  if (!db || !employeeId || !startDate || !endDate || startDate > endDate) return 0;
  const dates: string[] = [];
  for (let day = new Date(`${startDate}T12:00:00Z`); day.toISOString().slice(0, 10) <= endDate; day.setUTCDate(day.getUTCDate() + 1)) {
    dates.push(day.toISOString().slice(0, 10));
  }
  const now = new Date().toISOString();
  let removed = 0;
  for (let index = 0; index < dates.length; index += 31) {
    const slice = dates.slice(index, index + 31);
    const snapshots = await Promise.all(slice.map((date) => getDoc(
      doc(db, TIME_RECORDS_COLLECTION, safeIdPart(date), EMPLOYEE_POINTS_SUBCOLLECTION, employeePointDocumentId({ employeeId })),
    )));
    const found = snapshots.map((snapshot, i) => ({ snapshot, date: slice[i] })).filter((item) => item.snapshot.exists());
    if (!found.length) continue;
    const batch = writeBatch(db);
    found.forEach(({ snapshot, date }) => {
      batch.delete(snapshot.ref);
      // o dia muda de versão para as telas abertas recarregarem
      batch.set(doc(db, TIME_RECORDS_COLLECTION, safeIdPart(date)), { updatedAt: now }, { merge: true });
    });
    await batch.commit();
    found.forEach(({ snapshot, date }) => removeCachedTimeRecord(String(snapshot.data()?.id || snapshot.id), date));
    removed += found.length;
  }
  return removed;
}

// 23/12/2026 (pedido da Sofia): ao trocar a equipe real no cadastro, os dias de ponto já salvos
// a partir da data da troca passam para a equipe nova. A equipe do dia só muda onde ela era a
// equipe antiga (ou vazia): quem foi emprestado para outra equipe naquele dia continua como estava.
export async function applyRealTeamChangeFromDate(
  employeeId: string,
  previousTeamId: string,
  nextTeamId: string,
  nextTeamName: string,
  fromDate: string,
): Promise<number> {
  const db = firestore;
  if (!db || !employeeId || !fromDate || previousTeamId === nextTeamId) return 0;
  const tables = await getDocs(query(collection(db, "timekeepingDayTables"), where("date", ">=", fromDate)));
  const dates = [...new Set(tables.docs.map((item) => String(item.data()?.date || "")).filter(Boolean))].sort();
  const now = new Date().toISOString();
  const changed: TimeRecord[] = [];
  for (let index = 0; index < dates.length; index += 31) {
    const slice = dates.slice(index, index + 31);
    const snapshots = await Promise.all(slice.map((date) => getDoc(
      doc(db, TIME_RECORDS_COLLECTION, safeIdPart(date), EMPLOYEE_POINTS_SUBCOLLECTION, employeePointDocumentId({ employeeId })),
    )));
    const batch = writeBatch(db);
    let count = 0;
    snapshots.forEach((snapshot, i) => {
      if (!snapshot.exists()) return;
      const current = snapshot.data() as TimeRecord;
      const dayTeamId = String(current.dayTeamId || "");
      const followsRealTeam = !dayTeamId || dayTeamId === previousTeamId;
      const patch: Partial<TimeRecord> = { realTeamId: nextTeamId, realTeamName: nextTeamName, updatedAt: now };
      if (followsRealTeam) Object.assign(patch, { dayTeamId: nextTeamId, dayTeamName: nextTeamName });
      batch.set(snapshot.ref, patch, { merge: true });
      batch.set(doc(db, TIME_RECORDS_COLLECTION, safeIdPart(slice[i])), { updatedAt: now }, { merge: true });
      changed.push({ ...current, ...patch } as TimeRecord);
      count += 1;
    });
    if (count) await batch.commit();
  }
  patchCachedTimeRecords(changed);
  return changed.length;
}

export async function saveTimeRecordDayManifest(date: string, manifest: Record<string, unknown>) {
  const db = firestore;
  if (!db || !date) return;
  await setDoc(
    doc(db, TIME_RECORDS_COLLECTION, safeIdPart(date)),
    {
      id: date,
      date,
      documentType: "timekeepingDay",
      ...manifest,
    },
    { merge: true },
  );
}
