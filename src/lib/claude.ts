import { GoogleGenerativeAI, Part } from '@google/generative-ai';
import { ImageAnalysis, PatternReport, ExifData, ColorInfo, BrightnessZone } from '@/types';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY!);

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

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || !isRetryableError(err)) throw err;
      const delay = 500 * Math.pow(2, attempt);
      await new Promise(r => setTimeout(r, delay));
      attempt++;
    }
  }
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

export async function analyzeImage(
  base64: string,
  exif: ExifData,
  colors: ColorInfo,
  fileName: string
): Promise<ImageAnalysis> {
  const exifDesc = exif.hasExif
    ? `Camera: ${exif.camera || 'Unknown'}${exif.lens ? `, Lens: ${exif.lens}` : ''}. Settings: ISO ${exif.iso || '?'}, Shutter ${exif.shutterSpeed || '?'}, Aperture f/${exif.aperture || '?'}${exif.focalLength ? `, Focal length ${exif.focalLength}mm` : ''}.`
    : 'No camera data found (likely a phone screenshot or metadata was stripped).';

  const zoneDesc = describeBrightnessZones(colors.brightnessZones ?? []);
  const colorDesc = `Dominant color palette: ${colors.dominant.join(', ')}. Color harmony type: ${colors.harmony}. Average saturation level: ${Math.round(colors.saturation * 100)}%. Blown highlights: ${Math.round(colors.highlightRatio * 100)}% of pixels. ${zoneDesc}`;

  const model = genAI.getGenerativeModel({
    model: 'gemini-2.5-flash',
    systemInstruction: ANALYSIS_SYSTEM_PROMPT,
  });

  const imagePart: Part = {
    inlineData: { mimeType: 'image/jpeg', data: base64 },
  };

  const textPart: Part = {
    text: `Analyze this photo.\nFile: ${fileName}\n${exifDesc}\n${colorDesc}\n\nReturn the JSON.`,
  };

  const result = await withRetry(() => model.generateContent([imagePart, textPart]));
  const text = result.response.text();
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

  const model = genAI.getGenerativeModel({
    model: 'gemini-2.5-flash',
    systemInstruction: PATTERNS_SYSTEM_PROMPT,
  });

  const result = await withRetry(() => model.generateContent(
    `Here are the analyses for ${analyses.length} photos from the same photographer:\n\n${JSON.stringify(summary, null, 2)}\n\nFind patterns and return the JSON report.`
  ));

  const text = result.response.text();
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
