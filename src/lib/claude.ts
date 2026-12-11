import { GoogleGenerativeAI, Part, GenerationConfig, UsageMetadata } from '@google/generative-ai';
import { ImageAnalysis, PatternReport, ExifData, ColorInfo, BrightnessZone, Intent, PersonaId, TriageResult, TriageQuestion, BattleMetric, BattleVerdict, MatchMode, SkillScores } from '@/types';
import { getPersona } from '@/lib/personas';
import { PHOTO_CONCEPTS, CONCEPTS, canonicalConcept } from '@/lib/photoConcepts';
import { logCall } from '@/lib/telemetry';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY!);

// The full photo critique gets the strongest model (needs a billed key — Pro has no free tier).
// Battle/compare judging stays on Flash so verdicts come back fast.
const CRITIQUE_MODEL = process.env.CRITIQUE_MODEL || 'gemini-3.1-pro-preview';
const JUDGE_MODEL = process.env.JUDGE_MODEL || 'gemini-2.5-flash';
const PATTERNS_MODEL = 'gemini-2.5-flash';
const TRIAGE_MODEL = 'gemini-2.5-flash';
// The new roast: a fast model writes the line while a deep model writes the fixes (bake-off, Nov 17)
const ROAST_FAST_MODEL = process.env.ROAST_FAST_MODEL || 'gemini-3.5-flash-lite';
const ROAST_DEEP_MODEL = process.env.ROAST_DEEP_MODEL || 'gemini-4-argon';
// Backup for the slow tail: if the critique hasn't answered in HEDGE_MS, the same request also goes here; first answer wins
const ROAST_DEEP_BACKUP = process.env.ROAST_DEEP_BACKUP || 'gemini-3.1-pro-preview';
const HEDGE_MS = Number(process.env.ROAST_HEDGE_MS) || 12000;

function describeBrightnessZones(zones: BrightnessZone[]): string {
  if (!zones.length) return '';
  const blown = zones.filter(z => z.label === 'blown').map(z => z.zone);
  const dark = zones.filter(z => z.label === 'dark').map(z => z.zone);
  const parts: string[] = [];
  if (blown.length) parts.push(`Clipped/blown zones: ${blown.join(', ')}`);
  if (dark.length) parts.push(`Dark/underexposed zones: ${dark.join(', ')}`);
  return parts.length ? parts.join('. ') + '.' : 'Exposure is fairly even across the frame.';
}

function normalizeImprovements(raw: unknown[]): Array<{ observation: string; fix: string }> {
  return raw.map(item => {
    if (typeof item === 'string') {
      const parts = item.split(' — ');
      return parts.length >= 2
        ? { observation: parts[0], fix: parts.slice(1).join(' — ') }
        : { observation: 'Issue detected', fix: item };
    }
    if (item && typeof item === 'object' && 'observation' in item && 'fix' in item)
      return item as { observation: string; fix: string };
    return { observation: 'Issue detected', fix: String(item) };
  });
}

function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = 'message' in err && typeof err.message === 'string' ? err.message.toLowerCase() : '';
  const status = 'status' in err && typeof err.status === 'number' ? err.status : undefined;
  if (status !== undefined) return status === 429 || status >= 500;
  return /\b(429|5\d\d|timeout|timed out|network|fetch failed|econnreset|etimedout)\b/.test(msg);
}

// Daily/minute quota on the Gemini key — retrying won't help, tell the user instead
export function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const status = 'status' in err ? err.status : undefined;
  const msg = 'message' in err && typeof err.message === 'string' ? err.message.toLowerCase() : '';
  // 429 = rate/daily quota; 402 = AI Studio prepaid credits ran out
  return status === 429 || status === 402 || msg.includes('quota') || msg.includes('prepayment') || /\b402\b/.test(msg);
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || !isRetryableError(err) || isQuotaError(err)) throw err;
      const delay = 500 * Math.pow(2, attempt);
      await new Promise(r => setTimeout(r, delay));
      attempt++;
    }
  }
}

type Thinking = 'off' | 'low';

// 2.5 models take a thinking token budget (0 = off); Gemini 3 takes a level and can't go fully off
function thinkingConfig(model: string, thinking: Thinking) {
  return model.startsWith('gemini-2.5')
    ? { thinkingBudget: thinking === 'off' ? 0 : 1024 }
    : { thinkingLevel: 'low' };
}

// Every Gemini call goes through here: JSON output, a per-job thinking level, and a timing log
// ([ai] label model ms + token counts) so we can see where the wait goes.
async function generate(
  label: string,
  modelName: string,
  systemInstruction: string,
  thinking: Thinking,
  content: string | Part[],
  retries = 2,
  temperature?: number
): Promise<string> {
  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction,
    // The old SDK doesn't type thinkingConfig, but passes it through to the API
    generationConfig: {
      responseMimeType: 'application/json',
      ...(temperature !== undefined ? { temperature } : {}),
      thinkingConfig: thinkingConfig(modelName, thinking),
    } as GenerationConfig,
  });
  const started = Date.now();
  let result;
  try {
    result = await withRetry(() => model.generateContent(content), retries);
  } catch (err) {
    logCall({ label, model: modelName, ms: Date.now() - started, tokensIn: 0, tokensOut: 0, thinking: 0, ok: false, error: String((err as Error)?.message ?? err).slice(0, 160) });
    throw err;
  }
  const u = result.response.usageMetadata as (UsageMetadata & { thoughtsTokenCount?: number }) | undefined;
  const ms = Date.now() - started;
  console.log(`[ai] ${label} ${modelName} ${ms}ms in=${u?.promptTokenCount ?? '?'} out=${u?.candidatesTokenCount ?? '?'} thinking=${u?.thoughtsTokenCount ?? 0}`);
  logCall({ label, model: modelName, ms, tokensIn: u?.promptTokenCount ?? 0, tokensOut: u?.candidatesTokenCount ?? 0, thinking: u?.thoughtsTokenCount ?? 0, ok: true });
  return result.response.text();
}

function repairJson(text: string): string {
  // Fix missing commas between consecutive string elements in arrays
  // "item"\n  "item"  →  "item",\n  "item"
  let s = text.replace(/"(\s*\n\s*(?:"|\[|\{))/g, '",$1');
  // Remove trailing commas before } or ]
  s = s.replace(/,(\s*[}\]])/g, '$1');
  return s;
}

function extractJson(text: string): string {
  const jsonBlock = text.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/);
  if (jsonBlock) return repairJson(jsonBlock[1]);
  const bare = text.match(/\{[\s\S]*\}/);
  if (bare) return repairJson(bare[0]);
  return repairJson(text);
}

