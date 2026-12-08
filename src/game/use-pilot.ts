import { useCallback, useEffect, useState } from "react";
import { blankProgress, type Progress } from "./data";

const STORAGE_KEY = "cyber-survivor:pilot:v1";
const PROFILE_KEY = "cyber-survivor:profile:v1";

type LocalProfile = { name: string; avatar: string };

function readProgress(): Progress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...blankProgress, upgrades: { ...blankProgress.upgrades } };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { ...blankProgress, upgrades: { ...blankProgress.upgrades } };
    const value = parsed as Partial<Progress>;
    return {
      ...blankProgress,
      ...value,
      upgrades: { ...blankProgress.upgrades, ...(value.upgrades ?? {}) },
      history: Array.isArray(value.history) ? value.history.slice(0, 20) : [],
    };
  } catch {
    return { ...blankProgress, upgrades: { ...blankProgress.upgrades } };
  }
}

function readProfile(): LocalProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return { name: "Piloto visitante", avatar: "" };
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const value = parsed as Partial<LocalProfile>;
      return {
        name: typeof value.name === "string" ? value.name : "Piloto visitante",
        avatar: typeof value.avatar === "string" ? value.avatar : "",
      };
    }
  } catch {
    // A damaged profile must never prevent the game from starting.
  }
  return { name: "Piloto visitante", avatar: "" };
}

export function usePilot() {
  const [progress, setProgress] = useState<Progress>({ ...blankProgress, upgrades: { ...blankProgress.upgrades } });
  const [name, setName] = useState("Piloto visitante");
  const [avatar, setAvatar] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setProgress(readProgress());
    const profile = readProfile();
    setName(profile.name);
    setAvatar(profile.avatar);
    setReady(true);
  }, []);

  const persist = useCallback(async (next: Progress) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setProgress(next);
    } catch {
      throw new Error("Não foi possível salvar o progresso neste navegador.");
    }
  }, []);

  const profile = useCallback(async (displayName: string, avatarUrl: string) => {
    const next = { name: displayName, avatar: avatarUrl };
    try {
      window.localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
      setName(displayName);
      setAvatar(avatarUrl);
    } catch {
      throw new Error("Não foi possível salvar o perfil neste navegador.");
    }
  }, []);

  return { userId: "", name, avatar, progress, persist, profile, error: ready ? "" : "" };
}
