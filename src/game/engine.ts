import * as Phaser from "phaser";
import { arenaPalette } from "./palette";
import { BOSS_INTERVAL, emptyStats, maxHealth, waveAt, type RunStats, type Upgrades } from "./rules";

export type GameBridge = {
  stats: (stats: RunStats) => void;
  level: () => void;
  death: () => void;
  chest: () => void;
  notice: (message: string, kind: "kill" | "critical" | "combo" | "skill") => void;
};
type Enemy = {
  sprite: Phaser.GameObjects.Container;
  hp: number;
  max: number;
  kind: number;
  shot: number;
  bar: Phaser.GameObjects.Graphics;
};
type Projectile = {
  sprite: Phaser.GameObjects.Container;
  vx: number;
  vy: number;
  hostile: boolean;
  damage: number;
  missile?: boolean;
};
type Star = { sprite: Phaser.GameObjects.Arc; speed: number };

export class Arena extends Phaser.Scene {
  bridge: GameBridge;
  upgrades: Upgrades;
  pilot?: Phaser.GameObjects.Container;
  enemies: Enemy[] = [];
  shots: Projectile[] = [];
  gems: Phaser.GameObjects.Arc[] = [];
  state = { ...emptyStats };
  frozen = false;
  lastSpawn = 0;
  lastFire = 0;
  lastMissile = -10;
  lastBoost = -10;
  lastHit = 0;
  lastBoss = 0;
  emitted = 0;
  origin?: { x: number; y: number };
  move = { x: 0, y: 0 };
  joystick?: Phaser.GameObjects.Arc;
  knob?: Phaser.GameObjects.Arc;
  bonuses: Record<string, number> = {};
  keys?: Phaser.Types.Input.Keyboard.CursorKeys;
  keyW?: Phaser.Input.Keyboard.Key;
  keyA?: Phaser.Input.Keyboard.Key;
  keyS?: Phaser.Input.Keyboard.Key;
  keyD?: Phaser.Input.Keyboard.Key;
  keySpace?: Phaser.Input.Keyboard.Key;
  keyShift?: Phaser.Input.Keyboard.Key;
  audio?: AudioContext;
  muted = false;
  palette = { cyan: 0, mint: 0, violet: 0, gold: 0, red: 0, grid: 0, armor: 0, star: 0 };
  shieldVisual?: Phaser.GameObjects.Arc;
  droneVisual?: Phaser.GameObjects.Container;
  stars: Star[] = [];
  asteroids: { sprite: Phaser.GameObjects.Arc; speed: number }[] = [];
  nebulae: { sprite: Phaser.GameObjects.Arc; speed: number }[] = [];
  engineFlame?: Phaser.GameObjects.Ellipse;
  hitFlash?: Phaser.GameObjects.Arc;
  firing = false;
  boosting = false;
  invulnerableUntil = 0;
  velocity = { x: 0, y: 0 };
  damageOverlay?: Phaser.GameObjects.Rectangle;
  destroying = false;
  combo = 0;
  lastKill = 0;
  constructor(bridge: GameBridge, upgrades: Upgrades, muted: boolean) {
    super("arena");
    this.bridge = bridge;
    this.upgrades = upgrades;
    this.muted = muted;
  }

