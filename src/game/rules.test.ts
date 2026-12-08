import { describe, expect, it } from "vitest";
import { BOSS_INTERVAL, waveAt, maxHealth, upgradeCost } from "./rules";
describe("survivor rules", () => {
  it("spawns a boss every three minutes", () => expect(BOSS_INTERVAL).toBe(180));
  it("increases waves over time", () => expect(waveAt(60)).toBe(4));
  it("permanent health improves maximum life", () => expect(maxHealth(2)).toBe(140));
  it("hangar upgrade costs grow per level", () => expect(upgradeCost(2)).toBe(300));
});
