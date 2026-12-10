export type Upgrades = { health: number; fire: number; speed: number; coins: number };
export const initialUpgrades: Upgrades = { health: 0, fire: 0, speed: 0, coins: 0 };
export const BOSS_INTERVAL = 180;
export const upgradeCost = (level: number) => 100 * (level + 1);
export const waveAt = (seconds: number) => Math.floor(seconds / 20) + 1;
export const maxHealth = (level: number) => 100 + level * 20;
export const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
export const enhancements = [
  { id: "double", name: "Laser duplo", detail: "+1 laser por disparo", icon: "zap" },
  { id: "orbital", name: "Drone orbital", detail: "Um aliado protege sua órbita", icon: "orbit" },
  { id: "shield", name: "Escudo elétrico", detail: "Repele inimigos próximos", icon: "shield" },
  { id: "magnet", name: "Ímã de gemas", detail: "+60% de alcance de coleta", icon: "gem" },
  { id: "plasma", name: "Canhão de plasma", detail: "+40% de dano", icon: "target" },
  {
    id: "critical",
    name: "Sobrecarga crítica",
    detail: "+25% de chance de dano duplo",
    icon: "sparkles",
  },
];
export type RunStats = {
  seconds: number;
  wave: number;
  coins: number;
  kills: number;
  level: number;
  hp: number;
  shield: number;
  xp: number;
  boss: number;
  propellant: number;
};
export const emptyStats: RunStats = {
  seconds: 0,
  wave: 1,
  coins: 0,
  kills: 0,
  level: 1,
  hp: 100,
  shield: 50,
  xp: 0,
  boss: 0,
  propellant: 100,
};
