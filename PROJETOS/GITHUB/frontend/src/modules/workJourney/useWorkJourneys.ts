import { useCallback, useEffect, useState } from "react";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { firestore } from "@/services/firebase";
import { WORK_JOURNEYS_COLLECTION, type WorkJourney } from "./workJourneyModel";

export function useWorkJourneys(userName: string) {
  const [journeys, setJourneys] = useState<WorkJourney[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!firestore) return undefined;
    return onSnapshot(
      collection(firestore, WORK_JOURNEYS_COLLECTION),
      (snapshot) => {
        setJourneys(snapshot.docs
          .map((entry) => ({ ...entry.data(), id: entry.id }) as WorkJourney)
          .sort((a, b) => a.name.localeCompare(b.name)));
        setReady(true);
        setLoadError(false);
      },
      (error) => {
        console.warn("Não foi possível carregar as jornadas.", error);
        setLoadError(true);
      },
    );
  }, []);

  const saveJourney = useCallback(async (draft: Pick<WorkJourney, "name" | "days" | "secullumNumber" | "active">, existing?: WorkJourney) => {
    if (!firestore) throw new Error("Banco de dados não configurado.");
    const now = new Date().toISOString();
    const id = existing?.id || `journey-${Date.now().toString(36)}`;
    await setDoc(doc(firestore, WORK_JOURNEYS_COLLECTION, id), {
      ...draft, name: draft.name.trim(), id, createdAt: existing?.createdAt || now, updatedAt: now, updatedBy: userName,
    });
  }, [userName]);

  return { journeys, ready, loadError, saveJourney };
}