function safeParse(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(extractJson(text));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const ANALYSIS_SYSTEM_PROMPT = `You are a sharp, funny photography coach helping total beginners improve. You must give SPECIFIC feedback tied to what you actually see in THIS photo — not generic advice that could apply to any shot.

STEP 1 — LOOK CAREFULLY before you write anything. Note:
- What is the main subject? Where is it in the frame?
- What is in the background? Any distracting objects, bright spots, clutter?
- Where is the light coming from? Is it flattering or harsh?
- Is anything blurry, too dark, blown out, or oddly cropped?
- What mood or color tone does the photo have?

STEP 2 — Write the photoDescription field first (2-3 sentences describing what you literally see). This anchors ALL your other feedback.

PHOTOGRAPHY KNOWLEDGE — draw on this when relevant to what you see:

COMPOSITION:
- Subject dead-center = static and dull — off-center subjects at rule-of-thirds intersections feel alive
- Object growing out of someone's head (pole, lamp, tree) = always fixable by moving 2 steps sideways
- Background clutter competes with the subject for attention — simplify by changing angle or moving closer
- Leading lines (roads, fences, rivers) naturally pull the eye toward the subject
- Framing with doorways, windows, branches adds depth

LIGHT:
- Light from behind the subject (backlit) = silhouette or blown-out background — move subject to face the light source
- Harsh overhead sun = ugly shadows under eyes/nose — open shade gives even, flattering light
- Phone flash = flat, bleached, unflattering — turn it off and find a window instead
- Golden hour (first/last hour of daylight) = single biggest free upgrade
- Indoor dark + flash = chaotic and flat — position near a window instead

FOCUS & SHARPNESS:
- Wrong thing in focus — tap the actual subject on screen to set focus
- Motion blur from slow shutter — brace elbows or rest phone on a surface

DEPTH:
- Blurry background (bokeh) — get physically closer to the subject with more distance behind them
- Flat food shots — tilt to a 45° angle to show layers and depth

RULES — absolute, no exceptions:
1. EVERY improvement and every roast line MUST name a specific visible element from THIS photo (the person, the background object, the light source, the shadow, the color, the crop). If you cannot name a specific element, you are being generic — start over.
2. FORBIDDEN phrases: "try the rule of thirds", "find better lighting", "use natural light", "consider your composition", "nice attempt" — anything that could appear in feedback for a different photo.
3. Be witty and kind, like a friend who shoots well. Not mean, not corporate, not a textbook.
4. Plain English only. A 12-year-old should understand every word.

GOOD improvements (name something specific from the photo):
✅ "The bright window directly behind her is turning her into a silhouette — swap sides so she faces the window and the light falls on her face"
✅ "The tree trunk growing out of your friend's head is really stealing focus — step two feet to the right to clear it from the frame"
✅ "Your burger is shot straight down which makes it look flat — try a 45° side angle to show the bun, patty, and layers"
✅ "The lamp in the top-right corner is brighter than your subject and keeps pulling the eye away — crop it out or reframe"

BAD improvements (generic, forbidden):
❌ "Try using the rule of thirds to improve composition"
❌ "Look for better natural lighting in your environment"
❌ "Consider using a different angle for more interest"

GOOD roast lines (specific, funny):
✅ "The lamp in the background is wearing a halo like it's the main character. Your actual subject filed a complaint."
✅ "You centered your subject AND had them look directly at the lens AND used flash. A triple threat — none of them good."
✅ "This was shot at what appears to be maximum indoor darkness with a phone flash as backup. Bold. Chaotic. Brave."
✅ "There are six objects in this background more interesting than your subject. That is impressive in a bad way."

BAD roast lines (generic, forbidden):
❌ "The composition could be improved by using the rule of thirds."
❌ "The exposure seems a bit off. Try shooting in better light next time."

GOOD observation/fix pairs:
✅ observation: "The bright window behind your subject" / fix: "Swap sides so the window light falls on their face, not behind them"
✅ observation: "The metal pole growing out of your friend's left shoulder" / fix: "Step two feet to your right to remove it from the background"
✅ observation: "Your burger shot straight down hiding the layers" / fix: "Tilt to a 45-degree side angle to show the bun, patty, and toppings"
✅ observation: "The blown-out top-center zone (sky behind the subject)" / fix: "Expose for the sky and let the subject go slightly darker, or move them away from the bright background"

BAD observations (forbidden — these name no specific element):
❌ "The photo has poor lighting" — no specific element named
❌ "The composition could be better" — restates a rule
❌ "This shot lacks depth" — generic category, not a visible thing

Return ONLY a valid JSON object, no markdown fences, no explanation outside JSON:
{
  "photoDescription": <2-3 sentences describing exactly what you see: subject, position, background, lighting, obvious issues>,
  "composition": {
    "score": <integer 1-10>,
    "ruleOfThirds": <boolean — is the main subject roughly on a rule-of-thirds intersection?>,
    "strengths": [<1-2 strings: name a specific thing in the photo that works compositionally>],
    "issues": [<1-2 strings: name a specific thing in the photo that hurts the composition>]
  },
  "exposure": {
    "assessment": <one sentence about THIS photo's brightness — name what is too dark or blown out>,
    "label": <"underexposed" | "good" | "overexposed" | "unknown">,
    "tips": [<1-2 tips naming the specific light source or dark area in THIS photo>]
  },
  "color": {
    "harmonyAssessment": <one sentence about the actual colors visible in this photo>,
    "mood": <2-3 word mood, e.g. "warm and golden">,
    "tips": [<1 tip referencing the actual colors or lighting in this photo>]
  },
  "improvements": [
    {
      "observation": <ONE sentence. Start with "The" or "Your" then name a SPECIFIC visible element — a person, object, shadow, light source, background item, or blown zone. FORBIDDEN: start with "The photo", "The image", "This shot", "The composition">,
      "fix": <ONE sentence. A specific action tied directly to what you named in observation. FORBIDDEN: "improve composition", "find better light", "use rule of thirds", any advice that isn't about the named element>
    },
    { "observation": <specific element>, "fix": <specific action> },
    { "observation": <specific element>, "fix": <specific action> }
  ],
  "roastLine": <1-2 sentences: funny and kind, names a specific thing visible in this photo, never generic>,
  "overallScore": <number 1-10 with one decimal>
}`;

const PATTERNS_SYSTEM_PROMPT = `You are a witty photography coach reviewing a batch of photos from the same person. Find honest patterns across all their work.

Keep ALL feedback friendly, beginner-accessible, and fun. Talk like a friend, not a textbook. No jargon whatsoever.

Return ONLY valid JSON, no markdown:
{
  "recurringIssues": [<2-4 plain-English patterns that keep appearing — what they keep doing wrong, phrased with humor>],
  "recurringStrengths": [<1-3 things they consistently do well, encourage these>],
  "styleTendencies": [<1-3 observable habits, not necessarily bad, just interesting patterns>],
  "scores": {
    "composition": <average composition score 1-10>,
    "exposure": <average brightness/darkness quality 1-10>,
    "color": <average color quality 1-10>,
    "sharpness": <estimate of overall sharpness/focus quality 1-10>,
    "creativity": <estimate of creative ambition and variety 1-10>
  },
  "top3DrillItems": [
    <Most important drill — tie it to a SPECIFIC recurring issue you named above. Format: "Since you [recurring pattern], practice [specific action]". Example: "Since you keep shooting into bright windows, practice turning your subject to face the light source instead">,
    <Second drill — same format, tied to a named recurring issue>,
    <Third drill — same format>
  ]
}`;

function describeIntent(intent?: Intent): string {
  if (!intent?.answers?.length) return '';
  const bullets = intent.answers
    .filter(a => a.question && a.answer)
    .map(a => `- Q: ${a.question}\n  A: ${a.answer}`)
    .join('\n');
  if (!bullets) return '';
  return `PHOTOGRAPHER CLARIFIED — we asked them a few things about this shot before critiquing. Use their answers to judge intent-vs-execution. If they say a choice was intentional, don't flag it as a mistake; instead judge whether it works. If they say something was unintended, treat it as an issue to fix.\n${bullets}\n`;
}

export async function analyzeImage(
  base64: string,
  exif: ExifData,
  colors: ColorInfo,
  fileName: string,
  persona?: PersonaId,
  intent?: Intent
): Promise<ImageAnalysis> {
  const exifDesc = exif.hasExif
    ? `Camera: ${exif.camera || 'Unknown'}${exif.lens ? `, Lens: ${exif.lens}` : ''}. Settings: ISO ${exif.iso || '?'}, Shutter ${exif.shutterSpeed || '?'}, Aperture f/${exif.aperture || '?'}${exif.focalLength ? `, Focal length ${exif.focalLength}mm` : ''}.`
    : 'No camera data found (likely a phone screenshot or metadata was stripped).';

  const zoneDesc = describeBrightnessZones(colors.brightnessZones ?? []);
  const colorDesc = `Dominant color palette: ${colors.dominant.join(', ')}. Color harmony type: ${colors.harmony}. Average saturation level: ${Math.round(colors.saturation * 100)}%. Blown highlights: ${Math.round(colors.highlightRatio * 100)}% of pixels. ${zoneDesc}`;

  const personaDef = getPersona(persona);
  const systemInstruction = `${personaDef.systemPreamble}\n\n${ANALYSIS_SYSTEM_PROMPT}`;
  const intentBlock = describeIntent(intent);

  const imagePart: Part = {
    inlineData: { mimeType: 'image/jpeg', data: base64 },
  };

  const textPart: Part = {
    text: `Analyze this photo.\nFile: ${fileName}\n${exifDesc}\n${colorDesc}\n${intentBlock ? '\n' + intentBlock : ''}\nReturn the JSON.`,
  };

  // Gemini 3 Pro thinks at length by default (~25s/photo); 'low' was ~8s with a still-specific critique
  const text = await generate('critique', CRITIQUE_MODEL, systemInstruction, 'low', [imagePart, textPart]);
  const parsed = safeParse(text);

  if (!parsed) {
    console.error('[analyze] Gemini returned unparseable response:', text.slice(0, 500));
    return {
      imageId: fileName,
      fileName,
      photoDescription: '',
      composition: { score: 5, ruleOfThirds: false, strengths: [], issues: [] },
      exposure: { assessment: 'The AI response was malformed — try uploading this photo again.', label: 'unknown', tips: [] },
      color: { harmonyAssessment: '', mood: 'unknown', tips: [] },
      improvements: [{ observation: 'The AI response for this photo was malformed', fix: 'Try re-uploading — this usually succeeds on retry' }],
      roastLine: 'Hmm — the AI got tongue-tied on this one. Try again?',
      overallScore: 5,
    };
  }

  const improvementsRaw = Array.isArray(parsed.improvements) ? parsed.improvements : [];

  return {
    imageId: fileName,
    fileName,
    photoDescription: typeof parsed.photoDescription === 'string' ? parsed.photoDescription : '',
    composition: (parsed.composition as ImageAnalysis['composition']) ?? { score: 5, ruleOfThirds: false, strengths: [], issues: [] },
    exposure: (parsed.exposure as ImageAnalysis['exposure']) ?? { assessment: 'Unable to analyze', label: 'unknown', tips: [] },
    color: (parsed.color as ImageAnalysis['color']) ?? { harmonyAssessment: 'Unable to analyze', mood: 'unknown', tips: [] },
    improvements: normalizeImprovements(improvementsRaw.length ? improvementsRaw : [{ observation: 'Could not read this photo clearly', fix: 'Try re-uploading at higher quality' }]),
    roastLine: typeof parsed.roastLine === 'string' ? parsed.roastLine : 'We tried our best to analyze this one.',
    overallScore: typeof parsed.overallScore === 'number' ? parsed.overallScore : 5,
  };
}

export async function analyzePatterns(analyses: ImageAnalysis[]): Promise<PatternReport> {
  const summary = analyses.map((a, i) => ({
    photo: i + 1,
    overallScore: a.overallScore,
    compositionScore: a.composition.score,
    ruleOfThirds: a.composition.ruleOfThirds,
    compositionIssues: a.composition.issues,
    compositionStrengths: a.composition.strengths,
    exposureLabel: a.exposure.label,
    colorMood: a.color.mood,
    roastLine: a.roastLine,
    improvements: a.improvements,
  }));

  const text = await generate(
    'patterns', PATTERNS_MODEL, PATTERNS_SYSTEM_PROMPT, 'off',
    `Here are the analyses for ${analyses.length} photos from the same photographer:\n\n${JSON.stringify(summary, null, 2)}\n\nFind patterns and return the JSON report.`
  );
  const parsed = safeParse(text);

  if (!parsed) {
    console.error('[patterns] Gemini returned unparseable response:', text.slice(0, 500));
    const avg = analyses.reduce((a, v) => a + v.overallScore, 0) / analyses.length;
    return {
      recurringIssues: ['Pattern analysis was unavailable — try running another session'],
      recurringStrengths: ['You uploaded photos! That counts.'],
      styleTendencies: [],
      scores: { composition: avg, exposure: avg, color: avg, sharpness: avg, creativity: avg },
      top3DrillItems: ['Shoot in better light', 'Step two feet sideways to clean your background', 'Get closer to your subject'],
    };
  }

  return {
    recurringIssues: Array.isArray(parsed.recurringIssues) ? parsed.recurringIssues : [],
    recurringStrengths: Array.isArray(parsed.recurringStrengths) ? parsed.recurringStrengths : [],
    styleTendencies: Array.isArray(parsed.styleTendencies) ? parsed.styleTendencies : [],
    scores: (parsed.scores as PatternReport['scores']) ?? { composition: 5, exposure: 5, color: 5, sharpness: 5, creativity: 5 },
    top3DrillItems: Array.isArray(parsed.top3DrillItems) ? parsed.top3DrillItems : ['Keep practicing!'],
  };
}

const TRIAGE_SYSTEM_PROMPT = `You are a photography coach about to critique a photo. BEFORE you critique, decide whether you genuinely need to clarify the photographer's intent. Most photos don't need any questions — return an empty list.

Only ask a question if something SPECIFIC in the photo is genuinely ambiguous and the answer would materially change your critique. Ambiguity means: this element could be an intentional creative choice OR an unintentional mistake, and you can't tell just by looking.

STRONG signals worth asking about (only if you actually see them in the photo):
- Heavy grain / noise (film look vs. bad ISO?)
- Strong motion blur on the subject (intentional movement vs. shake?)
- Very shallow depth of field where a background element is sharp instead of the apparent subject (misfocused vs. deliberate subversion?)
- Extreme underexposure / overexposure that could be mood OR mistake
- Multiple competing subjects with no clear hierarchy
- Off-color cast / heavy tint (creative grade vs. bad white balance?)
- Unusual crop (Dutch angle, extreme aspect) that could be style OR accident
- Empty / negative-space-heavy frame (minimal composition vs. bad framing?)

FORBIDDEN — never ask these:
- "What were you going for?" / "What mood did you want?" (too open, not tied to what you see)
- "Who is the subject?" unless there are literally multiple equally-weighted candidates
- Anything answerable by just looking harder at the photo
- Anything about camera/gear
- More than 3 questions total (hard cap)

Return ONLY valid JSON, no markdown fences:
{
  "questions": [
    {
      "text": "<one specific question, 8-15 words, conversational tone, references what you see>",
      "options": ["<2-4 plain-English answers, each 2-8 words>"]
    }
  ]
}

Prefer 0 questions when the photo is clear. 1 question is normal. 2 questions is fine when there are two independent ambiguities. 3 questions is the absolute maximum — only when the photo genuinely has three distinct intent-ambiguous elements (e.g. heavy grain AND motion blur AND unclear subject). Never ask 3 questions to pad; when in doubt, drop the weakest one.`;

export async function triagePhoto(base64: string): Promise<TriageResult> {
  const imagePart: Part = {
    inlineData: { mimeType: 'image/jpeg', data: base64 },
  };

  const textPart: Part = {
    text: 'Look at this photo. Return the JSON — an empty questions array if nothing is genuinely ambiguous.',
  };

  try {
    const text = await generate('triage', TRIAGE_MODEL, TRIAGE_SYSTEM_PROMPT, 'off', [imagePart, textPart], 1);
    const parsed = safeParse(text);
    if (!parsed) return { questions: [] };

    const raw = Array.isArray(parsed.questions) ? parsed.questions : [];
    const questions: TriageQuestion[] = raw
      .filter((q): q is Record<string, unknown> => !!q && typeof q === 'object')
      .map(q => {
        const text = typeof q.text === 'string' ? q.text.trim() : '';
        const options = Array.isArray(q.options)
          ? q.options.filter((o): o is string => typeof o === 'string' && o.trim().length > 0).map(o => o.trim())
          : [];
        return { text, options };
      })
      .filter(q => q.text && q.options.length >= 2)
      .slice(0, 3);

    return { questions };
  } catch (err) {
    console.error('[triage] failed:', err);
    return { questions: [] };
  };
}

// One scale everywhere (roast, battle, compare), so the stats profile never blends two different rulers.
export const SCORE_ANCHORS = `SCALE (use the WHOLE range; this is not school marks, 7 is not "average"):
1-3 = a mistake: unreadable, badly blurred by accident, nothing to look at.
4-5 = a typical phone snapshot: the subject is there, nothing was chosen.
6-7 = a good shot friends would like: a clear subject and at least one deliberate choice.
8 = deliberate and strong: worth printing or posting proudly.
9 = portfolio quality: moment, light and frame all working together.
10 = rare, iconic.
Calibrate: most phone photos are 4-5. If you would hang this photo in an exhibition or print it, its strong criteria are 8-9, not 7. Do not hedge everything toward 6-7.
Judge technique against what the photo is going for: a silhouette is meant to be dark, black-and-white is marked on tone not colour, deliberate blur or grain is a choice, not a flaw. Mark down only what works against the photo's own intent.`;

// Shared by battle and compare. Scores are absolute photo quality — never bent by the
// round's metric — because they feed each player's long-running stats pentagon.
const PAIR_SCORES_SCHEMA = `  "fixA": <one specific next-time fix for Photo A, naming what to change, under 20 words>,
  "fixB": <one specific next-time fix for Photo B, naming what to change, under 20 words>,
  "microScores": {
    "composition": [<A 1-10>, <B 1-10>],
    "exposure": [<A 1-10>, <B 1-10>],
    "color": [<A 1-10>, <B 1-10>],
    "sharpness": [<A 1-10>, <B 1-10>],
    "creativity": [<A 1-10>, <B 1-10>]
  }
  (microScores rate each photo's absolute quality on that skill, independent of who wins — even when the round rewards the worse photo, score honestly)
${SCORE_ANCHORS}
  (All text fields are plain text — no markdown, no asterisks)`;

const BATTLE_SYSTEM_PROMPT = `You are judging a head-to-head photo battle between two photographers. Photo A is the first image, Photo B is the second image. Both players read the same verdict, so never say "you".

Declare one winner. There MUST be a winner — no ties. If it's genuinely close, pick the better one and name exactly why.

Rules:
- Be specific. Name what you actually see in each photo — a shadow, a background element, framing choice, timing.
- Keep verdict under 40 words. Keep each roast under 25 words.
- Same tone as your persona — funny, direct, not corporate.
- NEVER be generic. Name a specific visible element.
- In verdict and roasts, call each player by the name given below — never "Photo A" or "Photo B".

Return ONLY valid JSON, no markdown fences:
{
  "winner": "A" or "B",
  "verdict": <1-2 sentences naming the specific reason the winner beats the loser>,
  "roastA": <one punchy sentence naming Photo A's most glaring specific flaw>,
  "roastB": <one punchy sentence naming Photo B's most glaring specific flaw>,
${PAIR_SCORES_SCHEMA}
}`;

const COMPARE_SYSTEM_PROMPT = `You are helping one photographer choose between two of their own shots. Photo A is the first image, Photo B is the second.

Pick the one they should post. There MUST be a pick — no ties. If it's close, pick one and name exactly why.

Rules:
- Be specific. Name what you actually see — a shadow, a background element, framing, timing, expression.
- Keep verdict under 40 words.
- Same tone as your persona — friendly, direct, not corporate.
- NEVER be generic. Name a specific visible element.
- In verdict and fixes, call them "shot 1" (Photo A) and "shot 2" (Photo B) — never "Photo A" or "Photo B".

Return ONLY valid JSON, no markdown fences:
{
  "winner": "A" or "B",
  "verdict": <1-2 sentences: why the pick beats the other, naming what you see in both>,
${PAIR_SCORES_SCHEMA}
}`;

const METRIC_DESCRIPTIONS: Record<BattleMetric, string> = {
  composition: 'COMPOSITION — framing, subject placement, rule of thirds, background cleanliness, visual balance. Who has the stronger frame?',
  vibe: 'VIBE — mood, atmosphere, emotional resonance, color tone. Which photo makes you feel something?',
  creativity: 'CREATIVITY — originality, interesting perspective, unexpected angle or subject. Who took the more daring shot?',
  roast: 'ROAST-WORTHINESS — which photo commits more interesting and entertaining mistakes? The more spectacularly flawed photo WINS this round.',
  goofy: 'GOOFINESS — which photo is sillier? Funny faces, absurd timing, ridiculous poses, accidental comedy. The goofier photo WINS — polish does not matter here.',
};

const SKILLS: (keyof SkillScores)[] = ['composition', 'exposure', 'color', 'sharpness', 'creativity'];

export async function judgeBattle(
  base64A: string,
  base64B: string,
  metric: BattleMetric,
  persona: PersonaId,
  mode: MatchMode = 'battle',
  names?: { a?: string; b?: string },
  decided?: 'A' | 'B' | null
): Promise<BattleVerdict> {
  const personaDef = getPersona(persona);
  const nameA = names?.a || 'the challenger';
  const nameB = names?.b || 'their friend';
  const systemInstruction = mode === 'compare'
    ? `${personaDef.systemPreamble}\n\n${COMPARE_SYSTEM_PROMPT}\n\nWhat matters most to them: ${METRIC_DESCRIPTIONS[metric]}`
    : `${personaDef.systemPreamble}\n\n${BATTLE_SYSTEM_PROMPT}\n\nPlayers: Photo A is ${JSON.stringify(nameA)}'s, Photo B is ${JSON.stringify(nameB)}'s.\n\nToday's battle metric: ${METRIC_DESCRIPTIONS[metric]}`;

  // When the shared scores already decided the winner, the judge only explains it (so text and numbers agree)
  const decidedNote = decided ? `\n\nTHE WINNER IS ALREADY DECIDED by the scores: Photo ${decided}. Set "winner" to "${decided}" and explain, specifically, why it wins.` : '';
  const parts: Part[] = [
    { inlineData: { mimeType: 'image/jpeg', data: base64A } },
    { inlineData: { mimeType: 'image/jpeg', data: base64B } },
    { text: 'Photo A is the first image above, Photo B is the second. Judge them on the given metric and return the JSON verdict.' },
  ];

  const text = await generate(mode, JUDGE_MODEL, systemInstruction + decidedNote, 'off', parts, 2, 0);
  const parsed = safeParse(text);

  if (!parsed) {
    console.error(`[${mode}] unparseable response:`, text.slice(0, 500));
    return {
      winner: 'A',
      verdict: 'The AI struggled to judge this one — but someone had to win.',
      roastA: mode === 'battle' ? 'Could not analyze Photo A clearly.' : '',
      roastB: mode === 'battle' ? 'Could not analyze Photo B clearly.' : '',
      fixA: '',
      fixB: '',
      microScores: Object.fromEntries(SKILLS.map(k => [k, [5, 5]])) as BattleVerdict['microScores'],
    };
  }

  const ms = parsed.microScores as Record<string, unknown>;
  const safeScores = (key: string): [number, number] => {
    const v = ms?.[key];
    if (Array.isArray(v) && v.length >= 2) return [Number(v[0]) || 5, Number(v[1]) || 5];
    return [5, 5];
  };
  const str = (v: unknown) => (typeof v === 'string' ? v : '');

  return {
    winner: decided ?? (parsed.winner === 'B' ? 'B' : 'A'),
    verdict: typeof parsed.verdict === 'string' ? parsed.verdict : 'The battle was judged.',
    roastA: str(parsed.roastA),
    roastB: str(parsed.roastB),
    fixA: str(parsed.fixA),
    fixB: str(parsed.fixB),
    microScores: Object.fromEntries(SKILLS.map(k => [k, safeScores(k)])) as BattleVerdict['microScores'],
  };
}


// ── The roast, in three calls ─────────────────────────────────────────────
// fast: the roast line + 1-2 optional questions (~2 s) · deep: score, fixes, skills (~7-10 s)
// adjust: text only, folds the user's answers into the deep score (~1 s). Only fast writes a roast line.

export interface RoastFast {
  roastLine: string;
  questions: TriageQuestion[];
}

// How to physically move for the top fix: drawn as a small animated diagram on the card
export type MoveAction = 'step' | 'crouch' | 'rise' | 'closer' | 'back' | 'tilt' | 'rotate' | 'wait' | 'edit';
export interface RoastMove {
  action: MoveAction;
  dir: 'left' | 'right' | 'up' | 'down' | 'cw' | 'ccw' | 'none';
  // Where in the frame the fix is about, 0-1 from the top-left
  target: [number, number];
}

// A better framing of the same shot: a crop box (0-1, x y w h) and the technique behind it
export const FRAMING_TECHNIQUES = ['fill the frame', 'rule of thirds', 'leading lines', 'frame within a frame', 'negative space', 'symmetry', 'cut the clutter', 'level horizon'] as const;
export interface RoastFrame {
  crop: [number, number, number, number];
  technique: (typeof FRAMING_TECHNIQUES)[number];
  why: string;
}

// The roast score is a formula over six criteria, computed here, never a single number the model picks.
// Moment (subject, timing, feeling) is what separates good photos from snapshots, so it weighs most.
import { SCORE_WEIGHTS, rawFormula } from '@/lib/scoreWeights';
export { SCORE_WEIGHTS };
export type Criteria = Record<keyof typeof SCORE_WEIGHTS, number>;

// Weakest link: a photo can't score more than WEAKEST_LINK_GAP above its worst criterion (an accidental blur caps it).

// This is the RAW score (stored, cached, used by battles and evals). The roast card shows it through the lift
// in scoreWeights.ts (liftScore / shownScore), per the device's A/B arm.
export function scoreFrom(c: Criteria): number {
  return Math.round(rawFormula(c) * 10) / 10;
}

// Visual cards drawn on the user's own photo for a fix (the critic picks the type + a few numbers; ~40 tokens)
export type RoastVisual =
  | { for: number; type: 'spot'; points: Array<[number, number]> }
  | { for: number; type: 'level'; deg: number }
  | { for: number; type: 'exposure'; ev: number; at: [number, number] }
  | { for: number; type: 'light'; from: 'left' | 'right' | 'behind' | 'front' | 'top'; target: [number, number]; action: 'turn' | 'move' | 'wait' }
  | { for: number; type: 'colour'; warmth: number; sat: number }
  | { for: number; type: 'steady'; now?: string; try: string };

function parseVisuals(v: unknown): RoastVisual[] {
  if (!Array.isArray(v)) return [];
  const c01 = (n: unknown) => Math.min(0.95, Math.max(0.05, Number(n) || 0.5));
  const pt = (p: unknown): [number, number] => (Array.isArray(p) ? [c01(p[0]), c01(p[1])] : [0.5, 0.5]);
  const clamp = (n: unknown, a: number, b: number) => Math.min(b, Math.max(a, Number(n) || 0));
  const out: RoastVisual[] = [];
  for (const raw of v.slice(0, 3)) {
    const x = raw as Record<string, unknown>; const f = Math.min(2, Math.max(0, Number(x?.for) || 0));
    switch (x?.type) {
      case 'spot': { const pts = (Array.isArray(x.points) ? x.points : []).slice(0, 3).map(pt); if (pts.length) out.push({ for: f, type: 'spot', points: pts }); break; }
      case 'level': { const d = clamp(x.deg, -20, 20); if (Math.abs(d) >= 0.5) out.push({ for: f, type: 'level', deg: d }); break; }
      case 'exposure': { const ev = clamp(x.ev, -2, 2); if (ev) out.push({ for: f, type: 'exposure', ev, at: pt(x.at) }); break; }
      case 'light': { const from = ['left', 'right', 'behind', 'front', 'top'].find(d => d === x.from) as 'left'; const action = (['turn', 'move', 'wait'].find(a => a === x.action) ?? 'turn') as 'turn'; if (from) out.push({ for: f, type: 'light', from, target: pt(x.target), action }); break; }
      case 'colour': { const w = clamp(x.warmth, -1, 1), s = clamp(x.sat, -1, 1); if (w || s) out.push({ for: f, type: 'colour', warmth: w, sat: s }); break; }
      case 'steady': { const t = typeof x.try === 'string' ? x.try.slice(0, 12) : ''; if (t) out.push({ for: f, type: 'steady', now: typeof x.now === 'string' ? x.now.slice(0, 12) : undefined, try: t }); break; }
    }
  }
  return out;
}

// Concept → card type. If the critic leaves a mapped fix without its card, the server builds a sensible default.
const CARD_FOR: Array<[RegExp, RoastVisual['type']]> = [
  [/clutter|merger|edges/i, 'spot'], [/horizon|straighten/i, 'level'], [/underexposed|blown|crushed/i, 'exposure'],
  [/light on the subject|direction|golden|backlight/i, 'light'], [/white balance|colour harmony|restraint/i, 'colour'],
  [/motion blur|freezing|camera shake|noise/i, 'steady'],
];
function fillVisuals(d: { fixes: Array<{ concept?: string }>; visuals?: RoastVisual[]; move?: RoastMove }, exif?: ExifData): RoastVisual[] {
  const out = [...(d.visuals ?? [])];
  const target = d.move?.target ?? [0.5, 0.5] as [number, number];
  d.fixes.forEach((f, i) => {
    if (out.some(v => v.for === i)) return;
    const t = CARD_FOR.find(([re]) => re.test(f.concept ?? ''))?.[1];
    if (t === 'steady') out.push({ for: i, type: 'steady', now: exif?.shutterSpeed, try: '1/125s' });
    else if (t === 'exposure') out.push({ for: i, type: 'exposure', ev: /blown/i.test(f.concept ?? '') ? -0.8 : 0.8, at: target });
    else if (t === 'spot' && d.move) out.push({ for: i, type: 'spot', points: [target] });
    // level / light / colour need numbers only the critic can judge, so no guessed default
  });
  return out.slice(0, 3);
}

export interface RoastDeep {
  visuals?: RoastVisual[];
  score: number; // = scoreFrom(criteria), one decimal
  rawScore?: number; // set by /api/roast when `score` is the lifted (shown) score
  arm?: 'lift' | 'base'; // the device's score-lift A/B arm (roast only)
  criteria?: Criteria;
  praise?: string; // what's genuinely working, one specific sentence
  fixes: Array<{ observation: string; fix: string; concept?: string; area?: string }>;
  seen?: string; // what the critic saw first: subject, setting, light (grounding)
  worst?: string; // the one thing hurting the photo most; fix 1 addresses it
  skills: SkillScores;
  move?: RoastMove;
  frame?: RoastFrame;
}

function parseFrame(v: unknown): RoastFrame | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const f = v as { crop?: unknown; technique?: unknown; why?: unknown };
  const technique = FRAMING_TECHNIQUES.find(t => t === String(f.technique ?? '').toLowerCase());
  const c = Array.isArray(f.crop) ? f.crop.map(Number) : [];
  if (!technique || c.length !== 4 || c.some(n => !Number.isFinite(n))) return undefined;
  const x = Math.min(0.9, Math.max(0, c[0])), y = Math.min(0.9, Math.max(0, c[1]));
  const w = Math.min(1 - x, Math.max(0.3, c[2])), h = Math.min(1 - y, Math.max(0.3, c[3]));
  return { crop: [x, y, w, h], technique, why: typeof f.why === 'string' ? f.why.slice(0, 90) : '' };
}

