import { NextRequest, NextResponse } from 'next/server';
import { createBattle, getBattle, updateBattle } from '@/lib/battleStore';
import { judgeBattle, isQuotaError } from '@/lib/claude';
import { BattleState, BattleMetric, PersonaId } from '@/types';

export const maxDuration = 60;

// Names are shown to the other player — keep them short and plain
function cleanName(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const n = v.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  return n || undefined;
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

  // Serve raw image bytes — ?id=xxx&slot=A or B
  const slot = req.nextUrl.searchParams.get('slot') as 'A' | 'B' | null;
  if (slot === 'A' || slot === 'B') {
    try {
      const battle = await getBattle(id);
      const base64 = slot === 'A' ? battle?.photoABase64 : battle?.photoBBase64;
      if (!base64) return new NextResponse(null, { status: 404 });
      const buffer = Buffer.from(base64, 'base64');
      return new NextResponse(buffer, {
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'public, max-age=86400, immutable',
        },
      });
    } catch (err) {
      console.error('[battle image]', err);
      return new NextResponse(null, { status: 500 });
    }
  }

  // Return battle state (no base64 fields)
  try {
    const battle = await getBattle(id);
    if (!battle) return NextResponse.json({ error: 'Battle not found' }, { status: 404 });
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { photoABase64: _a, photoBBase64: _b, ...safe } = battle;
    return NextResponse.json(safe);
  } catch (err) {
    console.error('[battle GET]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (body.action === 'create') {
      const { base64, metric, persona, sessionId, name } = body as {
        base64: string;
        metric: BattleMetric;
        persona: PersonaId;
        sessionId: string;
        name?: string;
      };

      if (!base64 || !metric || !persona) {
        return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
      }

      // The phone may pick the id itself, so swipe-to-challenge can share the link before this request finishes
      const wanted = typeof body.id === 'string' && /^[a-f0-9]{8}$/.test(body.id) ? body.id : null;
      if (wanted && await getBattle(wanted)) return NextResponse.json({ error: 'Id taken' }, { status: 409 });
      const id = wanted ?? crypto.randomUUID().replace(/-/g, '').substring(0, 8);

      const state: BattleState = {
        id,
        photoAUrl: `/api/battle?id=${id}&slot=A`,
        photoABase64: base64,
        photoASessionId: sessionId ?? 'anon',
        ownerName: cleanName(name),
        metric,
        persona,
        createdAt: Date.now(),
      };
      await createBattle(state);
      return NextResponse.json({ id });
    }

    // Compare: one person, two shots, judged now — nothing stored
    if (body.action === 'compare') {
      const { base64A, base64B, metric, persona } = body as {
        base64A: string;
        base64B: string;
        metric: BattleMetric;
        persona: PersonaId;
      };

      if (!base64A || !base64B || !metric || !persona) {
        return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
      }

      const verdict = await judgeBattle(base64A, base64B, metric, persona, 'compare');
      return NextResponse.json({ verdict });
    }

    if (body.action === 'respond') {
      const { id, base64, sessionId, name } = body as {
        id: string;
        base64: string;
        sessionId: string;
        name?: string;
      };
      const opponentName = cleanName(name);

      if (!id || !base64) {
        return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
      }

      const battle = await getBattle(id);
      if (!battle) return NextResponse.json({ error: 'Battle not found' }, { status: 404 });
      if (battle.verdictJson) return NextResponse.json({ error: 'Battle already resolved' }, { status: 409 });
      if (battle.photoBUrl) return NextResponse.json({ error: 'Opponent already submitted' }, { status: 409 });

      const verdict = await judgeBattle(battle.photoABase64, base64, battle.metric, battle.persona, 'battle', {
        a: battle.ownerName,
        b: opponentName,
      });

      await updateBattle(id, {
        photoBUrl: `/api/battle?id=${id}&slot=B`,
        photoBBase64: base64,
        photoBSessionId: sessionId ?? 'anon',
        opponentName,
        verdictJson: JSON.stringify(verdict),
        resolvedAt: Date.now(),
      });

      return NextResponse.json({ verdict });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('[battle POST]', err);
    if (isQuotaError(err)) {
      return NextResponse.json({ error: 'The judge is out of shots for today. Try again in a few hours.' }, { status: 503 });
    }
    return NextResponse.json({ error: 'The judge tripped up. Try again.' }, { status: 500 });
  }
}