  private makeShipTexture(key: string, faction: number) {
    if (this.textures.exists(key)) return;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    const metal = faction === 0 ? 0x60788f : faction === 3 ? 0x4c5268 : 0x76545d;
    const trim = faction === 0 ? 0x5be6ff : faction === 3 ? 0xffbd59 : 0xff687b;
    const dark = 0x101c2d;
    // Layered armor plates, broad wings and a raised central fuselage.
    polygon(g, [[128,12],[151,93],[236,145],[222,211],[165,185],[150,276],[106,276],[91,185],[34,211],[20,145],[105,93]], dark);
    polygon(g, [[128,20],[143,101],[222,151],[205,192],[157,169],[143,258],[113,258],[99,169],[51,192],[34,151],[113,101]], metal);
    outline(g, [[128,20],[143,101],[222,151],[205,192],[157,169],[143,258],[113,258],[99,169],[51,192],[34,151],[113,101]], trim, 4);
    polygon(g, [[128,34],[139,104],[128,235],[117,104]], 0xc6d4df);
    polygon(g, [[128,58],[135,111],[128,152],[121,111]], 0x152b42);
    g.fillStyle(0x0b1c30, 1); g.fillEllipse(128, 112, 32, 62);
    g.fillStyle(0x2d7192, 0.92); g.fillEllipse(128, 112, 26, 54);
    g.fillStyle(0xc9f5ff, 0.34); g.fillEllipse(121, 98, 9, 27);
    g.lineStyle(2, 0xe3fbff, 0.75); g.strokeEllipse(128, 112, 26, 54);
    g.lineStyle(2, 0xffffff, 0.42); g.lineBetween(116, 89, 126, 75);
    // Twin gun barrels and armored engine nacelles.
    for (const side of [-1, 1]) {
      g.fillStyle(0x182638, 1); g.fillRoundedRect(128 + side * 66 - 7, 161, 14, 73, 5);
      g.fillStyle(trim, 0.95); g.fillRoundedRect(128 + side * 66 - 3, 177, 6, 40, 3);
      g.fillStyle(0x0b1522, 1); g.fillRoundedRect(128 + side * 43 - 10, 205, 20, 53, 7);
      g.fillStyle(0x54dfff, 0.9); g.fillEllipse(128 + side * 43, 251, 15, 9);
      g.fillStyle(0xd6e6ef, 0.65); g.fillRect(128 + side * 84 - 3, 153, 6, 24);
      g.fillStyle(0xffd27b, 0.95); g.fillCircle(128 + side * 91, 181, 4);
    }
    // Panel lines, rivets and engine glow create a high-resolution metallic finish.
    g.lineStyle(2, 0xd7e4ef, 0.42);
    g.lineBetween(128, 154, 128, 238); g.lineBetween(53, 159, 96, 176); g.lineBetween(203, 159, 160, 176);
    g.lineBetween(63, 183, 93, 188); g.lineBetween(193, 183, 163, 188);
    for (const [x,y] of [[52,151],[204,151],[75,195],[181,195],[111,221],[145,221],[128,77]]) {
      g.fillStyle(0xf1fbff, 0.9); g.fillCircle(x, y, 3);
    }
    g.fillStyle(trim, 0.28); g.fillEllipse(128, 280, 58, 30);
    g.fillStyle(0x8df4ff, 0.92); g.fillEllipse(128, 282, 26, 18);
    if (faction === 1) {
      polygon(g, [[108,126],[67,171],[83,205],[112,179]], 0x9aa9b7);
      polygon(g, [[148,126],[189,171],[173,205],[144,179]], 0x9aa9b7);
      g.fillStyle(trim,0.9); g.fillCircle(77,184,7); g.fillCircle(179,184,7);
    } else if (faction === 2) {
      // Heavy cruiser: reinforced side armor and paired rotating turret housings.
      polygon(g, [[128,70],[165,105],[248,145],[237,218],[174,201],[151,268],[105,268],[82,201],[19,218],[8,145],[91,105]], 0x394b61);
      outline(g, [[128,70],[165,105],[248,145],[237,218],[174,201],[151,268],[105,268],[82,201],[19,218],[8,145],[91,105]], trim, 4);
      for (const side of [-1,1]) {
        g.fillStyle(0x1a293b,1);g.fillRoundedRect(128+side*82-12,132,24,54,7);
        g.fillStyle(trim,0.95);g.fillRoundedRect(128+side*82-4,112,8,55,3);
        g.fillStyle(0xb6c7d4,0.9);g.fillCircle(128+side*82,137,9);
      }
      g.lineStyle(3,0xe1edf4,0.55);g.lineBetween(32,156,92,176);g.lineBetween(224,156,164,176);
    } else if (faction === 3) {
      // Capital dreadnought: broad armored carrier wings, command bridge and heavy batteries.
      polygon(g, [[128,3],[163,70],[252,108],[247,228],[178,207],[158,293],[98,293],[78,207],[9,228],[4,108],[93,70]], 0x303c52);
      outline(g, [[128,3],[163,70],[252,108],[247,228],[178,207],[158,293],[98,293],[78,207],[9,228],[4,108],[93,70]], trim, 5);
      polygon(g, [[128,26],[151,87],[143,247],[113,247],[105,87]], 0xb3c0cd);
      g.fillStyle(0x101a2a,1);g.fillRoundedRect(103,70,50,58,12);
      g.fillStyle(0x9feeff,0.95);g.fillEllipse(128,91,33,22);
      for (const side of [-1,1]) {
        g.fillStyle(0x17283a,1);g.fillRoundedRect(128+side*91-10,119,20,86,7);
        g.fillStyle(trim,0.95);g.fillRoundedRect(128+side*91-4,102,8,72,3);
        g.fillStyle(0xd5e3ec,0.85);g.fillCircle(128+side*91,121,10);
        g.fillStyle(0x111e30,1);g.fillRoundedRect(128+side*58-13,198,26,50,6);
      }
      g.lineStyle(3,0xe3edf4,0.48);g.lineBetween(23,141,92,160);g.lineBetween(233,141,164,160);
      // Four reactor cores make the capital ship read as a multi-engine fortress.
      for (const [cx, cy, radius] of [[128,145,12],[83,188,9],[173,188,9],[128,230,10]]) {
        g.fillStyle(0x0a1728,1);g.fillCircle(cx,cy,radius+5);
        g.fillStyle(0x5ceaff,0.28);g.fillCircle(cx,cy,radius+3);
        g.fillStyle(0xa8f7ff,0.96);g.fillCircle(cx,cy,radius);
        g.fillStyle(0xffffff,0.82);g.fillCircle(cx-3,cy-3,Math.max(2,radius/3));
      }
    }
    // Port and starboard navigation lamps are baked into every ship silhouette.
    g.fillStyle(0xff394f,0.98);g.fillCircle(25,151,5);
    g.fillStyle(0x58ffae,0.98);g.fillCircle(231,151,5);
    g.fillStyle(0xffffff,0.75);g.fillCircle(24,150,1.5);g.fillCircle(230,150,1.5);
    g.generateTexture(key, 256, 320);
    g.destroy();
  }

