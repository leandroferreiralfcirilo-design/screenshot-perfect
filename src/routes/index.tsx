import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Rocket,
  Crosshair,
  Wrench,
  ShoppingBag,
  Coins,
  User,
  Volume2,
  VolumeX,
  Download,
  ArrowUpRight,
  Trophy,
  Timer,
  Layers,
  Heart,
  Zap,
  Gauge,
  ChevronRight,
  Shield,
  X,
  LogOut,
  Orbit,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import hangar from "@/assets/cyber-hangar.asset.json";
import { usePilot } from "@/game/use-pilot";
import { AuthDialog } from "@/game/AuthDialog";
import { Battle } from "@/game/Battle";
import { getProducts, safeHttps, type Product } from "@/game/data";
import { formatTime, maxHealth, upgradeCost, type Upgrades, type RunStats } from "@/game/rules";
import { supabase } from "@/integrations/supabase/client";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Cyber Survivor — Arena espacial neon" },
      {
        name: "description",
        content: "Sobreviva ao vazio, evolua sua nave e conquiste a arena cyberpunk espacial.",
      },
      { property: "og:title", content: "Cyber Survivor — Arena espacial neon" },
      {
        property: "og:description",
        content: "Entre na arena. Sobreviva às ondas. Evolua seu arsenal.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: hangar.url },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: hangar.url },
    ],
  }),
  component: Index,
});
const upgradesList: {
  key: keyof Upgrades;
  name: string;
  detail: string;
  Icon: typeof Heart;
  tone: string;
}[] = [
  {
    key: "health",
    name: "Blindagem reforçada",
    detail: "+20 de vida máxima",
    Icon: Heart,
    tone: "",
  },
  {
    key: "fire",
    name: "Cadência de disparo",
    detail: "+12% de velocidade de disparo",
    Icon: Zap,
    tone: "violet",
  },
  {
    key: "speed",
    name: "Propulsores iônicos",
    detail: "+15 de velocidade",
    Icon: Gauge,
    tone: "mint",
  },
  {
    key: "coins",
    name: "Coletor de créditos",
    detail: "+10% de moedas por coleta",
    Icon: Coins,
    tone: "gold",
  },
];
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
function isInstallEvent(e: Event): e is InstallEvent {
  return "prompt" in e && "userChoice" in e;
}
function Index() {
  const pilot = usePilot();
  const [tab, setTab] = useState("arena"),
    [auth, setAuth] = useState(false),
    [modal, setModal] = useState(""),
    [playing, setPlaying] = useState(false),
    [muted, setMuted] = useState(false),
    [products, setProducts] = useState<Product[]>([]),
    [message, setMessage] = useState(""),
    [displayName, setDisplayName] = useState(""),
    [avatarUrl, setAvatarUrl] = useState(""),
    [install, setInstall] = useState<InstallEvent | undefined>(undefined);
  useEffect(() => {
    getProducts()
      .then(setProducts)
      .catch(() => setMessage("Não foi possível carregar os achados."));
    const listener = (e: Event) => {
      if (isInstallEvent(e)) {
        e.preventDefault();
        setInstall(e);
      }
    };
    window.addEventListener("beforeinstallprompt", listener);
    return () => window.removeEventListener("beforeinstallprompt", listener);
  }, []);
  async function buy(key: keyof Upgrades) {
    if (!pilot.userId) {
      setAuth(true);
      return;
    }
    const level = pilot.progress.upgrades[key],
      cost = upgradeCost(level);
    if (pilot.progress.coins < cost) {
      setMessage("Créditos insuficientes. Conquiste mais moedas na arena.");
      return;
    }
    try {
      await pilot.persist({
        ...pilot.progress,
        coins: pilot.progress.coins - cost,
        upgrades: { ...pilot.progress.upgrades, [key]: level + 1 },
      });
      setMessage("Melhoria instalada. Sua nave está mais forte.");
    } catch {
      setMessage("Não foi possível guardar a melhoria.");
    }
  }
  async function finish(s: RunStats) {
    await pilot.persist({
      ...pilot.progress,
      coins: pilot.progress.coins + s.coins,
      best_time: Math.max(pilot.progress.best_time, Math.floor(s.seconds)),
      best_wave: Math.max(pilot.progress.best_wave, s.wave),
      runs: pilot.progress.runs + 1,
      history: [
        { seconds: Math.floor(s.seconds), wave: s.wave, coins: s.coins },
        ...pilot.progress.history,
      ].slice(0, 20),
    });
    setPlaying(false);
  }
  async function installGame() {
    if (install) {
      await install.prompt();
      await install.userChoice;
    } else setModal("install");
  }
  const product = products.length ? products[pilot.progress.runs % products.length] : undefined;
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <Rocket className="brand-symbol" />
          <div>
            <div className="brand-name">
              CYBER <span className="text-primary">SURVIVOR</span>
            </div>
            <div className="brand-sub">SPACE ROGUELITE</div>
          </div>
        </div>
        <nav className="topnav" aria-label="Menu principal">
          {[
            { id: "arena", label: "Arena", Icon: Crosshair },
            { id: "hangar", label: "Hangar", Icon: Wrench },
            { id: "shop", label: "Loja secreta", Icon: ShoppingBag },
          ].map((n) => (
            <Button
              key={n.id}
              variant="ghost"
              className={`nav-tab ${tab === n.id ? "active" : ""}`}
              onClick={() => setTab(n.id)}
              aria-label={n.label}
            >
              <n.Icon />
              <span className="nav-label">{n.label}</span>
            </Button>
          ))}
        </nav>
        <div className="flex items-center gap-4">
          <span className="wallet">
            <Coins size={17} />
            {pilot.progress.coins.toLocaleString("pt-BR")}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="profile-button"
            aria-label="Perfil do piloto"
            onClick={() => {
              if (!pilot.userId) setAuth(true);
              else {
                setDisplayName(pilot.name);
                setAvatarUrl(pilot.avatar);
                setModal("profile");
              }
            }}
          >
            {pilot.avatar ? <img src={pilot.avatar} alt="" /> : <User />}
          </Button>
        </div>
      </header>
      <main className="content">
        <div className="statusline">
          <span className="online">SISTEMAS ONLINE</span>
          <span>SETOR 07 / ÓRBITA EXTERIOR</span>
        </div>
        {tab === "shop" ? (
          <>
            <div className="section-head">
              <h2>
                <ShoppingBag className="text-primary" />
                LOJA SECRETA
              </h2>
              <p>Achados de outra galáxia</p>
            </div>
            {products.length ? (
              <div className="products">
                {products.map((p) => (
                  <article className="product" key={p.id}>
                    <img src={p.image_url} alt={p.name} />
                    <p className="store">{p.store}</p>
                    <h3>{p.name}</h3>
                    <Button variant="neon" asChild>
                      <a href={p.affiliate_url} target="_blank" rel="noopener noreferrer">
                        Conferir na loja
                        <ArrowUpRight />
                      </a>
                    </Button>
                    <p className="profile-note">Link de afiliado · Compra opcional</p>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-shop">
                <ShoppingBag className="size-10 text-primary" />
                <h2>Novas transmissões em breve</h2>
                <p>O primeiro carregamento de achados está a caminho.</p>
              </div>
            )}
          </>
        ) : (
          <>
            <section className="hangar-hero">
              <img
                className="hangar-art"
                src={hangar.url}
                alt="Nave Viper com propulsores de energia ciano no espaço"
              />
              <div className="hero-copy">
                <div className="eyebrow">
                  <span className="h-px w-6 bg-primary" />O VAZIO ESTÁ CHAMANDO
                </div>
                <h1 className="hero-title">
                  CYBER<span>SURVIVOR</span>
                </h1>
                <p className="hero-desc">
                  Uma nave. Infinitas ameaças.
                  <br />
                  Sobreviva ao caos. Torne-se a lenda.
                </p>
                <div className="launch-row">
                  <Button variant="launch" onClick={() => setPlaying(true)}>
                    <Crosshair />
                    INICIAR MISSÃO
                    <ChevronRight />
                  </Button>
                  <Button
                    variant="panel"
                    size="icon"
                    className="h-auto w-14"
                    onClick={() => setMuted(!muted)}
                    aria-label={muted ? "Ativar som" : "Desativar som"}
                    title={muted ? "Ativar som" : "Desativar som"}
                  >
                    {muted ? <VolumeX /> : <Volume2 />}
                  </Button>
                </div>
                <div className="launch-meta">
                  <span className="flex items-center gap-1">
                    <Shield size={11} /> DISPARO AUTOMÁTICO
                  </span>
                  <span className="flex items-center gap-1">
                    <Orbit size={11} /> SOBREVIVÊNCIA SEM LIMITES
                  </span>
                </div>
              </div>
              <div className="ship-caption">
                <div className="display">VIPER // MK.01</div>
                <p>CLASSE INTERCEPTOR</p>
              </div>
            </section>
            <section className="summary-grid" aria-label="Recordes do piloto">
              {[
                {
                  Icon: Timer,
                  label: "MELHOR TEMPO",
                  value: formatTime(pilot.progress.best_time),
                  small: "sobrevivência",
                },
                {
                  Icon: Layers,
                  label: "MAIOR ONDA",
                  value: String(pilot.progress.best_wave).padStart(2, "0"),
                  small: "alcançada",
                },
                {
                  Icon: Trophy,
                  label: "MISSÕES JOGADAS",
                  value: String(pilot.progress.runs).padStart(2, "0"),
                  small: "expedições",
                },
              ].map((s) => (
                <div className="summary-item" key={s.label}>
                  <div className="summary-icon">
                    <s.Icon size={21} />
                  </div>
                  <div>
                    <div className="summary-label">{s.label}</div>
                    <div className="summary-value">
                      {s.value}
                      <small>{s.small}</small>
                    </div>
                  </div>
                </div>
              ))}
            </section>
            <section>
              <div className="section-head">
                <h2>
                  <Wrench size={17} className="text-primary" />
                  MELHORIAS PERMANENTES
                </h2>
                <Button
                  variant="ghost"
                  className="text-muted-foreground text-xs"
                  onClick={() => setModal("records")}
                >
                  Histórico de missões
                  <ArrowUpRight />
                </Button>
              </div>
              <div className="upgrade-grid">
                {upgradesList.map((u) => (
                  <article className={`upgrade-card ${u.tone}`} key={u.key}>
                    <div className="upgrade-top">
                      <u.Icon size={23} />
                      <span>NÍVEL {pilot.progress.upgrades[u.key]}</span>
                    </div>
                    <h3>{u.name}</h3>
                    <p>{u.detail}</p>
                    <div className="segments">
                      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                        <i key={i} className={i < pilot.progress.upgrades[u.key] ? "filled" : ""} />
                      ))}
                    </div>
                    <Button variant="panel" className="upgrade-buy" onClick={() => buy(u.key)}>
                      <span className="flex items-center gap-1 text-gold">
                        <Coins size={13} />
                        {upgradeCost(pilot.progress.upgrades[u.key])}
                      </span>
                      <span>
                        MELHORAR <span className="text-primary">+</span>
                      </span>
                    </Button>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
        {(message || pilot.error) && (
          <div
            className="flex items-center justify-between mt-4 border border-border p-3 text-sm"
            role="status"
          >
            <span>{message || pilot.error}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Dispensar aviso"
              onClick={() => setMessage("")}
            >
              <X />
            </Button>
          </div>
        )}
        <footer className="footer">
          <span>© CYBER SURVIVOR · {pilot.userId ? pilot.name : "PILOTO VISITANTE"}</span>
          <div className="flex gap-4">
            <Link to="/admin">Administração</Link>
            <Button variant="ghost" className="h-auto p-0 text-xs" onClick={installGame}>
              <Download size={12} />
              Instalar jogo
            </Button>
          </div>
        </footer>
      </main>
      {playing && (
        <Battle
          upgrades={pilot.progress.upgrades}
          muted={muted}
          {...(product ? { product } : {})}
          finish={finish}
        />
      )}{" "}
      {auth && <AuthDialog close={() => setAuth(false)} />}{" "}
      {modal && (
        <div className="modal-shade">
          <section
            className="game-modal"
            role="dialog"
            aria-modal="true"
            aria-label={modal === "profile" ? "Editar perfil" : "Informações"}
          >
            <Button
              variant="ghost"
              size="icon"
              className="modal-close"
              aria-label="Fechar"
              onClick={() => setModal("")}
            >
              <X />
            </Button>
            {modal === "install" ? (
              <>
                <Download className="text-primary mb-4" />
                <h2>Leve a arena com você</h2>
                <p>
                  No Android, abra o menu do navegador e escolha “Instalar aplicativo”. No iPhone,
                  toque em Compartilhar e “Adicionar à Tela de Início”.
                </p>
              </>
            ) : modal === "records" ? (
              <>
                <h2>Histórico de missões</h2>
                {pilot.progress.history.length ? (
                  pilot.progress.history.map((r, i) => (
                    <div className="record-row" key={i}>
                      <span>Missão {pilot.progress.runs - i}</span>
                      <span>
                        {formatTime(r.seconds)} · Onda {r.wave}
                      </span>
                      <span className="text-gold">+{r.coins}</span>
                    </div>
                  ))
                ) : (
                  <p>Sua primeira missão ainda está por vir.</p>
                )}
              </>
            ) : (
              <>
                <h2>Perfil do piloto</h2>
                <label className="form-field">
                  Nome do piloto
                  <input
                    value={displayName}
                    maxLength={40}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </label>
                <label className="form-field">
                  URL da foto do avatar
                  <input
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    type="url"
                  />
                </label>
                <Button
                  variant="neon"
                  className="w-full"
                  onClick={async () => {
                    if (!displayName.trim() || (avatarUrl && !safeHttps(avatarUrl))) {
                      setMessage("Use um nome e uma foto com endereço HTTPS.");
                      return;
                    }
                    try {
                      await pilot.profile(displayName.trim(), avatarUrl);
                      setModal("");
                    } catch {
                      setMessage("Não foi possível salvar o perfil.");
                    }
                  }}
                >
                  Salvar perfil
                </Button>
                <p className="profile-note">
                  Vida máxima: {maxHealth(pilot.progress.upgrades.health)}
                </p>
                <Button
                  variant="ghost"
                  onClick={async () => {
                    await supabase.auth.signOut();
                    setModal("");
                  }}
                >
                  <LogOut />
                  Sair da conta
                </Button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
