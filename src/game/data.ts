import { supabase } from "@/integrations/supabase/client";
import { initialUpgrades, type Upgrades } from "./rules";
export type Product = {
  id: string;
  name: string;
  image_url: string;
  affiliate_url: string;
  store: string;
};
export type Progress = {
  coins: number;
  best_time: number;
  best_wave: number;
  runs: number;
  upgrades: Upgrades;
  history: { seconds: number; wave: number; coins: number }[];
};
export const blankProgress: Progress = {
  coins: 0,
  best_time: 0,
  best_wave: 0,
  runs: 0,
  upgrades: initialUpgrades,
  history: [],
};
export async function loadProgress(userId: string): Promise<Progress> {
  const { data, error } = await supabase
    .from("pilot_progress")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return { ...blankProgress, upgrades: { ...initialUpgrades } };
  const u = data.upgrades;
  const upgrades = { ...initialUpgrades };
  if (u && typeof u === "object" && !Array.isArray(u)) {
    for (const key of ["health", "fire", "speed", "coins"] as const) {
      const v = u[key];
      if (typeof v === "number") upgrades[key] = v;
    }
  }
  const history: Progress["history"] = [];
  if (Array.isArray(data.history))
    for (const h of data.history) {
      if (
        h &&
        typeof h === "object" &&
        !Array.isArray(h) &&
        typeof h["seconds"] === "number" &&
        typeof h["wave"] === "number" &&
        typeof h["coins"] === "number"
      )
        history.push({ seconds: h["seconds"], wave: h["wave"], coins: h["coins"] });
    }
  return {
    coins: data.coins,
    best_time: data.best_time,
    best_wave: data.best_wave,
    runs: data.runs,
    upgrades,
    history,
  };
}
export async function saveProgress(userId: string, p: Progress) {
  const { error } = await supabase.from("pilot_progress").upsert({ user_id: userId, ...p });
  if (error) throw error;
}
export async function getProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from("products")
    .select("id,name,image_url,affiliate_url,store")
    .order("created_at");
  if (error) throw error;
  return data;
}
export function safeHttps(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}
