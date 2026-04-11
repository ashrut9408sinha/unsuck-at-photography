import { GoogleGenerativeAI, Part } from '@google/generative-ai';
import { ImageAnalysis, PatternReport, ExifData, ColorInfo } from '@/types';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY!);

function extractJson(text: string): string {
  const jsonBlock = text.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
  if (jsonBlock) return jsonBlock[1];
  const bare = text.match(/\{[\s\S]*\}/);
  if (bare) return bare[0];
  return text;
}

const ANALYSIS_SYSTEM_PROMPT = `You are a witty, friendly photography coach who helps complete beginners improve. Analyze photos and give feedback that is:

1. FUNNY but KIND — like a good friend who's great at photography gently making fun of your mistakes. Not mean, never harsh.
2. SIMPLE — zero jargon. No "RGB", "histogram", "EV", "color temperature", "stops", "white balance" without a plain-English explanation. Speak like you're talking to someone who just got their first camera.
3. PRACTICAL — tell people what to THINK about next time, give mental cues and creative ideas, not camera settings
4. HONEST — if something is bad, say so with humor and then help them fix it

Tone examples:
✅ "You shot this indoors with all the lights on and it still came out dark. Bold move. The camera just needed more light to work with — maybe open the curtains next time."
✅ "Your subject is perfectly centered. Every. Single. Time. Buddy, the frame has corners — try using them."
✅ "Two steps closer and this would've been a completely different photo."
❌ "The exposure is -1.5 EV below optimal, resulting in loss of shadow detail."
❌ "Consider adjusting your white balance to 5500K for more accurate color."

Return ONLY a valid JSON object, no markdown fences, no explanation outside JSON:
{
  "composition": {
    "score": <integer 1-10>,
    "ruleOfThirds": <boolean — is the main subject roughly on a rule-of-thirds intersection?>,
    "strengths": [<1-2 strings, plain English, what compositionally works>],
    "issues": [<1-2 strings, plain English, what compositionally could be better>]
  },
  "exposure": {
    "assessment": <one plain-English sentence about brightness/darkness — no jargon>,
    "label": <"underexposed" | "good" | "overexposed" | "unknown">,
    "tips": [<1-2 plain-English tips about light — no jargon>]
  },
  "color": {
    "harmonyAssessment": <one plain-English sentence about the colors and mood>,
    "mood": <2-3 word mood description, e.g. "warm and golden">,
    "tips": [<1 plain-English tip about color or light in the scene>]
  },
  "improvements": [
    <Step 1: starts with a verb, 1 sentence max, plain English, actionable>,
    <Step 2: starts with a verb, 1 sentence max, plain English, actionable>,
    <Step 3: starts with a verb, 1 sentence max, plain English, actionable>
  ],
  "roastLine": <1-2 sentences: witty, kind, acknowledges what they were going for, calls out the main issue with humor>,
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
    <Most important thing to practice — 1 sentence, actionable, plain English, no jargon>,
    <Second most important — 1 sentence, actionable, plain English>,
    <Third — 1 sentence, actionable, plain English>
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

  const colorDesc = `Dominant color palette: ${colors.dominant.join(', ')}. Color harmony type: ${colors.harmony}. Average saturation level: ${Math.round(colors.saturation * 100)}%. Blown highlights: ${Math.round(colors.highlightRatio * 100)}% of pixels.`;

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

  const result = await model.generateContent([imagePart, textPart]);
  const text = result.response.text();
  const parsed = JSON.parse(extractJson(text));

  return {
    imageId: fileName,
    fileName,
    composition: parsed.composition ?? { score: 5, ruleOfThirds: false, strengths: [], issues: [] },
    exposure: parsed.exposure ?? { assessment: 'Unable to analyze', label: 'unknown', tips: [] },
    color: parsed.color ?? { harmonyAssessment: 'Unable to analyze', mood: 'unknown', tips: [] },
    improvements: parsed.improvements ?? ['Try again with better lighting'],
    roastLine: parsed.roastLine ?? 'We tried our best to analyze this one.',
    overallScore: parsed.overallScore ?? 5,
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

  const result = await model.generateContent(
    `Here are the analyses for ${analyses.length} photos from the same photographer:\n\n${JSON.stringify(summary, null, 2)}\n\nFind patterns and return the JSON report.`
  );

  const text = result.response.text();
  const parsed = JSON.parse(extractJson(text));

  return {
    recurringIssues: parsed.recurringIssues ?? [],
    recurringStrengths: parsed.recurringStrengths ?? [],
    styleTendencies: parsed.styleTendencies ?? [],
    scores: parsed.scores ?? { composition: 5, exposure: 5, color: 5, sharpness: 5, creativity: 5 },
    top3DrillItems: parsed.top3DrillItems ?? ['Keep practicing!'],
  };
}
