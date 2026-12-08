import * as Phaser from "phaser";
import {
  BOSS_INTERVAL,
  emptyStats,
  maxHealth,
  waveAt,
  type RunStats,
  type Upgrades,
} from "./rules";
export type GameBridge = {
  stats: (s: RunStats) => void;
  level: () => void;
  death: () => void;
  chest: () => void;
};
type Enemy = {
  sprite: Phaser.GameObjects.Arc;
  hp: number;
  max: number;
  kind: number;
  shot: number;
};
type Shot = {
  sprite: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  hostile: boolean;
  damage: number;
};
export class Arena extends Phaser.Scene {
  bridge: GameBridge;
  upgrades: Upgrades;
  pilot?: Phaser.GameObjects.Container;
  enemies: Enemy[] = [];
  shots: Shot[] = [];
  gems: Phaser.GameObjects.Arc[] = [];
  state = { ...emptyStats };
  frozen = false;
  lastSpawn = 0;
  lastFire = 0;
  lastHit = 0;
  lastBoss = 0;
  emitted = 0;
  origin?: { x: number; y: number };
  move = { x: 0, y: 0 };
  joystick?: Phaser.GameObjects.Arc;
  knob?: Phaser.GameObjects.Arc;
  bonuses: Record<string, number> = {};
  keys?: Phaser.Types.Input.Keyboard.CursorKeys;
  audio?: AudioContext;
  muted = false;
  constructor(bridge: GameBridge, upgrades: Upgrades, muted: boolean) {
    super("arena");
    this.bridge = bridge;
    this.upgrades = upgrades;
    this.muted = muted;
  }
  create() {
    const w = this.scale.width,
      h = this.scale.height;
    const css = getComputedStyle(document.documentElement);
    const background = css.getPropertyValue("--arena-space").trim();
    this.cameras.main.setBackgroundColor(background);
    const grid = this.add.graphics();
    grid.lineStyle(1, 0x143039, 0.35);
    for (let x = 0; x < w; x += 60) grid.lineBetween(x, 0, x, h);
    for (let y = 0; y < h; y += 60) grid.lineBetween(0, y, w, y);
    for (let i = 0; i < 130; i++)
      this.add.circle(
        Phaser.Math.Between(0, w),
        Phaser.Math.Between(0, h),
        Phaser.Math.FloatBetween(0.5, 1.5),
        0xa9dce4,
        Phaser.Math.FloatBetween(0.15, 0.6),
      );
    const ship = this.add.graphics();
    ship.fillStyle(0x132832);
    ship.lineStyle(2, 0x00f0ff);
    ship.fillTriangle(0, -22, -16, 17, 16, 17);
    ship.strokeTriangle(0, -22, -16, 17, 16, 17);
    ship.fillStyle(0x00f0ff);
    ship.fillRect(-4, 0, 8, 10);
    const flame = this.add.circle(0, 22, 5, 0x00ff88);
    this.tweens.add({
      targets: flame,
      scaleY: 2,
      alpha: 0.5,
      yoyo: true,
      repeat: -1,
      duration: 100,
    });
    this.pilot = this.add.container(w / 2, h / 2, [flame, ship]);
    this.state.hp = maxHealth(this.upgrades.health);
    this.keys = this.input.keyboard?.createCursorKeys();
    this.joystick = this.add
      .circle(90, h - 100, 52, 0x00f0ff, 0.06)
      .setStrokeStyle(1, 0x00f0ff, 0.3)
      .setDepth(20);
    this.knob = this.add
      .circle(90, h - 100, 22, 0x00f0ff, 0.16)
      .setStrokeStyle(1, 0x00f0ff, 0.6)
      .setDepth(20);
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      this.origin = { x: p.x, y: p.y };
      this.joystick?.setPosition(p.x, p.y);
      this.knob?.setPosition(p.x, p.y);
    });
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!p.isDown || !this.origin) return;
      const dx = p.x - this.origin.x,
        dy = p.y - this.origin.y,
        len = Math.max(1, Math.hypot(dx, dy));
      this.move = { x: dx / Math.max(45, len), y: dy / Math.max(45, len) };
      this.knob?.setPosition(
        this.origin.x + (dx / len) * Math.min(len, 45),
        this.origin.y + (dy / len) * Math.min(len, 45),
      );
    });
    this.input.on("pointerup", () => {
      this.origin = undefined;
      this.move = { x: 0, y: 0 };
      this.knob?.setPosition(90, h - 100);
      this.joystick?.setPosition(90, h - 100);
    });
  }
  synth(freq: number, duration = 0.07) {
    if (this.muted) return;
    try {
      this.audio ??= new AudioContext();
      const o = this.audio.createOscillator(),
        g = this.audio.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(freq, this.audio.currentTime);
      o.frequency.exponentialRampToValueAtTime(50, this.audio.currentTime + duration);
      g.gain.setValueAtTime(0.025, this.audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.audio.currentTime + duration);
      o.connect(g);
      g.connect(this.audio.destination);
      o.start();
      o.stop(this.audio.currentTime + duration);
    } catch {
      this.muted = true;
    }
  }
  spawn(kind: number) {
    const p = this.pilot;
    if (!p) return;
    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2),
      radius = Math.max(this.scale.width, this.scale.height) * 0.6;
    const hp =
      kind === 3
        ? 180 + this.state.wave * 30
        : kind === 2
          ? 45 + this.state.wave * 5
          : 15 + this.state.wave * 3;
    const sprite = this.add
      .circle(
        Phaser.Math.Clamp(p.x + Math.cos(angle) * radius, 20, this.scale.width - 20),
        Phaser.Math.Clamp(p.y + Math.sin(angle) * radius, 20, this.scale.height - 20),
        kind === 3 ? 38 : kind === 2 ? 18 : kind === 1 ? 10 : 13,
        kind === 3 ? 0xf7c35f : kind === 2 ? 0xbd00ff : kind === 1 ? 0xff4f7e : 0x6530b9,
        0.3,
      )
      .setStrokeStyle(2, kind === 3 ? 0xf7c35f : kind === 1 ? 0xff4f7e : 0xbd00ff);
    this.enemies.push({ sprite, hp, max: hp, kind, shot: 0 });
  }
  shoot(x: number, y: number, angle: number, hostile: boolean, damage: number) {
    const sprite = this.add
      .circle(x, y, hostile ? 4 : 3, hostile ? 0xff4f7e : 0x00f0ff)
      .setStrokeStyle(2, hostile ? 0xff4f7e : 0x00f0ff, 0.4);
    const speed = hostile ? 160 : 560;
    this.shots.push({
      sprite,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      hostile,
      damage,
    });
  }
  damageEnemy(e: Enemy, damage: number) {
    e.hp -= damage;
    const label = this.add.text(e.sprite.x, e.sprite.y - 20, `${Math.round(damage)}`, {
      fontFamily: "monospace",
      fontSize: "12px",
      color: "#00ff88",
    });
    this.tweens.add({
      targets: label,
      y: label.y - 30,
      alpha: 0,
      duration: 400,
      onComplete: () => label.destroy(),
    });
    if (e.hp > 0) return;
    const x = e.sprite.x,
      y = e.sprite.y;
    for (let i = 0; i < 8; i++) {
      const dot = this.add.circle(x, y, 2, e.kind === 3 ? 0xf7c35f : 0xbd00ff);
      this.tweens.add({
        targets: dot,
        x: x + Phaser.Math.Between(-35, 35),
        y: y + Phaser.Math.Between(-35, 35),
        alpha: 0,
        duration: 350,
        onComplete: () => dot.destroy(),
      });
    }
    e.sprite.destroy();
    this.state.kills++;
    this.state.coins += Math.ceil((e.kind === 3 ? 100 : 2) * (1 + this.upgrades.coins * 0.1));
    this.gems.push(this.add.circle(x, y, 4, 0x00ff88).setStrokeStyle(2, 0x00ff88, 0.3));
    this.synth(180, 0.12);
    if (e.kind === 3) {
      this.state.boss = 0;
      this.frozen = true;
      this.bridge.chest();
    }
  }
  apply(id: string) {
    this.bonuses[id] = (this.bonuses[id] ?? 0) + 1;
    this.state.hp = Math.min(maxHealth(this.upgrades.health), this.state.hp + 15);
    this.frozen = false;
  }
  revive() {
    this.state.hp = maxHealth(this.upgrades.health);
    this.bonuses["double"] = (this.bonuses["double"] ?? 0) + 2;
    this.lastHit = this.state.seconds + 3;
    this.enemies.forEach((e) => e.sprite.destroy());
    this.enemies = [];
    this.frozen = false;
  }
  update(_time: number, delta: number) {
    if (this.frozen || !this.pilot) return;
    const dt = Math.min(delta / 1000, 0.05),
      p = this.pilot,
      s = this.state;
    s.seconds += dt;
    s.wave = waveAt(s.seconds);
    const x = this.move.x + (this.keys?.right.isDown ? 1 : 0) - (this.keys?.left.isDown ? 1 : 0),
      y = this.move.y + (this.keys?.down.isDown ? 1 : 0) - (this.keys?.up.isDown ? 1 : 0);
    p.x = Phaser.Math.Clamp(
      p.x + x * (170 + this.upgrades.speed * 15) * dt,
      20,
      this.scale.width - 20,
    );
    p.y = Phaser.Math.Clamp(
      p.y + y * (170 + this.upgrades.speed * 15) * dt,
      20,
      this.scale.height - 20,
    );
    if (s.seconds - this.lastSpawn > Math.max(0.25, 1.1 - s.wave * 0.07)) {
      this.spawn(Phaser.Math.Between(0, Math.min(2, Math.floor(s.wave / 2))));
      this.lastSpawn = s.seconds;
    }
    if (Math.floor(s.seconds / BOSS_INTERVAL) > this.lastBoss) {
      this.lastBoss = Math.floor(s.seconds / BOSS_INTERVAL);
      this.spawn(3);
    }
    const target = this.enemies
      .filter((e) => e.sprite.active)
      .toSorted(
        (a, b) =>
          Phaser.Math.Distance.Between(p.x, p.y, a.sprite.x, a.sprite.y) -
          Phaser.Math.Distance.Between(p.x, p.y, b.sprite.x, b.sprite.y),
      )[0];
    if (target && s.seconds - this.lastFire > 0.28 / (1 + this.upgrades.fire * 0.12)) {
      const angle = Phaser.Math.Angle.Between(p.x, p.y, target.sprite.x, target.sprite.y);
      for (let i = 0; i < 1 + (this.bonuses["double"] ?? 0); i++)
        this.shoot(
          p.x,
          p.y,
          angle + (i - (this.bonuses["double"] ?? 0) / 2) * 0.12,
          false,
          12 *
            (1 + (this.bonuses["plasma"] ?? 0) * 0.4) *
            (Math.random() < (this.bonuses["critical"] ?? 0) * 0.25 ? 2 : 1),
        );
      this.lastFire = s.seconds;
      this.synth(600);
    }
    for (const e of this.enemies) {
      if (!e.sprite.active) continue;
      const dist = Phaser.Math.Distance.Between(p.x, p.y, e.sprite.x, e.sprite.y),
        a = Phaser.Math.Angle.Between(e.sprite.x, e.sprite.y, p.x, p.y),
        speed = e.kind === 1 ? 100 : e.kind === 2 ? 32 : e.kind === 3 ? 24 : 48;
      e.sprite.x += Math.cos(a) * speed * dt;
      e.sprite.y += Math.sin(a) * speed * dt;
      if ((e.kind === 2 || e.kind === 3) && s.seconds - e.shot > (e.kind === 3 ? 1.5 : 2.5)) {
        for (let i = 0; i < (e.kind === 3 ? 8 : 1); i++)
          this.shoot(e.sprite.x, e.sprite.y, e.kind === 3 ? a + (i * Math.PI) / 4 : a, true, 10);
        e.shot = s.seconds;
      }
      if (dist < 27 + (e.kind === 3 ? 30 : 0) && s.seconds - this.lastHit > 1) {
        s.hp -= e.kind === 3 ? 25 : 12;
        this.lastHit = s.seconds;
        this.cameras.main.shake(100, 0.004);
      }
      if ((this.bonuses["shield"] ?? 0) > 0 && dist < 65) {
        e.sprite.x -= Math.cos(a) * 120 * dt;
        e.sprite.y -= Math.sin(a) * 120 * dt;
        this.damageEnemy(e, 8 * dt);
      }
      if ((this.bonuses["orbital"] ?? 0) > 0 && dist < 100) this.damageEnemy(e, 18 * dt);
      if (e.kind === 3) s.boss = Math.max(0, e.hp / e.max);
    }
    for (const shot of this.shots) {
      shot.sprite.x += shot.vx * dt;
      shot.sprite.y += shot.vy * dt;
      if (shot.hostile) {
        if (
          Phaser.Math.Distance.Between(p.x, p.y, shot.sprite.x, shot.sprite.y) < 18 &&
          s.seconds - this.lastHit > 0.5
        ) {
          s.hp -= shot.damage;
          shot.sprite.destroy();
          this.lastHit = s.seconds;
        }
      } else {
        for (const e of this.enemies) {
          if (
            e.sprite.active &&
            shot.sprite.active &&
            Phaser.Math.Distance.Between(e.sprite.x, e.sprite.y, shot.sprite.x, shot.sprite.y) <
              (e.kind === 3 ? 40 : 20)
          ) {
            this.damageEnemy(e, shot.damage);
            shot.sprite.destroy();
          }
        }
      }
      if (
        shot.sprite.active &&
        (shot.sprite.x < 0 ||
          shot.sprite.y < 0 ||
          shot.sprite.x > this.scale.width ||
          shot.sprite.y > this.scale.height)
      )
        shot.sprite.destroy();
    }
    for (const g of this.gems) {
      if (!g.active) continue;
      const d = Phaser.Math.Distance.Between(p.x, p.y, g.x, g.y);
      if (d < 65 * (1 + (this.bonuses["magnet"] ?? 0) * 0.6)) {
        g.x += (p.x - g.x) * dt * 8;
        g.y += (p.y - g.y) * dt * 8;
      }
      if (d < 18) {
        g.destroy();
        s.xp += 1 / (5 + s.level * 2);
        this.synth(1000);
        if (s.xp >= 1) {
          s.xp = 0;
          s.level++;
          this.frozen = true;
          this.bridge.level();
        }
      }
    }
    this.enemies = this.enemies.filter((e) => e.sprite.active);
    this.shots = this.shots.filter((e) => e.sprite.active);
    this.gems = this.gems.filter((g) => g.active);
    if (s.hp <= 0) {
      s.hp = 0;
      this.frozen = true;
      this.bridge.death();
    }
    if (s.seconds - this.emitted > 0.12) {
      this.bridge.stats({ ...s });
      this.emitted = s.seconds;
    }
  }
}
export function startArena(
  parent: HTMLElement,
  bridge: GameBridge,
  upgrades: Upgrades,
  muted: boolean,
) {
  const scene = new Arena(bridge, upgrades, muted);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: parent.clientWidth,
    height: parent.clientHeight,
    scene,
    transparent: false,
    scale: { mode: Phaser.Scale.RESIZE, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
  });
  return { game, scene };
}