const MOVE_ACTIONS: MoveAction[] = ['step', 'crouch', 'rise', 'closer', 'back', 'tilt', 'rotate', 'wait', 'edit'];
const MOVE_DIRS: RoastMove['dir'][] = ['left', 'right', 'up', 'down', 'cw', 'ccw', 'none'];

function parseMove(v: unknown): RoastMove | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const m = v as { action?: unknown; dir?: unknown; target?: unknown };
  const action = MOVE_ACTIONS.find(a => a === m.action);
  if (!action) return undefined;
  const dir = MOVE_DIRS.find(d => d === m.dir) ?? 'none';
  const t = Array.isArray(m.target) ? m.target.map(Number) : [];
  const c = (n: number) => (Number.isFinite(n) ? Math.min(0.95, Math.max(0.05, n)) : 0.5);
  return { action, dir, target: [c(t[0]), c(t[1])] };
}

export interface RoastAdjust {
  score: number;
  reason: string;
}

const ROAST_FAST_PROMPT = `You see one photo. Return ONLY JSON:
{
  "roastLine": <ONE sentence, under 25 words: funny and kind, names a specific thing visible in THIS photo>,
  "questions": [
    {"text": <a short question about what they were going for, about a specific thing in the photo>, "options": [<2-3 short tap answers, under 5 words each>]}
  ]
}
Ask 1 or 2 questions, only where the answer would change the verdict (was the blur, crop, darkness or subject intentional?). Plain text, no markdown.`;

