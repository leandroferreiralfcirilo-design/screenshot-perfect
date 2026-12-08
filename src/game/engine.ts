import * as Phaser from "phaser";
import { arenaPalette } from "./palette";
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
  sprite: Phaser.GameObjects.Container;
  hp: number;
  max: number;
  kind: number;
  shot: number;
};
type Shot = {
  sprite: Phaser.GameObjects.Container;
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
  origin: { x: number; y: number } | undefined;
  move = { x: 0, y: 0 };
  joystick?: Phaser.GameObjects.Arc;
  knob?: Phaser.GameObjects.Arc;
  bonuses: Record<string, number> = {};
  keys: Phaser.Types.Input.Keyboard.CursorKeys | undefined;
  audio?: AudioContext;
  muted = false;
  palette = { cyan: 0, mint: 0, violet: 0, gold: 0, red: 0, grid: 0, armor: 0, star: 0 };
  shieldVisual?: Phaser.GameObjects.Arc;
  droneVisual?: Phaser.GameObjects.Container;
  stars: { sprite: Phaser.GameObjects.Arc; speed: number }[] = [];
  nebulae: { sprite: Phaser.GameObjects.Arc; speed: number }[] = [];
  engineFlame?: Phaser.GameObjects.Arc;
  hitFlash?: Phaser.GameObjects.Arc;
  constructor(bridge: GameBridge, upgrades: Upgrades, muted: boolean) {
    super("arena");
    this.bridge = bridge;
    this.upgrades = upgrades;
    this.muted = muted;
  }
  create() {
    this.palette = arenaPalette();
    const w = this.scale.width,
      h = this.scale.height;
    const css = getComputedStyle(document.documentElement);
    const background = css.getPropertyValue("--arena-space").trim();
    this.cameras.main.setBackgroundColor(background);
    this.cameras.main.setBackgroundColor("#030711");
    for (let i = 0; i < 5; i++) {
      const haze = this.add.circle(
        Phaser.Math.Between(0, w),
        Phaser.Math.Between(0, h),
        Phaser.Math.Between(110, 230),
        i % 2 === 0 ? this.palette.violet : this.palette.cyan,
        0.035,
      );
      haze.setBlendMode(Phaser.BlendModes.ADD).setDepth(-5);
      this.nebulae.push({ sprite: haze, speed: 2 + i * 0.7 });
    }
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < 58; i++) {
        const star = this.add.circle(
          Phaser.Math.Between(0, w),
          Phaser.Math.Between(0, h),
          Phaser.Math.FloatBetween(layer === 2 ? 1.1 : 0.35, layer === 2 ? 2.1 : 1),
          this.palette.star,
          Phaser.Math.FloatBetween(0.22, 0.82),
        ).setDepth(-2 + layer);
        this.stars.push({ sprite: star, speed: 8 + layer * 17 });
      }
    }
    const ship = this.add.graphics();
    ship.fillStyle(this.palette.armor, 1);
    ship.lineStyle(2, this.palette.cyan, 0.95);
    ship.fillTriangle(0, -29, -11, 8, -31, 23);
    ship.fillTriangle(0, -29, 11, 8, 31, 23);
    ship.fillTriangle(0, -32, -13, 20, 0, 14);
    ship.fillTriangle(0, -32, 13, 20, 0, 14);
    ship.strokeTriangle(0, -32, -13, 20, 13, 20);
    ship.lineStyle(1, this.palette.mint, 0.75);
    ship.lineBetween(-22, 17, -8, 8);
    ship.lineBetween(22, 17, 8, 8);
    ship.fillStyle(this.palette.cyan, 0.95);
    ship.fillEllipse(0, -4, 10, 20);
    ship.fillStyle(0xffffff, 0.8);
    ship.fillTriangle(0, -25, -3, -9, 3, -9);
    const wingLights = this.add.graphics();
    wingLights.fillStyle(this.palette.mint, 0.95);
    wingLights.fillCircle(-23, 17, 2.5);
    wingLights.fillCircle(23, 17, 2.5);
    const engineGlow = this.add.circle(0, 27, 8, this.palette.cyan, 0.32).setBlendMode(Phaser.BlendModes.ADD);
    const flame = this.add.circle(0, 31, 5, this.palette.mint, 0.95).setBlendMode(Phaser.BlendModes.ADD);
    this.engineFlame = flame;
    this.tweens.add({ targets: flame, scaleY: 2.6, scaleX: 0.7, alpha: 0.45, yoyo: true, repeat: -1, duration: 95 });
    this.pilot = this.add.container(w / 2, h / 2, [engineGlow, flame, ship, wingLights]).setDepth(10);
    this.hitFlash = this.add.circle(0, 0, 42, this.palette.cyan, 0.08)
      .setStrokeStyle(3, this.palette.cyan, 0.8).setVisible(false).setDepth(9);
    this.state.hp = maxHealth(this.upgrades.health);
    this.keys = this.input.keyboard?.createCursorKeys();
    this.joystick = this.add
      .circle(90, h - 100, 52, this.palette.cyan, 0.06)
      .setStrokeStyle(1, this.palette.cyan, 0.3)
      .setDepth(20);
    this.knob = this.add
      .circle(90, h - 100, 22, this.palette.cyan, 0.16)
      .setStrokeStyle(1, this.palette.cyan, 0.6)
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
    const x = Phaser.Math.Clamp(p.x + Math.cos(angle) * radius, 20, this.scale.width - 20);
    const y = Phaser.Math.Clamp(p.y + Math.sin(angle) * radius, 20, this.scale.height - 20);
    const color = kind === 3 ? this.palette.gold : kind === 2 ? this.palette.red : this.palette.violet;
    const size = kind === 3 ? 46 : kind === 2 ? 24 : kind === 1 ? 12 : 15;
    const hull = this.add.graphics();
    hull.fillStyle(this.palette.armor, 1);
    hull.lineStyle(kind === 3 ? 3 : 2, color, 0.95);
    if (kind === 3) {
      hull.fillRoundedRect(-size * 0.48, -size * 0.78, size * 0.96, size * 1.55, 8);
      hull.strokeRoundedRect(-size * 0.48, -size * 0.78, size * 0.96, size * 1.55, 8);
      hull.fillTriangle(-size * 0.45, -size * 0.25, -size * 1.5, size * 0.65, -size * 0.35, size * 0.48);
      hull.fillTriangle(size * 0.45, -size * 0.25, size * 1.5, size * 0.65, size * 0.35, size * 0.48);
      hull.strokeTriangle(-size * 0.45, -size * 0.25, -size * 1.5, size * 0.65, -size * 0.35, size * 0.48);
      hull.strokeTriangle(size * 0.45, -size * 0.25, size * 1.5, size * 0.65, size * 0.35, size * 0.48);
      hull.fillStyle(color, 0.95);
      hull.fillRect(-size * 0.34, -size * 0.1, size * 0.68, 9);
      hull.fillRect(-size * 0.82, size * 0.25, 8, 18);
      hull.fillRect(size * 0.72, size * 0.25, 8, 18);
    } else if (kind === 2) {
      hull.fillPoints([
        new Phaser.Geom.Point(0, -size * 1.2),
        new Phaser.Geom.Point(size * 0.45, -size * 0.25),
        new Phaser.Geom.Point(size * 1.45, size * 0.8),
        new Phaser.Geom.Point(size * 0.45, size * 0.55),
        new Phaser.Geom.Point(0, size),
        new Phaser.Geom.Point(-size * 0.45, size * 0.55),
        new Phaser.Geom.Point(-size * 1.45, size * 0.8),
        new Phaser.Geom.Point(-size * 0.45, -size * 0.25),
      ], true);
      hull.strokePoints([
        new Phaser.Geom.Point(0, -size * 1.2),
        new Phaser.Geom.Point(size * 0.45, -size * 0.25),
        new Phaser.Geom.Point(size * 1.45, size * 0.8),
        new Phaser.Geom.Point(0, size),
        new Phaser.Geom.Point(-size * 1.45, size * 0.8),
        new Phaser.Geom.Point(-size * 0.45, -size * 0.25),
      ], true);
      hull.fillStyle(color, 0.9);
      hull.fillEllipse(0, -2, 10, 24);
    } else {
      hull.fillTriangle(0, -size * 1.2, -size, size, size, size);
      hull.strokeTriangle(0, -size * 1.2, -size, size, size, size);
      hull.fillStyle(color, 0.95);
      hull.fillTriangle(0, -size * 0.5, -4, size * 0.45, 4, size * 0.45);
      hull.fillStyle(this.palette.mint, 0.9);
      hull.fillCircle(-size * 0.65, size * 0.55, 2);
      hull.fillCircle(size * 0.65, size * 0.55, 2);
    }
    const glow = this.add.circle(0, 0, size + 13, color, 0.055)
      .setStrokeStyle(kind === 3 ? 2 : 1, color, 0.32)
      .setBlendMode(Phaser.BlendModes.ADD);
    const sprite = this.add.container(x, y, [glow, hull]).setDepth(5);
    sprite.setRotation(angle - Math.PI / 2);
    this.enemies.push({ sprite, hp, max: hp, kind, shot: 0 });
  }
  shoot(x: number, y: number, angle: number, hostile: boolean, damage: number) {
    const color = hostile ? this.palette.red : this.palette.cyan;
    const sprite = this.add.container(x, y);
    const glow = this.add.rectangle(0, 0, hostile ? 19 : 38, hostile ? 8 : 7, color, 0.24)
      .setBlendMode(Phaser.BlendModes.ADD);
    const core = this.add.rectangle(0, 0, hostile ? 13 : 29, hostile ? 2 : 2.5, 0xffffff, 0.95);
    sprite.add([glow, core]);
    sprite.setRotation(angle).setDepth(8);
    const speed = hostile ? 175 : 620;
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
      color: `#${this.palette.mint.toString(16).padStart(6, "0")}`,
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
    const blastColor = e.kind === 3 ? this.palette.gold : e.kind === 2 ? this.palette.red : this.palette.violet;
    const shockwave = this.add.circle(x, y, e.kind === 3 ? 12 : 5, blastColor, 0.02)
      .setStrokeStyle(e.kind === 3 ? 4 : 2, blastColor, 0.9)
      .setBlendMode(Phaser.BlendModes.ADD).setDepth(12);
    this.tweens.add({ targets: shockwave, radius: e.kind === 3 ? 120 : 54, alpha: 0, duration: e.kind === 3 ? 620 : 360, onComplete: () => shockwave.destroy() });
    for (let i = 0; i < (e.kind === 3 ? 26 : 14); i++) {
      const shard = this.add.rectangle(x, y, Phaser.Math.Between(2, 5), Phaser.Math.Between(3, 9), blastColor, 0.95).setDepth(11);
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const distance = Phaser.Math.Between(28, e.kind === 3 ? 120 : 62);
      this.tweens.add({
        targets: shard,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        angle: Phaser.Math.Between(-240, 240),
        alpha: 0,
        scale: 0.15,
        duration: Phaser.Math.Between(300, 620),
        onComplete: () => shard.destroy(),
      });
    }
    e.sprite.destroy();
    this.state.kills++;
    this.state.coins += Math.ceil((e.kind === 3 ? 100 : 2) * (1 + this.upgrades.coins * 0.1));
    this.gems.push(
      this.add.circle(x, y, 4, this.palette.mint).setStrokeStyle(2, this.palette.mint, 0.3),
    );
    this.synth(180, 0.12);
    if (e.kind === 3) {
      this.state.boss = 0;
      this.frozen = true;
      this.bridge.chest();
    }
  }
  apply(id: string) {
    this.bonuses[id] = (this.bonuses[id] ?? 0) + 1;
    if (id === "shield" && !this.shieldVisual)
      this.shieldVisual = this.add
        .circle(0, 0, 65, this.palette.cyan, 0.04)
        .setStrokeStyle(2, this.palette.cyan, 0.25);
    if (id === "orbital" && !this.droneVisual) {
      const hull = this.add.graphics();
      hull.fillStyle(this.palette.mint);
      hull.fillTriangle(0, -8, -7, 6, 7, 6);
      const glow = this.add
        .circle(0, 0, 14, this.palette.mint, 0.07)
        .setStrokeStyle(1, this.palette.mint, 0.3);
      this.droneVisual = this.add.container(0, 0, [glow, hull]);
    }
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
  override update(_time: number, delta: number) {
    if (this.frozen || !this.pilot) return;
    const dt = Math.min(delta / 1000, 0.1),
      p = this.pilot,
      s = this.state;
    s.seconds += dt;
    s.wave = waveAt(s.seconds);
    this.shieldVisual?.setPosition(p.x, p.y);
    this.hitFlash?.setPosition(p.x, p.y);
    this.hitFlash?.setVisible(s.seconds - this.lastHit < 0.18);
    for (const star of this.stars) {
      star.sprite.y += star.speed * dt;
      if (star.sprite.y > this.scale.height + 3) {
        star.sprite.y = -3;
        star.sprite.x = Phaser.Math.Between(0, this.scale.width);
      }
    }
    for (const haze of this.nebulae) {
      haze.sprite.x += haze.speed * dt;
      if (haze.sprite.x > this.scale.width + 240) haze.sprite.x = -240;
    }
    this.droneVisual
      ?.setPosition(p.x + Math.cos(s.seconds * 2) * 75, p.y + Math.sin(s.seconds * 2) * 75)
      .setRotation(s.seconds * 2);
    if (this.droneVisual && s.seconds - this.lastFire > 0.4) {
      const dot = this.add.circle(
        this.droneVisual.x,
        this.droneVisual.y,
        2,
        this.palette.mint,
        0.4,
      );
      this.tweens.add({ targets: dot, alpha: 0, duration: 250, onComplete: () => dot.destroy() });
    }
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
    s.propellant = Phaser.Math.Clamp(s.propellant + (Math.hypot(x, y) > 0.12 ? -24 : 18) * dt, 0, 100);
    this.engineFlame?.setScale(0.8 + Math.min(1.5, Math.hypot(x, y) * 0.65), 1.1 + Math.min(1.8, Math.hypot(x, y)));
    this.pilot.setRotation(x * 0.12);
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
        this.cameras.main.shake(160, 0.007);
        this.tweens.add({ targets: this.hitFlash, alpha: 0.9, scale: 1.25, duration: 80, yoyo: true });
      }
      if ((this.bonuses["shield"] ?? 0) > 0 && dist < 65) {
        e.sprite.x -= Math.cos(a) * 120 * dt;
        e.sprite.y -= Math.sin(a) * 120 * dt;
        this.damageEnemy(e, 8 * dt);
      }
      if (e.sprite.active && (this.bonuses["orbital"] ?? 0) > 0 && dist < 100)
        this.damageEnemy(e, 18 * dt);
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
