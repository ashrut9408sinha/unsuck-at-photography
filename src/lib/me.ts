import { BattleMetric } from '@/types';

// Small per-device memory: who you are, which battles you're in, and the shot you just picked.

const NAME_KEY = 'unsuck_name';
const BATTLES_KEY = 'unsuck_battles';
const MAX_BATTLES = 20;

export function getName(): string {
  try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; }
}

export function setName(name: string) {
  try { localStorage.setItem(NAME_KEY, name.slice(0, 24)); } catch { /* ignore */ }
}

// A = you started it, B = you answered it. Anyone else opening a battle link is a spectator.
export interface MyBattle {
  id: string;
  role: 'A' | 'B';
  metric: BattleMetric;
  createdAt: number;
}

export function getMyBattles(): MyBattle[] {
  try {
    const raw = localStorage.getItem(BATTLES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeMyBattles(list: MyBattle[]) {
  try { localStorage.setItem(BATTLES_KEY, JSON.stringify(list.slice(0, MAX_BATTLES))); } catch { /* ignore */ }
}

export function addMyBattle(b: MyBattle) {
  writeMyBattles([b, ...getMyBattles().filter(x => x.id !== b.id)]);
}

export function forgetMyBattle(id: string) {
  writeMyBattles(getMyBattles().filter(x => x.id !== id));
}

export function myRoleIn(id: string): 'A' | 'B' | null {
  return getMyBattles().find(b => b.id === id)?.role ?? null;
}

// The picked photo, handed to one destination without a reload. Gone on refresh, so callers need a fallback.
type Handoff = 'roast' | 'pick' | 'battle';
let pending: { file: File; to: Handoff; battleId?: string } | null = null;

export function setPendingShot(file: File, to: Handoff, battleId?: string) {
  pending = { file, to, battleId };
}

export function takePendingShot(to: Handoff): File | null {
  if (!pending || pending.to !== to) return null;
  const f = pending.file;
  pending = null;
  return f;
}

// The battle page keeps the original (full-size) shot around for "While you wait: roast it"
export function peekPendingShot(battleId: string): File | null {
  return pending?.to === 'battle' && pending.battleId === battleId ? pending.file : null;
}