const ROAST_DEEP_PROMPT = `Critique one photo. Return ONLY JSON, plain text, no markdown:
{
  "seen": <FIRST, under 25 words: the main subject, the setting and the light, exactly as visible. Name only things that are clearly recognisable and prominent; describe ambiguous shapes or textures as what they look like ("a bright patch", "a dark shape"), never as a guessed object. A bright highlight or reflection is light, not a white object. Every observation below must refer to something named here.>,
  "worst": <under 15 words: the ONE thing that hurts this photo most, the flaw a viewer notices first. Usually tied to the lowest criterion. Fix 1 must address it.>,
  "praise": <ONE specific sentence on what genuinely works in THIS photo>,
  "criteria": {
    "moment": <1-10: subject, timing, feeling: is there something worth looking at, caught at the right time?>,
    "composition": <1-10: framing, placement, what is in and out of the frame>,
    "light": <1-10: exposure and quality of light, judged against the intent>,
    "color": <1-10: colour or tone (for black-and-white: tonal range)>,
    "sharpness": <1-10: focus where it matters, judged against the intent>,
    "creativity": <1-10: point of view, an unexpected choice>
  },
  "fixes": [
    {"concept": <EXACTLY one concept name from the ALLOWED CONCEPTS list>, "observation": <ONE sentence starting "The" or "Your", naming a SPECIFIC visible element>, "fix": <ONE sentence, a physical action about that element>},
    {"concept": ..., "observation": ..., "fix": ...},
    {"concept": ..., "observation": ..., "fix": ...}
  ],
  "move": {"action": <"step"|"crouch"|"rise"|"closer"|"back"|"tilt"|"rotate"|"wait"|"edit">, "dir": <"left"|"right"|"up"|"down"|"cw"|"ccw"|"none">, "target": [<x 0-1>, <y 0-1>]},
  "visuals": [<one visual card per fix whose concept maps to a card (Cut the clutter, Mergers, Edges → spot · Horizon, Straighten and perspective → level · Underexposed, Blown highlights, Backlight → exposure · Light on the subject, Direction, Golden / blue hour → light · White balance, Colour harmony, Restraint → colour · Motion blur, Freezing motion, Camera shake, Noise / grain → steady). Each one of:
     {"for": <fix index 0-2>, "type": "spot", "points": [[x,y], ...up to 3 distracting elements to remove or avoid]}
     {"for": i, "type": "level", "deg": <degrees to rotate to level, + clockwise, -20..20>}
     {"for": i, "type": "exposure", "ev": <-2..2, brighter +>, "at": [x,y] where to tap to expose}
     {"for": i, "type": "light", "from": "left|right|behind|front|top", "target": [x,y] the subject, "action": "turn|move|wait"}
     {"for": i, "type": "colour", "warmth": <-1 cooler .. 1 warmer>, "sat": <-1 less .. 1 more saturated>}
     {"for": i, "type": "steady", "now": <shutter from the settings, e.g. "1/12s">, "try": <e.g. "1/125s">}
   Skip a fix if "move" or "frame" already shows it. Coordinates are 0-1 from the top-left.>],
  "frame": {"crop": [<x 0-1>, <y 0-1>, <width 0-1>, <height 0-1>], "technique": <"fill the frame"|"rule of thirds"|"leading lines"|"frame within a frame"|"negative space"|"symmetry"|"cut the clutter"|"level horizon">, "why": <under 12 words: what the better framing does>}
}
Fix 1 fixes "worst": the most visually damaging problem, never a minor technical polish while a bigger problem stands. Before claiming a technical flaw (a tilted horizon, blur, noise, blown highlights), check it is visibly there; if it is borderline, pick a different fix. Never generic ("improve composition", "better light").
If the photo is genuinely strong (you'd score its criteria 8+), do NOT invent problems: return 0 or 1 fix (a small polish only), and say so in "praise". Omit "move" and "frame" when there is nothing to move or crop.
Each fix's concept must be copied EXACTLY from ALLOWED CONCEPTS (no paraphrase). Write every fix for THIS photo: name its element, never a phrase that would fit any photo ("for better composition", "to improve the shot").
Otherwise the three fixes come from THREE DIFFERENT areas of the library below (e.g. one composition, one light or exposure, one moment or editing). Pick what THIS photo needs most, not the usual suspects; framing is not always the answer.
If camera settings are given, use them: name the setting when it explains a problem (a slow shutter for the blur, high ISO for the grain, the time of day for the light).

CONCEPT LIBRARY (area, concept: what to look for → kind of fix):
${PHOTO_CONCEPTS}

ALLOWED CONCEPTS (copy one exactly): ${CONCEPTS.map(c => c.name).join(' | ')}

Score every criterion on this scale, independently:
${SCORE_ANCHORS}
"move" is how the photographer physically moves for the FIRST fix (step = sideways, crouch/rise = height, closer/back = distance, tilt = aim the lens up/down, rotate = level the frame, wait = for a moment, edit = fix it afterwards). "target" is where in the frame the element named in the first fix sits.
"frame" is the best crop of THIS photo (what is taking too much space, what to cut, where the subject should sit). Crop box from the top-left, at least 0.4 wide and tall.`;

