import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { blankProgress, loadProgress, saveProgress, type Progress } from "./data";
export function usePilot() {
  const [userId, setUserId] = useState(""),
    [name, setName] = useState("Piloto visitante"),
    [avatar, setAvatar] = useState(""),
    [progress, setProgress] = useState<Progress>({ ...blankProgress }),
    [error, setError] = useState("");
  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) {
      setUserId("");
      setName("Piloto visitante");
      setAvatar("");
      setProgress({ ...blankProgress, upgrades: { ...blankProgress.upgrades } });
      return;
    }
    setUserId(user.id);
    try {
      setProgress(await loadProgress(user.id));
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name,avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      setName(profile?.display_name ?? "Piloto");
      setAvatar(profile?.avatar_url ?? "");
    } catch {
      setError("Não foi possível carregar seu progresso.");
    }
  }, []);
  useEffect(() => {
    refresh().catch(() => setError("Não foi possível conectar."));
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED")
        refresh().catch(() => setError("Não foi possível conectar."));
    });
    return () => data.subscription.unsubscribe();
  }, [refresh]);
  const persist = async (next: Progress) => {
    if (userId) await saveProgress(userId, next);
    setProgress(next);
  };
  const profile = async (displayName: string, avatarUrl: string) => {
    if (!userId) return;
    const { error: e } = await supabase
      .from("profiles")
      .upsert({ id: userId, display_name: displayName, avatar_url: avatarUrl });
    if (e) throw e;
    setName(displayName);
    setAvatar(avatarUrl);
  };
  return { userId, name, avatar, progress, persist, profile, error };
}
