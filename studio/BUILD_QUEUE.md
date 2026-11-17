# Build queue for Unsuck

Written by Studio. Implement each item, then mark it built in studio/instructions.json.

## Instructions (6)
- [ ] **Critique agent** (`roast_deep`, imwkywh4v): Ensure the top fix contains image-specific details and novel phrasing to prevent generating repetitive or templated recommendations across roasts. (from research: Eval run 2026-11-17: 25% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwkywi59): Explicitly require that the three suggested fixes each target a distinct, predefined category such as lighting, composition, posing, or camera settings. (from research: Eval run 2026-11-17: 25% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwkywixy): Ground all observations strictly in visible elements of the provided image, prohibiting speculative or generic assumptions about unseen actions and subjects. (from research: Eval run 2026-11-17: 25% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwkywjen): Write a completely bespoke top fix that directly references unique visual elements of the specific photo, strictly avoiding recycled templates or boilerplate phrasing. (from research: Eval run 2026-11-17: 25% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwkywjtf): Ensure the three suggested fixes each target an entirely different domain, specifically selecting exactly one fix from three distinct categories such as lighting, composition, and subject posing. (from research: Eval run 2026-11-17: 25% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwkywka6): Verify that every observation and roast line accurately describes elements genuinely visible in the image rather than hallucinating generic photo flaws. (from research: Eval run 2026-11-17: 25% pass over 12 roasts)

## Draft edits that need code (2)
- `b_pick` enabled: undefined → false
- `b_pick` enabled: false → true