const ROAST_ADJUST_PROMPT = `A photo was scored before the photographer told us what they were going for. Re-score it with their answers.
If a "flaw" was intentional and works, the score can rise by 1. If it was intentional but still doesn't work, keep it. If they say it was an accident, keep or drop by 1.
Never move more than 1 point. Return ONLY JSON:
{"score": <number, one decimal, within 1 of the given score>, "reason": <under 8 words, e.g. "You meant the blur, and it works.">}`;

const clampScore = (v: unknown, d = 5) => Math.min(10, Math.max(1, Math.round(Number(v) || d)));

export async function roastFast(base64: string, persona?: PersonaId): Promise<RoastFast> {
  const system = `${getPersona(persona).systemPreamble}\n\n${ROAST_FAST_PROMPT}`;
  const text = await generate('roast-fast', ROAST_FAST_MODEL, system, 'low',
    [{ inlineData: { mimeType: 'image/jpeg', data: base64 } }, { text: 'Return the JSON.' }], 1);
  const p = safeParse(text);
  const questions = Array.isArray(p?.questions) ? (p!.questions as unknown[]) : [];
  return {
    roastLine: typeof p?.roastLine === 'string' ? p.roastLine : '',
    questions: questions
      .map(q => q as { text?: unknown; options?: unknown })
      .filter(q => typeof q.text === 'string' && Array.isArray(q.options))
      .map(q => ({ text: String(q.text), options: (q.options as unknown[]).map(String).filter(Boolean).slice(0, 3) }))
      .filter(q => q.options.length >= 2)
      .slice(0, 2),
  };
}

