import { useCallback, useEffect, useState } from "react";
import { blankProgress, type Progress } from "./data";

const STORAGE_KEY = "cyber-survivor:pilot:v1";
const PROFILE_KEY = "cyber-survivor:profile:v1";

type LocalProfile = { name: string; avatar: string };
type JsonRecord = Record<string, unknown>;
const upgradeKeys: (keyof Progress["upgrades"])[] = ["health", "fire", "speed", "coins"];

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readProgress(): Progress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...blankProgress, upgrades: { ...blankProgress.upgrades } };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { ...blankProgress, upgrades: { ...blankProgress.upgrades } };
    const storedUpgrades = isRecord(parsed.upgrades) ? parsed.upgrades : {};
    const upgrades = { ...blankProgress.upgrades };
    for (const key of upgradeKeys) {
      const value = storedUpgrades[key];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) upgrades[key] = value;
    }
    const history = Array.isArray(parsed.history)
      ? parsed.history.filter((entry): entry is Progress["history"][number] => {
          if (!isRecord(entry)) return false;
          return typeof entry.seconds === "number" && typeof entry.wave === "number" && typeof entry.coins === "number";
        }).slice(0, 20)
      : [];
    return {
      coins: typeof parsed.coins === "number" && Number.isFinite(parsed.coins) ? Math.max(0, parsed.coins) : 0,
      best_time: typeof parsed.best_time === "number" ? Math.max(0, parsed.best_time) : 0,
      best_wave: typeof parsed.best_wave === "number" ? Math.max(0, parsed.best_wave) : 0,
      runs: typeof parsed.runs === "number" ? Math.max(0, parsed.runs) : 0,
      upgrades,
      history,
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
    if (isRecord(parsed)) {
      return {
        name: typeof parsed.name === "string" ? parsed.name : "Piloto visitante",
        avatar: typeof parsed.avatar === "string" ? parsed.avatar : "",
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

  useEffect(() => {
    setProgress(readProgress());
    const profile = readProfile();
    setName(profile.name);
    setAvatar(profile.avatar);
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
    try {
      window.localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: displayName, avatar: avatarUrl }));
      setName(displayName);
      setAvatar(avatarUrl);
    } catch {
      throw new Error("Não foi possível salvar o perfil neste navegador.");
    }
  }, []);

  return { name, avatar, progress, persist, profile, error: "" };
}
