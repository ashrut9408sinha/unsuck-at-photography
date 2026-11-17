# Build queue for Unsuck

Written by Studio. Implement each item, then mark it built in studio/instructions.json.

## Instructions (6)
- [ ] **Critique agent** (`roast_deep`, imwk9dewo): Enforce that the three required fixes are drawn from three distinct, non-overlapping category areas and generate unique, image-specific wording for the top fix rather than reusing template text. (from research: Eval run 2026-11-17: 17% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwk9dfgj): Select fix concepts strictly verbatim from the authorized concept library, ensuring the list of valid terms (including exact phrasing for exposure and blur) is explicitly referenced. (from research: Eval run 2026-11-17: 17% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwk9dg0f): Ground the critique strictly in the actual visible contents of the provided image, verifying that every element, subject, and scene detail exists in the photo before generating any observations or roasts. (from research: Eval run 2026-11-17: 17% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwk9dh7h): Mandate that the top fix is original and custom-written for the specific photo rather than reusing boilerplate phrasing or patterns from past critiques. (from research: Eval run 2026-11-17: 17% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwk9di1j): Require each of the three fixes to map to an exact, approved concept name from the library and guarantee they are drawn from three distinct conceptual areas. (from research: Eval run 2026-11-17: 17% pass over 12 roasts)
- [ ] **Critique agent** (`roast_deep`, imwk9dily): Ensure the critic strictly analyzes and grounds all roast lines and visible fix details directly in the input image provided to prevent hallucinating completely different scenes. (from research: Eval run 2026-11-17: 17% pass over 12 roasts)

## Draft edits that need code (0)
_none_
