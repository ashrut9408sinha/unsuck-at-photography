import Redis from 'ioredis';
import { BattleState } from '@/types';

const BATTLE_TTL = 60 * 60 * 24 * 30; // 30 days

let _client: Redis | null = null;

function getClient(): Redis {
  if (!_client) {
    _client = new Redis((process.env.REDIS_URL || process.env.KV_URL)!);
    _client.on('error', (err) => console.error('[battle-redis]', err));
  }
  return _client;
}

export async function createBattle(state: BattleState): Promise<void> {
  await getClient().setex(`battle:${state.id}`, BATTLE_TTL, JSON.stringify(state));
}

export async function getBattle(id: string): Promise<BattleState | null> {
  const raw = await getClient().get(`battle:${id}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BattleState;
  } catch {
    return null;
  }
}

export async function updateBattle(id: string, patch: Partial<BattleState>): Promise<void> {
  const existing = await getBattle(id);
  if (!existing) throw new Error(`Battle ${id} not found`);
  await getClient().setex(`battle:${id}`, BATTLE_TTL, JSON.stringify({ ...existing, ...patch }));
}