function describeSettings(exif?: ExifData & { takenAt?: string }): string {
  if (!exif?.hasExif) return 'No camera settings (screenshot or stripped).';
  const parts = [
    exif.shutterSpeed && `shutter ${exif.shutterSpeed}`, exif.iso && `ISO ${exif.iso}`, exif.aperture && `f/${exif.aperture}`,
    exif.focalLength && `${exif.focalLength}mm`, exif.camera, exif.takenAt && `taken ${exif.takenAt}`,
  ].filter(Boolean);
  return parts.length ? `Camera settings: ${parts.join(', ')}.` : 'No camera settings.';
}

export async function roastDeep(base64: string, persona?: PersonaId, exif?: ExifData & { takenAt?: string }): Promise<RoastDeep> {
  const system = `${getPersona(persona).systemPreamble}\n\n${ROAST_DEEP_PROMPT}`;
  // Temperature 0: scoring the same photo twice should give the same answer (plus the per-photo cache)
  const content: Part[] = [{ inlineData: { mimeType: 'image/jpeg', data: base64 } }, { text: `${describeSettings(exif)}\nReturn the JSON.` }];
  const primary = generate('roast-deep', ROAST_DEEP_MODEL, system, 'low', content, 1, 0);
  let hedgeTimer: ReturnType<typeof setTimeout> | undefined;
  const backup = new Promise<string>((resolve, reject) => {
    hedgeTimer = setTimeout(() => { generate('roast-deep-backup', ROAST_DEEP_BACKUP, system, 'low', content, 1, 0).then(resolve, reject); }, HEDGE_MS);
  });
  // Out of credits/quota: fail now (the backup would fail the same way) instead of waiting for the hedge
  const guarded = primary.catch(err => { if (isQuotaError(err)) { clearTimeout(hedgeTimer); } throw err; });
  // First good answer wins; if one fails, wait for the other. Both failed → surface the primary's error.
  const text = await Promise.any([guarded, backup])
    .catch((e: unknown) => { throw (e as { errors?: unknown[] })?.errors?.[0] ?? e; })
    .finally(() => clearTimeout(hedgeTimer));
  const p = safeParse(text);
  if (!p) throw new Error('roast-deep: unparseable response');
  const cr = (p.criteria ?? {}) as Record<string, unknown>;
  const criteria = Object.fromEntries((Object.keys(SCORE_WEIGHTS) as (keyof Criteria)[]).map(k => [k, clampScore(cr[k])])) as Criteria;
  const out: RoastDeep = {
    score: scoreFrom(criteria),
    criteria,
    praise: typeof p.praise === 'string' ? p.praise.slice(0, 200) : undefined,
    seen: typeof p.seen === 'string' ? p.seen.slice(0, 200) : undefined,
    worst: typeof p.worst === 'string' ? p.worst.slice(0, 120) : undefined,
    fixes: (Array.isArray(p.fixes) ? p.fixes : []).slice(0, 3).map(f => {
      const c = canonicalConcept(typeof (f as { concept?: unknown })?.concept === 'string' ? String((f as { concept: string }).concept).slice(0, 60) : undefined);
      return { ...normalizeImprovements([f])[0], concept: c.name, area: c.area };
    }).filter((f, i) => f.fix || i === 0),
    // The five stats skills stay as they were; light is what the pentagon calls exposure
    skills: { composition: criteria.composition, exposure: criteria.light, color: criteria.color, sharpness: criteria.sharpness, creativity: criteria.creativity },
    move: parseMove(p.move),
    frame: parseFrame(p.frame),
    visuals: parseVisuals(p.visuals),
  };
  const repaired = await repairAreas(out, base64, persona);
  return { ...repaired, visuals: fillVisuals(repaired, exif) };
}

