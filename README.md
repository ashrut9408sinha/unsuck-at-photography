# Unsuck at Photography

Upload your photos. Get roasted. Get better.

A mobile-first web app that uses AI to analyze your photography, give you specific actionable feedback, and track your improvement over time — presented in a comic-book visual style.

---

## What It Does

1. **Upload 1–5 photos** from your camera roll
2. **AI analyzes each shot** — composition, exposure, color, sharpness, creativity
3. **Get a roast + specific improvements** — not "improve your composition" but "the bright window behind her is blowing out — move her so the light hits her face"
4. **See your photographer stats** — pattern report across all shots in a session
5. **Track progress** — compares scores to your previous session
6. **Share your stats card** — shareable image showing your scores and roast

---

## Tech Stack

| Layer | Tech |
|-------|------|
| Framework | Next.js 16 (App Router) |
| AI | Gemini 2.5 Flash (`@google/generative-ai`) |
| Styling | Tailwind CSS v4, comic-book design system |
| Fonts | Bangers (display), Nunito (body) |
| Analytics | Vercel Analytics (page views) + Vercel KV (custom counters) |
| Deployment | Vercel |
| Image analysis | Canvas API (color palette, brightness zones, EXIF via exifr) |

---

## Project Structure

```
src/
├── app/
│   ├── page.tsx              # Upload screen
│   ├── processing/           # Analysis in progress
│   ├── results/              # Per-photo results + summary
│   ├── admin/                # Analytics dashboard (/admin)
│   └── api/
│       ├── analyze/          # Per-photo AI analysis
│       └── patterns/         # Cross-photo pattern report
├── components/
│   ├── comic/                # ComicPanel, SpeechBubble, ChapterNav, ActionBurst
│   ├── analysis/             # ImageWithGrid, MetadataRow, ExposureBar, ColorPalette, ImprovementSteps
│   ├── summary/              # PatternSummary
│   └── upload/               # UploadZone
├── context/
│   └── AnalysisContext.tsx   # Global state, API calls, sessionId
├── lib/
│   ├── claude.ts             # Gemini API calls (analyzeImage, analyzePatterns)
│   ├── analytics.ts          # Vercel KV tracking helpers
│   ├── colorAnalysis.ts      # Canvas-based color palette + brightness zones
│   ├── exif.ts               # EXIF extraction via exifr
│   ├── shareCard.ts          # Share card image generation (canvas)
│   ├── storage.ts            # localStorage session history
│   └── utils.ts              # scoreColor, misc helpers
└── types/
    └── index.ts              # Shared TypeScript types
```

---

## Analytics

Custom analytics dashboard at `/admin`:
- Photos analyzed, sessions, unique users (HyperLogLog — no PII)
- Today + last 7 days breakdowns
- Average scores across composition / exposure / color / sharpness / creativity
- Error rate tracking

Backed by **Vercel KV** (Redis). All KV calls are fire-and-forget — analytics failures never affect the main app.

---

## Key Design Decisions

**Why Gemini 2.5 Flash?** Fast enough for real-time use, vision-capable, generous free tier.

**Why `{observation, fix}` improvements?** Forces the model to name a specific visible element before giving advice. Prevents generic responses like "improve your composition."

**Brightness zones (3×3 grid):** Canvas pass divides the image into 9 zones and classifies each as dark/medium/bright/blown. Passed to the AI so it can say "the top-right zone is clipping" instead of just "12% blown highlights."

**SessionId via UUID:** Random ID generated per analysis session, sent in every API call. Used for HyperLogLog unique user counting — no personal data stored anywhere.

**Comic-book design system:** `border-3`, halftone backgrounds, Bangers font, `shadow-panel` — all implemented as Tailwind utilities. Keeps the UI fun and opinionated.

---

## Setup

### Prerequisites
- Node.js 18+
- Google AI API key (Gemini)
- Vercel account (for KV + Analytics)

### Local Development

```bash
npm install
```

Create `.env.local`:
```
GOOGLE_API_KEY=your_key_here
```

```bash
npm run dev
```

### Vercel Setup (one-time)
1. Deploy: `vercel --prod`
2. Vercel Dashboard → Storage → Create KV database → Connect to project
3. Redeploy to pick up KV env vars
4. Vercel Dashboard → Analytics → Enable
5. Vercel Dashboard → Speed Insights → Enable *(when added)*

---

## Version History

### v1.0 — April 2026
Initial release.

**Features shipped:**
- Photo upload (1–5 images)
- Per-photo AI analysis: composition, exposure, color, sharpness, creativity
- Specific improvements using `{observation, fix}` structure
- Spatial brightness zone analysis (3×3 grid) for contextual exposure feedback
- Comic-book UI with chapter-based navigation
- Roast line + photo description per shot
- Rule of thirds grid overlay on photos
- Pattern report across all photos in a session
- Progress comparison vs previous session (localStorage)
- Share card generation (canvas → PNG)
- EXIF metadata display (camera, lens, ISO, aperture, shutter speed)
- Color palette visualization
- Analytics dashboard at `/admin` (Vercel KV)
- Vercel Analytics for page view tracking
- Retry logic on Gemini API calls (1 retry, 1s delay)
- Prominent "Check Your Stats" CTA on results page

---

## Future Ideas

- [ ] Speed Insights integration (`@vercel/speed-insights`)
- [ ] Subject type input (portrait / landscape / street / macro) for more targeted feedback
- [ ] Before/after comparison mode
- [ ] Weekly progress email digest
- [ ] PWA / installable app
- [ ] Social sharing with leaderboard
- [ ] Admin password protection (`ADMIN_SECRET` env var)
- [ ] Tiered scoring badges (Beginner / Intermediate / Pro)
- [ ] Expanded session history (currently only stores 1 previous session)
- [ ] A/B test the gentler score (Dec 2026 lift): does it bring people back? Set `SCORE_LIFT_TEST = true` in `src/lib/scoreWeights.ts` to split devices 50/50 for good (lifted vs raw scores on the roast card; each device's arm is already logged with its first score in `a:firstscore`). Then add a "back within 7 days: lifted vs raw" row to Go live (`src/evals/analytics.ts`). Decide first how battles between two arms should show scores (today they always use the lift). Needs a few weeks of traffic to read.
