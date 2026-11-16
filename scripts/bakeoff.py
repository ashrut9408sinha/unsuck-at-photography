#!/usr/bin/env python3
"""Roast model bake-off: times the fast call (roast line + questions) and the deep call
(score + fixes + skills) on real photos across Gemini models, with token-based cost.

usage: GOOGLE_API_KEY=... python3 scripts/bakeoff.py photo1.jpg [photo2.jpg ...] > bakeoff.json
"""
import base64, json, os, sys, time, urllib.request, urllib.error

KEY = os.environ['GOOGLE_API_KEY']
INR = 88.0  # assumed USD→INR for estimates

# USD per 1M tokens (input, output incl. thinking), from the AI Studio pricing page, Nov 2026
PRICE = {
    'gemini-3.1-pro-preview': (2.00, 12.00),
    'gemini-4-hydrogen': (1.50, 7.50),
    'gemini-4-argon': (2.00, 10.00),
    'gemini-3.8-flash': (0.75, 3.75),
    'gemini-3.5-flash-lite': (0.30, 2.50),
    'gemini-3.1-flash-lite': (0.25, 1.50),
}

FRIEND = ("PERSONA — Photo Friend: You are the friend who happens to shoot well. Warm, funny, specific, never mean. "
          "You joke about what you see but never sneer. Never corporate, never a textbook.")

FAST = FRIEND + """

You see one photo. Return ONLY JSON:
{
  "roastLine": <ONE sentence, under 25 words: funny and kind, names a specific thing visible in THIS photo>,
  "questions": [
    {"text": <a short question about what they were going for, about a specific thing in the photo>, "options": [<2-3 short tap answers>]}
  ]
}
Ask 1 or 2 questions, only where the answer would change the verdict (was the blur, crop, darkness or subject intentional?)."""

DEEP = FRIEND + """

Critique one photo. Return ONLY JSON, plain text, no markdown:
{
  "score": <integer 1-10, absolute quality>,
  "fixes": [
    {"observation": <ONE sentence starting "The" or "Your", naming a SPECIFIC visible element>, "fix": <ONE sentence, a physical action about that element>},
    {"observation": ..., "fix": ...},
    {"observation": ..., "fix": ...}
  ],
  "skills": {"composition": <1-10>, "exposure": <1-10>, "color": <1-10>, "sharpness": <1-10>, "creativity": <1-10>}
}
Most important fix first. Never generic ("improve composition", "better light")."""


def thinking(model):
    if model.startswith('gemini-2.5'):
        return {'thinkingBudget': 0}
    return {'thinkingLevel': 'low'}


def call(model, system, b64):
    body = {
        'systemInstruction': {'parts': [{'text': system}]},
        'contents': [{'parts': [{'inlineData': {'mimeType': 'image/jpeg', 'data': b64}}, {'text': 'Return the JSON.'}]}],
        'generationConfig': {'responseMimeType': 'application/json', 'thinkingConfig': thinking(model)},
    }
    req = urllib.request.Request(
        f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
        data=json.dumps(body).encode(), headers={'x-goog-api-key': KEY, 'Content-Type': 'application/json'})
    t = time.time()
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            d = json.load(r)
    except urllib.error.HTTPError as e:
        return {'model': model, 'error': f'{e.code} {e.read()[:200].decode(errors="ignore")}', 'ms': int((time.time() - t) * 1000)}
    ms = int((time.time() - t) * 1000)
    u = d.get('usageMetadata', {})
    tin, tout, tthink = u.get('promptTokenCount', 0), u.get('candidatesTokenCount', 0), u.get('thoughtsTokenCount', 0)
    pin, pout = PRICE.get(model, (0, 0))
    usd = tin / 1e6 * pin + (tout + tthink) / 1e6 * pout
    text = ''.join(p.get('text', '') for p in d['candidates'][0]['content']['parts'] if not p.get('thought'))
    try:
        out = json.loads(text)
    except Exception:
        out = {'raw': text[:300]}
    return {'model': model, 'version': d.get('modelVersion'), 'ms': ms, 'in': tin, 'out': tout, 'thinking': tthink,
            'inr': round(usd * INR, 3), 'result': out}


FAST_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
DEEP_MODELS = ['gemini-3.1-pro-preview', 'gemini-4-hydrogen', 'gemini-4-argon', 'gemini-3.8-flash']

if __name__ == '__main__':
    runs = []
    for path in sys.argv[1:]:
        b64 = base64.b64encode(open(path, 'rb').read()).decode()
        for role, models, system in (('fast', FAST_MODELS, FAST), ('deep', DEEP_MODELS, DEEP)):
            for m in models:
                r = call(m, system, b64)
                r.update(role=role, photo=os.path.basename(path))
                runs.append(r)
                print(f"{role:4} {m:24} {r.get('ms', 0):6}ms  ₹{r.get('inr', 0):<6} think={r.get('thinking', '-')} {r.get('error', '')}", file=sys.stderr)
    json.dump(runs, sys.stdout, indent=1, ensure_ascii=False)
    print(f"\nTOTAL ₹{sum(r.get('inr', 0) for r in runs):.2f} over {len(runs)} calls", file=sys.stderr)
