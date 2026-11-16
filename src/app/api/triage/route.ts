import { NextRequest } from 'next/server';
import { triagePhoto } from '@/lib/claude';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { base64 } = body as { base64: string };

    if (!base64) {
      return Response.json({ questions: [] });
    }

    const result = await triagePhoto(base64);
    return Response.json(result);
  } catch (err) {
    console.error('[triage]', err);
    return Response.json({ questions: [] });
  }
}