  preload() {
    this.load.svg("player-ship", "/assets/ships/player.svg");
    this.load.svg("enemy-light", "/assets/ships/enemy_light.svg");
    this.load.svg("enemy-interceptor", "/assets/ships/enemy_interceptor.svg");
    this.load.svg("enemy-cruiser", "/assets/ships/enemy_cruiser.svg");
    this.load.svg("enemy-boss", "/assets/ships/boss.svg");
    this.load.svg("space-background", "/assets/ships/space_bg.svg", { width: 1920, height: 1080 });
  }

  create() {
    this.palette = arenaPalette();
    const w = this.scale.width, h = this.scale.height;
    this.cameras.main.setBackgroundColor("#020711");
    this.add.tileSprite(w / 2, h / 2, w, h, "space-background").setDepth(-10);
    for (let i = 0; i < 7; i++) {
      const haze = this.add.circle(Phaser.Math.Between(0,w), Phaser.Math.Between(0,h), Phaser.Math.Between(130,260),
        i % 2 ? this.palette.cyan : this.palette.violet, 0.045).setBlendMode(Phaser.BlendModes.ADD).setDepth(-8);
      this.nebulae.push({ sprite: haze, speed: 1.5 + i * 0.6 });
    }
    for (let layer = 0; layer < 4; layer++) for (let i = 0; i < 70; i++) {
      const star = this.add.circle(Phaser.Math.Between(0,w), Phaser.Math.Between(0,h),
        Phaser.Math.FloatBetween(layer === 3 ? 1.2 : 0.35, layer === 3 ? 2.2 : 0.9),
        0xb8eaff, Phaser.Math.FloatBetween(0.2,0.85)).setDepth(-4 + layer);
      this.stars.push({ sprite: star, speed: 8 + layer * 18 });
    }
    for (let i = 0; i < 16; i++) {
      const size = Phaser.Math.Between(2, 7);
      const rock = this.add.circle(Phaser.Math.Between(0,w), Phaser.Math.Between(0,h), size,
        0x465568, Phaser.Math.FloatBetween(0.35,0.72)).setStrokeStyle(1,0x8a9aaa,0.38).setDepth(-1);
      this.asteroids.push({ sprite: rock, speed: Phaser.Math.Between(34,82) });
    }
    const hull = this.add.image(0, 0, "player-ship").setScale(0.39);
    const portLamp = this.add.circle(-38, -5, 3.5, 0xff394f, 0.95).setBlendMode(Phaser.BlendModes.ADD);
    const starboardLamp = this.add.circle(38, -5, 3.5, 0x58ffae, 0.95).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: portLamp, alpha: 0.22, yoyo: true, repeat: -1, duration: 520 });
    this.tweens.add({ targets: starboardLamp, alpha: 0.22, yoyo: true, repeat: -1, duration: 710 });
    const exhaustGlow = this.add.ellipse(0, 48, 35, 60, 0x22bfff, 0.35).setBlendMode(Phaser.BlendModes.ADD);
    const flameOuter = this.add.ellipse(0, 57, 19, 64, 0x26aaff, 0.9).setBlendMode(Phaser.BlendModes.ADD);
    const flameInner = this.add.ellipse(0, 56, 9, 43, 0xc8ffff, 0.95).setBlendMode(Phaser.BlendModes.ADD);
    this.engineFlame = flameOuter;
    this.tweens.add({ targets: [flameOuter, flameInner], scaleY: 1.35, alpha: 0.6, yoyo: true, repeat: -1, duration: 90 });
    this.pilot = this.add.container(w/2,h/2,[exhaustGlow,flameOuter,flameInner,hull,portLamp,starboardLamp]).setDepth(15);
    this.hitFlash = this.add.circle(0,0,42,0x8cecff,0.08).setStrokeStyle(3,0x8cecff,0.85).setVisible(false).setDepth(14);
    this.state.hp = maxHealth(this.upgrades.health);
    this.state.shield = 50;
    this.damageOverlay = this.add.rectangle(w / 2, h / 2, w, h, 0xff1838, 0)
      .setScrollFactor(0).setDepth(1000);
    this.keys = this.input.keyboard?.createCursorKeys();
    this.keyW=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyA=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyS=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyD=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keySpace=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyShift=this.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.joystick = this.add.circle(88,h-100,54,0x58dcff,0.06).setStrokeStyle(2,0x58dcff,0.35).setDepth(30);
    this.knob = this.add.circle(88,h-100,22,0x58dcff,0.16).setStrokeStyle(2,0x8beaff,0.8).setDepth(31);
    this.input.on("pointerdown",(p: Phaser.Input.Pointer) => {
      if (p.x > this.scale.width * 0.48) return;
      this.origin = {x:p.x,y:p.y}; this.joystick?.setPosition(p.x,p.y); this.knob?.setPosition(p.x,p.y);
    });
    this.input.on("pointermove",(p: Phaser.Input.Pointer) => {
      if (!p.isDown || !this.origin) return;
      const dx=p.x-this.origin.x, dy=p.y-this.origin.y, len=Math.max(1,Math.hypot(dx,dy));
      this.move={x:dx/Math.max(48,len),y:dy/Math.max(48,len)};
      this.knob?.setPosition(this.origin.x+(dx/len)*Math.min(len,48),this.origin.y+(dy/len)*Math.min(len,48));
    });
    this.input.on("pointerup",()=>this.resetJoystick());
    this.input.on("pointerupoutside",()=>this.resetJoystick());
  }

  private resetJoystick() {
    this.origin=undefined; this.move={x:0,y:0};
    this.knob?.setPosition(88,this.scale.height-100); this.joystick?.setPosition(88,this.scale.height-100);
  }
  setMove(x:number,y:number) { this.move={x:Phaser.Math.Clamp(x,-1,1),y:Phaser.Math.Clamp(y,-1,1)}; }
  setFiring(active:boolean) { this.firing=active; }
  setBoosting(active:boolean) { this.boosting=active; }
  activateMissile() {
    if (this.frozen || this.state.seconds-this.lastMissile < 4) return;
    const p=this.pilot; if(!p) return;
    this.lastMissile=this.state.seconds;
    const target=this.nearestEnemy();
    const angle=target ? Phaser.Math.Angle.Between(p.x,p.y,target.sprite.x,target.sprite.y) : -Math.PI/2;
    this.spawnMissile(p.x,p.y-18,angle);
    this.bridge.notice("MÍSSIL TELEGUIDADO LANÇADO","skill");
    this.synth(260,0.18);
  }
  activateBoost() {
    if (this.frozen || this.state.seconds-this.lastBoost < 3 || this.state.propellant < 18) return;
    this.lastBoost=this.state.seconds; this.invulnerableUntil=this.state.seconds+0.72; this.boosting=true;
    this.state.propellant=Math.max(0,this.state.propellant-18);
    this.cameras.main.shake(130,0.0035);
    this.bridge.notice("TURBO // ESQUIVA","skill");
  }
  private nearestEnemy() {
    const p=this.pilot;
    if(!p) return undefined;
    return this.enemies.filter(e=>e.sprite.active).toSorted((a,b)=>
      Phaser.Math.Distance.Between(p.x,p.y,a.sprite.x,a.sprite.y)-Phaser.Math.Distance.Between(p.x,p.y,b.sprite.x,b.sprite.y))[0];
  }
  synth(freq:number,duration=0.07) {
    if(this.muted) return;
    try { this.audio ??= new AudioContext(); const o=this.audio.createOscillator(),g=this.audio.createGain();
      o.type="sawtooth"; o.frequency.setValueAtTime(freq,this.audio.currentTime);
      o.frequency.exponentialRampToValueAtTime(50,this.audio.currentTime+duration);
      g.gain.setValueAtTime(0.025,this.audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001,this.audio.currentTime+duration);
      o.connect(g);g.connect(this.audio.destination);o.start();o.stop(this.audio.currentTime+duration);
    } catch { this.muted=true; }
  }

  spawn(kind:number) {
    const p=this.pilot;if(!p)return;
    const angle=Phaser.Math.FloatBetween(0,Math.PI*2),radius=Math.max(this.scale.width,this.scale.height)*0.58;
    const hp=kind===3?520+this.state.wave*55:kind===2?130+this.state.wave*14:kind===1?48+this.state.wave*7:24+this.state.wave*4;
    const x=Phaser.Math.Clamp(p.x+Math.cos(angle)*radius,35,this.scale.width-35);
    const y=Phaser.Math.Clamp(p.y+Math.sin(angle)*radius,35,this.scale.height-35);
    const faction=kind===3?3:kind===2?2:kind===1?1:0;
    const key=kind===3?"enemy-boss":kind===2?"enemy-cruiser":kind===1?"enemy-interceptor":"enemy-light";
    const scale=kind===3?0.88:kind===2?0.53:kind===1?0.31:0.25;
    const image=this.add.image(0,0,key).setScale(scale).setRotation(Math.PI);
    const aura=this.add.circle(0,0,kind===3?112:kind===2?72:42,kind===3?0xffbd59:0xff526d,0.045)
      .setStrokeStyle(kind===3?3:1.5,kind===3?0xffbd59:0xff526d,0.45).setBlendMode(Phaser.BlendModes.ADD);
    const sprite=this.add.container(x,y,[aura,image]).setDepth(7);
    const bar=this.add.graphics(); sprite.add(bar);
    const enemy={sprite,hp,max:hp,kind,shot:0,bar};
    this.drawEnemyBar(enemy);
    this.enemies.push(enemy);
  }
  private drawEnemyBar(e:Enemy) {
    e.bar.clear();
    if(e.kind<2)return;
    const width=e.kind===3?150:76, y=e.kind===3?-155:-91;
    e.bar.fillStyle(0x07111e,0.92);e.bar.fillRoundedRect(-width/2,y,width,7,3);
    e.bar.fillStyle(e.kind===3?0xffbd59:0xff6478,0.98);
    e.bar.fillRoundedRect(-width/2,y,width*Phaser.Math.Clamp(e.hp/e.max,0,1),7,3);
    e.bar.lineStyle(1,0xd8f6ff,0.55);e.bar.strokeRoundedRect(-width/2,y,width,7,3);
  }
  shoot(x:number,y:number,angle:number,hostile:boolean,damage:number,missile=false) {
    const color=hostile?0xff536c:missile?0xffb64e:0x57eaff;
    const sprite=this.add.container(x,y);
    const glow=this.add.ellipse(0,0,missile?42:34,missile?15:8,color,0.3).setBlendMode(Phaser.BlendModes.ADD);
    const core=this.add.rectangle(0,0,missile?22:28,missile?6:2.8,0xf2ffff,0.98);
    sprite.add([glow,core]);sprite.setRotation(angle).setDepth(12);
    const speed=hostile?205:missile?310:760;
    this.shots.push({sprite,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,hostile,damage,missile});
  }
  private spawnMissile(x:number,y:number,angle:number) {
    const sprite=this.add.container(x,y);
    const body=this.add.rectangle(0,0,9,23,0xd7e2ed,1).setStrokeStyle(1,0x263d55);
    const tip=this.add.triangle(0,-14,0,-9,6,7,-6,7,0xffbd59,1);
    const trail=this.add.circle(0,15,5,0xffa34a,0.65).setBlendMode(Phaser.BlendModes.ADD);
    sprite.add([trail,body,tip]);sprite.setRotation(angle+Math.PI/2).setDepth(13);
    this.shots.push({sprite,vx:Math.cos(angle)*310,vy:Math.sin(angle)*310,hostile:false,damage:85,missile:true});
  }
  private impact(x:number,y:number,color:number,large=false) {
    const ring=this.add.circle(x,y,5,color,0.02).setStrokeStyle(large?5:2,color,0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(18);
    this.tweens.add({targets:ring,radius:large?145:52,alpha:0,duration:large?650:320,onComplete:()=>ring.destroy()});
    for(let i=0;i<(large?34:13);i++){
      const a=Phaser.Math.FloatBetween(0,Math.PI*2),d=Phaser.Math.Between(large?45:20,large?180:76);
      const shard=this.add.rectangle(x,y,Phaser.Math.Between(2,6),Phaser.Math.Between(4,13),
        i%3===0?0xffc06b:color,0.98).setDepth(17);
      this.tweens.add({targets:shard,x:x+Math.cos(a)*d,y:y+Math.sin(a)*d,angle:Phaser.Math.Between(-360,360),
        alpha:0,scale:0.1,duration:Phaser.Math.Between(260,720),onComplete:()=>shard.destroy()});
    }
    for(let i=0;i<(large?22:9);i++){
      const spark=this.add.circle(x,y,Phaser.Math.FloatBetween(large?2:1,large?7:3),i%2===0?0xff8b3d:0xffffff,1).setBlendMode(Phaser.BlendModes.ADD);
      const a=Phaser.Math.FloatBetween(0,Math.PI*2),d=Phaser.Math.Between(24,large?110:54);
      this.tweens.add({targets:spark,x:x+Math.cos(a)*d,y:y+Math.sin(a)*d,alpha:0,scale:0.1,duration:300,onComplete:()=>spark.destroy()});
    }
    this.cameras.main.shake(large?260:95,large?0.009:0.0025);
  }
  private takeDamage(amount: number) {
    if (this.destroying || this.state.seconds < this.invulnerableUntil) return;
    let remaining = amount;
    const absorbed = Math.min(this.state.shield, remaining);
    this.state.shield = Math.max(0, this.state.shield - absorbed);
    remaining -= absorbed;
    if (remaining > 0) this.state.hp = Math.max(0, this.state.hp - remaining);
    this.lastHit = this.state.seconds;
    this.invulnerableUntil = this.state.seconds + 1.5;
    if (this.damageOverlay) {
      this.damageOverlay.setAlpha(0.24);
      this.tweens.killTweensOf(this.damageOverlay);
      this.tweens.add({ targets: this.damageOverlay, alpha: 0, duration: 420, ease: "Sine.easeOut" });
    }
    this.hitFlash?.setVisible(true).setAlpha(0.9).setScale(1.25);
    this.tweens.add({ targets: this.hitFlash, alpha: 0.18, scale: 1, duration: 1500, ease: "Sine.easeOut" });
    this.cameras.main.shake(120, 0.003);
    this.synth(115, 0.16);
    if (this.state.hp <= 0) this.beginPlayerDestruction();
  }

  private beginPlayerDestruction() {
    if (this.destroying || !this.pilot) return;
    this.destroying = true;
    this.frozen = true;
    const p = this.pilot;
    const x = p.x;
    const y = p.y;
    this.cameras.main.shake(420, 0.012);
    const flash = this.add.circle(x, y, 12, 0xffffff, 0.95).setDepth(30)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: flash, radius: 115, alpha: 0, duration: 520, onComplete: () => flash.destroy() });
    for (let i = 0; i < 34; i += 1) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const distance = Phaser.Math.Between(55, 190);
      const fragment = this.add.rectangle(x, y, Phaser.Math.Between(3, 10), Phaser.Math.Between(8, 22),
        i % 3 === 0 ? 0xffb45e : 0x9eafbf, 1).setDepth(28);
      this.tweens.add({
        targets: fragment, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance,
        angle: Phaser.Math.Between(-540, 540), alpha: 0, scale: 0.15,
        duration: Phaser.Math.Between(650, 1150), ease: "Cubic.easeOut",
        onComplete: () => fragment.destroy()
      });
    }
    for (let i = 0; i < 26; i += 1) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const distance = Phaser.Math.Between(35, 145);
      const particle = this.add.circle(x, y, Phaser.Math.Between(2, 6),
        i % 2 === 0 ? 0xff7a3d : 0xc2c8ce, 0.82).setDepth(27);
      this.tweens.add({
        targets: particle, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance - 35,
        alpha: 0, scale: 2.4, duration: Phaser.Math.Between(700, 1200),
        onComplete: () => particle.destroy()
      });
    }
    p.setAlpha(0.35);
    this.time.delayedCall(1200, () => {
      p.destroy();
      this.pilot = undefined;
      this.bridge.stats({ ...this.state });
      this.bridge.death();
    });
  }

  damageEnemy(e:Enemy,damage:number,critical=false) {
    e.hp-=damage;this.drawEnemyBar(e);
    if(critical)this.bridge.notice("ACERTO CRÍTICO!","critical");
    if(e.hp>0)return;
    const x=e.sprite.x,y=e.sprite.y;
    this.impact(x,y,e.kind===3?0xffbd59:e.kind===2?0xff6478:0x62dfff,e.kind===3);
    e.sprite.destroy();this.state.kills++;
    this.state.coins+=Math.ceil((e.kind===3?100:2)*(1+this.upgrades.coins*0.1));
    this.gems.push(this.add.circle(x,y,5,0x6affcf).setStrokeStyle(2,0xc7fff0,0.7));
    if(this.state.seconds-this.lastKill<3)this.combo++;else this.combo=1;
    this.lastKill=this.state.seconds;
    if(this.combo>=3)this.bridge.notice("COMBO x"+this.combo+" // DESTRUIÇÃO","combo");
    else this.bridge.notice(e.kind===3?"DESTRUIDOR ELIMINADO":"ALVO DESTRUÍDO","kill");
    this.synth(e.kind===3?120:185,0.12);
    if(e.kind===3){this.state.boss=0;this.frozen=true;this.bridge.chest();}
  }

  apply(id:string) {
    this.bonuses[id]=(this.bonuses[id]??0)+1;
    if(id==="shield"&&!this.shieldVisual)this.shieldVisual=this.add.circle(0,0,65,0x58dcff,0.04).setStrokeStyle(2,0x58dcff,0.3);
    if(id==="orbital"&&!this.droneVisual){const glow=this.add.circle(0,0,14,0x6affcf,0.1).setStrokeStyle(1,0x6affcf,0.4);
      const core=this.add.ellipse(0,0,12,22,0xc6ffff,0.95);this.droneVisual=this.add.container(0,0,[glow,core]);}
    this.state.hp=Math.min(maxHealth(this.upgrades.health),this.state.hp+15);
    this.state.shield=Math.min(50,this.state.shield+15);this.frozen=false;
  }
  revive() {
    this.state.hp=maxHealth(this.upgrades.health);this.state.shield=50;this.bonuses.double=(this.bonuses.double??0)+2;
    this.lastHit=this.state.seconds+3;this.enemies.forEach(e=>e.sprite.destroy());this.enemies=[];this.frozen=false;
  }

  override update(_time:number,delta:number) {
    if(this.frozen||!this.pilot)return;
    const dt=Math.min(delta/1000,0.1),p=this.pilot,s=this.state;
    s.seconds+=dt;s.wave=waveAt(s.seconds);
    if (s.seconds - this.lastHit >= 3) s.shield = Math.min(50, s.shield + 12 * dt);
    this.shieldVisual?.setPosition(p.x,p.y);this.hitFlash?.setPosition(p.x,p.y);
    this.hitFlash?.setVisible(s.seconds-this.lastHit<0.18);
    const background = this.children.list.find((child) => child instanceof Phaser.GameObjects.TileSprite) as Phaser.GameObjects.TileSprite | undefined;
    if (background) background.tilePositionY += 7 * dt;
    for(const star of this.stars){star.sprite.y+=star.speed*dt;if(star.sprite.y>this.scale.height+3){star.sprite.y=-3;star.sprite.x=Phaser.Math.Between(0,this.scale.width);}}
    for(const rock of this.asteroids){rock.sprite.y+=rock.speed*dt;if(rock.sprite.y>this.scale.height+12){rock.sprite.y=-12;rock.sprite.x=Phaser.Math.Between(0,this.scale.width);}}
    for(const haze of this.nebulae){haze.sprite.x+=haze.speed*dt;if(haze.sprite.x>this.scale.width+270)haze.sprite.x=-270;}
    this.droneVisual?.setPosition(p.x+Math.cos(s.seconds*2)*75,p.y+Math.sin(s.seconds*2)*75).setRotation(s.seconds*2);
    const x=Phaser.Math.Clamp(this.move.x+(this.keys?.right.isDown||this.keyD?.isDown?1:0)-(this.keys?.left.isDown||this.keyA?.isDown?1:0),-1,1);
    const y=Phaser.Math.Clamp(this.move.y+(this.keys?.down.isDown||this.keyS?.isDown?1:0)-(this.keys?.up.isDown||this.keyW?.isDown?1:0),-1,1);
    const boost=this.boosting||!!this.keyShift?.isDown;
    const speed=(boost?330:190)+this.upgrades.speed*14;
    const targetX = x * speed;
    const targetY = y * speed;
    const response = 1 - Math.exp(-7.5 * dt);
    this.velocity.x += (targetX - this.velocity.x) * response;
    this.velocity.y += (targetY - this.velocity.y) * response;
    p.x=Phaser.Math.Clamp(p.x+this.velocity.x*dt,35,this.scale.width-35);
    p.y=Phaser.Math.Clamp(p.y+this.velocity.y*dt,35,this.scale.height-35);
    const targetRoll = Phaser.Math.Clamp(-this.velocity.x / Math.max(speed, 1) * 0.42, -0.48, 0.48);
    p.rotation = Phaser.Math.Linear(p.rotation, targetRoll, Math.min(1, dt * 8));
    s.propellant=Phaser.Math.Clamp(s.propellant+(Math.hypot(x,y)>0.12?-20:15)*dt,0,100);
    this.engineFlame?.setScale(1,boost?1.65:1+Math.hypot(x,y)*0.35);
    if(s.seconds-this.lastSpawn>Math.max(0.32,1.05-s.wave*0.055)){this.spawn(Phaser.Math.Between(0,Math.min(2,Math.floor(s.wave/2))));this.lastSpawn=s.seconds;}
    if(Math.floor(s.seconds/BOSS_INTERVAL)>this.lastBoss){this.lastBoss=Math.floor(s.seconds/BOSS_INTERVAL);this.spawn(3);}
    if(this.firing||this.keySpace?.isDown){
      if(s.seconds-this.lastFire>0.16/(1+this.upgrades.fire*0.1)){
        const angle=-Math.PI/2+p.rotation,spread=0.105;
        const critical=Math.random()<(this.bonuses.critical??0)*0.25;
        const damage=13*(1+(this.bonuses.plasma??0)*0.4)*(critical?2:1);
        for(const side of [-1,1])this.shoot(p.x+Math.cos(angle+Math.PI/2)*side*15,p.y+Math.sin(angle+Math.PI/2)*side*15,angle+side*spread,false,damage);
        if(critical)this.bridge.notice("DISPARO CRÍTICO!","critical");
        this.lastFire=s.seconds;this.synth(660,0.045);
      }
    }
    for(const e of this.enemies){
      if(!e.sprite.active)continue;
      const dist=Phaser.Math.Distance.Between(p.x,p.y,e.sprite.x,e.sprite.y);
      const a=Phaser.Math.Angle.Between(e.sprite.x,e.sprite.y,p.x,p.y);
      const speed=e.kind===0?112:e.kind===1?88:e.kind===2?37:26;
      e.sprite.x+=Math.cos(a)*speed*dt;e.sprite.y+=Math.sin(a)*speed*dt;
      e.sprite.rotation=Phaser.Math.Angle.RotateTo(e.sprite.rotation,a+Math.PI,dt*1.8);
      if((e.kind>=2)&&s.seconds-e.shot>(e.kind===3?1.1:1.8)){
        const count=e.kind===3?10:3;
        for(let i=0;i<count;i++)this.shoot(e.sprite.x,e.sprite.y,a+(i-(count-1)/2)*(e.kind===3?0.19:0.16),true, e.kind===3?13:9);
        e.shot=s.seconds;
      }
      if(dist<(e.kind===3?94:34)&&s.seconds-this.lastHit>1.5&&s.seconds>this.invulnerableUntil){
        this.takeDamage(e.kind===3?12:6);
        this.impact(p.x,p.y,0xff6178);
      }
      if((this.bonuses.shield??0)>0&&dist<65){e.sprite.x-=Math.cos(a)*120*dt;e.sprite.y-=Math.sin(a)*120*dt;this.damageEnemy(e,8*dt);}
      if(e.sprite.active&&(this.bonuses.orbital??0)>0&&dist<100)this.damageEnemy(e,18*dt);
      if(e.kind===3)s.boss=Math.max(0,e.hp/e.max);
    }
    for(const shot of this.shots){
      if(shot.missile&&!shot.hostile){
        const target=this.nearestEnemy();
        if(target){const desired=Phaser.Math.Angle.Between(shot.sprite.x,shot.sprite.y,target.sprite.x,target.sprite.y);
          const current=Math.atan2(shot.vy,shot.vx),turn=Phaser.Math.Angle.RotateTo(current,desired,dt*2.8);
          shot.vx=Math.cos(turn)*330;shot.vy=Math.sin(turn)*330;
          if(Math.random()<0.65){const smoke=this.add.circle(shot.sprite.x,shot.sprite.y,Phaser.Math.Between(2,5),0x8797a6,0.22).setDepth(4);
            this.tweens.add({targets:smoke,alpha:0,scale:1.8,duration:430,onComplete:()=>smoke.destroy()});}
        }
      }
      shot.sprite.x+=shot.vx*dt;shot.sprite.y+=shot.vy*dt;
      if(shot.hostile){
        if(Phaser.Math.Distance.Between(p.x,p.y,shot.sprite.x,shot.sprite.y)<20&&s.seconds>this.invulnerableUntil&&s.seconds-this.lastHit>1.5){
          this.takeDamage(shot.damage);shot.sprite.destroy();this.impact(p.x,p.y,0xff6478);
        }
      }else{
        for(const e of this.enemies){
          if(e.sprite.active&&shot.sprite.active&&Phaser.Math.Distance.Between(e.sprite.x,e.sprite.y,shot.sprite.x,shot.sprite.y)<(e.kind===3?75:e.kind===2?46:25)){
            this.damageEnemy(e,shot.damage,shot.damage>20);if(shot.missile)this.impact(shot.sprite.x,shot.sprite.y,0xffbd59,true);shot.sprite.destroy();break;
          }
        }
      }
      if(shot.sprite.active&&(shot.sprite.x<-30||shot.sprite.y<-30||shot.sprite.x>this.scale.width+30||shot.sprite.y>this.scale.height+30))shot.sprite.destroy();
    }
    for(const gem of this.gems){if(!gem.active)continue;const d=Phaser.Math.Distance.Between(p.x,p.y,gem.x,gem.y);
      if(d<65*(1+(this.bonuses.magnet??0)*0.6)){gem.x+=(p.x-gem.x)*dt*8;gem.y+=(p.y-gem.y)*dt*8;}
      if(d<19){gem.destroy();s.xp+=1/(5+s.level*2);this.synth(1000);if(s.xp>=1){s.xp=0;s.level++;this.frozen=true;this.bridge.level();}}
    }
    this.enemies=this.enemies.filter(e=>e.sprite.active);this.shots=this.shots.filter(shot=>shot.sprite.active);this.gems=this.gems.filter(gem=>gem.active);
    if(s.hp<=0&&!this.destroying){s.hp=0;this.beginPlayerDestruction();}
    if(s.seconds-this.emitted>0.1){this.bridge.stats({...s});this.emitted=s.seconds;}
  }
}
export function startArena(parent:HTMLElement,bridge:GameBridge,upgrades:Upgrades,muted:boolean){
  const scene=new Arena(bridge,upgrades,muted);
  const game=new Phaser.Game({type:Phaser.AUTO,parent,width:parent.clientWidth,height:parent.clientHeight,scene,
    transparent:false,scale:{mode:Phaser.Scale.RESIZE,autoCenter:Phaser.Scale.CENTER_BOTH},audio:{noAudio:true}});
  return {game,scene};
}
