// What the Critique agent knows about photography: concepts it draws its fixes from.
// Kept compact (one line each) because it rides along in every critique prompt.
// area · concept: what to look for → the kind of fix it calls for

export const PHOTO_CONCEPTS = `COMPOSITION
- Subject placement: subject dead-centre with no reason → put it on a third, or centre it on purpose with symmetry
- Fill the frame: subject small, lots of nothing → step closer or crop in
- Cut the clutter: distracting objects, bright patches, edges pulling the eye → move them out, change angle, crop
- Mergers: a pole/tree/line growing out of a head or object → step sideways to separate them
- Leading lines: roads, rails, aisles, shadows → align them to point at the subject
- Frame within a frame: doors, windows, arches, branches → use them to enclose the subject
- Negative space: a quiet area that gives the subject room → leave more of it, especially in the direction the subject faces
- Horizon: tilted, or cutting the frame in half → level it; put it on a third (sky or land, choose one)
- Edges: limbs or heads cut at joints, things touching the border → give room or crop decisively
- Layers / depth: everything on one plane → add a foreground element, middle and background
- Symmetry and patterns: near-symmetry that's slightly off → commit to it fully, or break it with one element
- Balance and visual weight: everything heavy on one side → counter it, or move the subject
LIGHT
- Direction: flat front light (flash) → turn the subject toward side light or a window
- Backlight: face dark against bright sky/window → expose for the face, swap sides, or go full silhouette on purpose
- Hard midday light: harsh shadows, squinting → find open shade, or wait for golden hour
- Golden / blue hour: warm low light available → shoot then, put the light behind or beside the subject
- Mixed light: orange bulbs + blue daylight fighting → pick one source, or set white balance to it
- Light on the subject: subject in shadow while background is lit → move the subject into the light
EXPOSURE & SETTINGS (use the EXIF when given)
- Underexposed / crushed shadows → tap to expose on the subject, raise exposure, or find more light
- Blown highlights / clipped sky → lower exposure, expose for the bright part, or use HDR
- Motion blur from slow shutter (handheld slower than ~1/60s, or 1/focal length) → brace, raise ISO, or use night mode on a tripod
- Freezing motion: moving subject smeared → faster shutter, ~1/250s+ for people, 1/1000s for sport
- Noise / grain: high ISO (3200+) in low light → move toward light, steady the phone for a slower shutter
- Depth of field: background as sharp as the subject → portrait mode / wider aperture, or more distance subject↔background
COLOUR & TONE
- White balance: a colour cast (orange indoors, blue shade) → set WB or correct it in the edit
- Colour harmony: clashing colours → reframe to a limited palette, or go black-and-white
- Colour contrast: subject the same colour as the background → find a background that contrasts
- Tonal range (B&W): flat grey with no true blacks/whites → add contrast, deepen blacks
FOCUS & SHARPNESS
- Missed focus: background sharp, subject soft → tap the subject to focus, lock focus
- Camera shake: everything slightly soft → hold with both hands, exhale, burst mode
- Lens smudge: hazy glow over bright lights → wipe the lens
MOMENT & STORY
- Timing: blink, mid-word, awkward pose → shoot a burst, wait for the gesture or the peak
- Expression and gesture: stiff, posed → talk to them, shoot candidly between poses
- A story element: nothing hints at place or feeling → include one detail that says where or why
- Human element: an empty scene that needs scale or life → wait for a person to walk into the frame
PERSPECTIVE
- Eye level: everything shot from standing height → crouch, go low, or shoot from above
- Subject's eye level: kids, pets, food → get down to their height (or 45° for food)
- Distance and lens: wide lens close to faces distorts → step back and zoom/crop, use 2x for portraits
EDITING
- Crop: a better photo inside this one → crop to it
- Straighten and perspective: converging verticals in architecture → straighten in the edit
- Selective edits: subject too dark compared to the scene → brighten the subject only, lift shadows
- Restraint: over-saturated, heavy HDR or filters → pull it back toward natural`;

// Exact concept names and their area, parsed from the library above (used by the critic's prompt, the server and evals)
export const CONCEPTS: Array<{ name: string; area: string }> = (() => {
  const out: Array<{ name: string; area: string }> = []; let area = '';
  for (const line of PHOTO_CONCEPTS.split('\n')) {
    if (/^[A-Z&]/.test(line)) area = line.replace(/\s*\(.*$/, '').trim();
    const m = line.match(/^- ([^:→(]+)/); if (m) out.push({ name: m[1].trim(), area });
  }
  return out;
})();

// Snap a returned concept to the library's exact name (case, partial names, "a / b" variants)
export function canonicalConcept(raw?: string): { name?: string; area?: string } {
  if (!raw) return {};
  const r = raw.toLowerCase().trim();
  const hit = CONCEPTS.find(c => c.name.toLowerCase() === r)
    ?? CONCEPTS.find(c => c.name.toLowerCase().startsWith(r) || r.startsWith(c.name.toLowerCase()))
    ?? CONCEPTS.find(c => c.name.toLowerCase().split(' / ').some(p => r.includes(p) || p.includes(r)));
  return hit ? { name: hit.name, area: hit.area } : { name: raw };
}