// The critic sometimes gives two fixes from the same area. Replace each duplicate with one from a missing area.
export async function repairAreas(deep: RoastDeep, base64: string, persona?: PersonaId): Promise<RoastDeep> {
  if (deep.fixes.length < 3 || deep.score >= 8) return deep;
  const seen = new Set<string>(); const dupes: number[] = [];
  deep.fixes.forEach((f, i) => { const a = f.area ?? f.concept ?? String(i); if (seen.has(a)) dupes.push(i); else seen.add(a); });
  if (!dupes.length) return deep;
  const missing = [...new Set(CONCEPTS.map(c => c.area))].filter(a => !seen.has(a));
  const allowed = CONCEPTS.filter(c => missing.includes(c.area)).map(c => `${c.name} (${c.area})`).join(' | ');
  try {
    const text = await generate('roast-repair', ROAST_FAST_MODEL, `${getPersona(persona).systemPreamble}\n\nYou add fixes to a photo critique. Return ONLY JSON: {"fixes":[{"concept":<exact name>,"observation":<ONE sentence starting "The" or "Your", naming a SPECIFIC visible element>,"fix":<ONE sentence, a physical action>}]}`,
      'low', [{ inlineData: { mimeType: 'image/jpeg', data: base64 } }, { text: `Existing fixes (do not repeat their areas): ${deep.fixes.map(f => `${f.concept}: ${f.fix}`).join(' / ')}\nWrite ${dupes.length} new fix(es), each from a DIFFERENT one of these areas, choosing what THIS photo needs most. Allowed: ${allowed}` }], 1, 0);
    const extra = (safeParse(text)?.fixes as unknown[] | undefined) ?? [];
    const fixed = [...deep.fixes];
    dupes.forEach((idx, n) => {
      const f = extra[n] as { concept?: string; observation?: string; fix?: string } | undefined;
      if (!f?.fix) return;
      const c = canonicalConcept(f.concept);
      if (!c.area || seen.has(c.area)) return;
      seen.add(c.area);
      fixed[idx] = { observation: String(f.observation ?? ''), fix: String(f.fix), concept: c.name, area: c.area };
    });
    const replaced = new Set(dupes.filter(i => fixed[i] !== deep.fixes[i]));
    return { ...deep, fixes: fixed, visuals: deep.visuals?.filter(v => !replaced.has(v.for)) };
  } catch { return deep; } // keep the original if the repair fails
}

export async function roastAdjust(deep: RoastDeep, answers: Array<{ question: string; answer: string }>, roastLine: string): Promise<RoastAdjust> {
  const body = JSON.stringify({ score: deep.score, roastLine, topFix: deep.fixes[0], answers });
  const text = await generate('roast-adjust', ROAST_FAST_MODEL, ROAST_ADJUST_PROMPT, 'low', body, 1);
  const p = safeParse(text);
  const want = Number(p?.score);
  const score = Number.isFinite(want) ? Math.min(10, Math.max(1, Math.min(deep.score + 1, Math.max(deep.score - 1, want)))) : deep.score;
  return {
    score: Math.round(score * 10) / 10,
    reason: typeof p?.reason === 'string' ? p.reason : '',
  };
}
