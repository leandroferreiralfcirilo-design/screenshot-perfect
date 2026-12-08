import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Pause, Play, Zap, Coins, X, Gift, Gauge, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Arena } from "./engine";
import {
  emptyStats,
  enhancements,
  formatTime,
  maxHealth,
  type Upgrades,
  type RunStats,
} from "./rules";
import type { Product } from "./data";
export function Battle({
  upgrades,
  muted,
  product,
  finish,
}: {
  upgrades: Upgrades;
  muted: boolean;
  product?: Product;
  finish: (s: RunStats) => Promise<void>;
}) {
  const container = useRef<HTMLDivElement>(null),
    scene = useRef<Arena | undefined>(undefined);
  const [stats, setStats] = useState({ ...emptyStats }),
    [modal, setModal] = useState(""),
    [choices, setChoices] = useState(enhancements.slice(0, 3)),
    [revived, setRevived] = useState(false),
    [error, setError] = useState("");
  const pending = useRef(false);
  useEffect(() => {
    let disposed = false;
    let destroy: (() => void) | undefined;
    import("./engine")
      .then(({ startArena }) => {
        if (disposed || !container.current) return;
        const result = startArena(
          container.current,
          {
            stats: setStats,
            level: () => {
              setChoices(enhancements.toSorted(() => Math.random() - 0.5).slice(0, 3));
              setModal("level");
            },
            death: () => setModal("death"),
            chest: () => setModal("chest"),
          },
          upgrades,
          muted,
        );
        scene.current = result.scene;
        destroy = () => {
          result.game.destroy(true);
          result.scene.audio?.close().catch(() => undefined);
        };
      })
      .catch(() => setError("A arena não carregou. Volte e tente novamente."));
    return () => {
      disposed = true;
      destroy?.();
    };
  }, [upgrades, muted]);
  async function leave() {
    try {
      await finish(scene.current?.state ?? stats);
    } catch {
      setError("Não foi possível salvar. Tente novamente.");
    }
  }
  function offer() {
    if (!product) return;
    const popup = window.open(product.affiliate_url, "_blank", "noopener,noreferrer");
    if (popup) popup.opener = null;
    pending.current = true;
  }
  useEffect(() => {
    function resume() {
      if (!pending.current || document.visibilityState === "hidden") return;
      pending.current = false;
      scene.current?.revive();
      setRevived(true);
      setModal("");
    }
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
  return (
    <div className="arena-screen">
      <header className="arena-hud">
        <div className="hud-life">
          <span className="text-mint">
            VIDA {Math.ceil(stats.hp)} / {maxHealth(upgrades.health)}
          </span>
          <div className="meter">
            <progress value={stats.hp} max={maxHealth(upgrades.health)} />
          </div>
        </div>
        <div className="text-center display">
          <strong>{formatTime(stats.seconds)}</strong>
          <div className="text-muted-foreground text-xs">
            ONDA {stats.wave} · NÍVEL {stats.level}
          </div>
        </div>
        <div className="hud-energy">
          <span><Gauge size={13} /> PROPULSÃO</span>
          <div className="meter"><progress value={stats.propellant} max={100} /></div>
        </div>
        <div className="hud-score">
          <span className="text-gold"><Coins size={16} /> {stats.coins}</span>
          <span><Target size={14} /> x{(1 + Math.floor(stats.kills / 10) * 0.1).toFixed(1)} COMBO</span>
        </div>
        <Button
          variant="panel"
          size="icon"
          aria-label="Pausar"
          onClick={() => {
            if (scene.current) scene.current.frozen = true;
            setModal("pause");
          }}
        >
          <Pause />
        </Button>
      </header>
      <progress className="xp-meter" value={stats.xp} max={1} />
      {stats.seconds > 0 && stats.seconds % 180 < 3 && stats.boss === 0 && (\n        <div className="boss-warning">ALERTA // ASSINATURA DE NAVE-MÃE DETECTADA</div>\n      )}\n      {stats.boss > 0 && (
        <div className="boss-meter">
          DESTRUIDOR DO VAZIO
          <progress value={stats.boss} max={1} />
        </div>
      )}
      <div className="arena-stage" ref={container} />
      {error && (
        <div className="modal-shade">
          <section className="game-modal">
            <p>{error}</p>
            <Button onClick={leave}>Voltar ao hangar</Button>
          </section>
        </div>
      )}
      {modal && (
        <div className="modal-shade">
          <section
            className="game-modal"
            role="dialog"
            aria-modal="true"
            aria-label={modal === "level" ? "Escolha uma melhoria" : "Partida"}
          >
            {modal === "level" ? (
              <>
                <div className="eyebrow">NÍVEL {stats.level + 1} ALCANÇADO</div>
                <h2 className="mt-3">Evolua seu arsenal</h2>
                <div className="choice-list">
                  {choices.map((c) => (
                    <Button
                      key={c.id}
                      variant="neon"
                      className="choice"
                      onClick={() => {
                        scene.current?.apply(c.id);
                        setModal("");
                      }}
                    >
                      <Zap />
                      <span>
                        <strong>{c.name}</strong>
                        <small>{c.detail}</small>
                      </span>
                    </Button>
                  ))}
                </div>
              </>
            ) : modal === "pause" ? (
              <>
                <h2>Órbita em pausa</h2>
                <Button
                  variant="launch"
                  className="w-full"
                  onClick={() => {
                    if (scene.current) scene.current.frozen = false;
                    setModal("");
                  }}
                >
                  <Play />
                  Continuar
                </Button>
                <Button variant="ghost" className="w-full mt-3" onClick={leave}>
                  <ArrowLeft />
                  Encerrar e guardar moedas
                </Button>
              </>
            ) : modal === "chest" ? (
              <>
                <Gift className="text-gold size-12 mb-4" />
                <h2>Baú da vitória</h2>
                <p>Chefão derrotado. +100 moedas adicionadas ao saldo da partida.</p>
                {product && (
                  <>
                    <h3>Achado secreto desbloqueado</h3>
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="h-40 w-full object-contain"
                    />
                    <p>{product.name}</p>
                    <Button variant="neon" asChild>
                      <a href={product.affiliate_url} target="_blank" rel="noopener noreferrer">
                        Conferir na loja
                      </a>
                    </Button>
                  </>
                )}
                <Button
                  variant="launch"
                  className="w-full mt-4"
                  onClick={() => {
                    if (scene.current) scene.current.frozen = false;
                    setModal("");
                  }}
                >
                  Continuar missão
                </Button>
              </>
            ) : (
              <>
                <div className="eyebrow text-destructive">
                  <X size={15} />
                  SINAL PERDIDO
                </div>
                <h2 className="mt-3">A missão não acaba aqui.</h2>
                <p>
                  {formatTime(stats.seconds)} · Onda {stats.wave} · {stats.coins} moedas
                </p>
                {product && !revived ? (
                  <>
                    <p>
                      Reviva com vida cheia e sobrecarga laser ao conferir este achado exclusivo.
                    </p>
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="h-40 w-full object-contain"
                    />
                    <h3>{product.name}</h3>
                    <Button variant="launch" className="w-full" onClick={offer}>
                      Conferir menor preço na loja
                    </Button>
                    <p className="profile-note">Link de afiliado · A compra é opcional.</p>
                  </>
                ) : (
                  <p>
                    {revived
                      ? "Sua segunda chance foi utilizada."
                      : "Novos achados estarão disponíveis em breve."}
                  </p>
                )}
                <Button variant="panel" className="w-full mt-4" onClick={leave}>
                  Guardar moedas e voltar
                </Button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
