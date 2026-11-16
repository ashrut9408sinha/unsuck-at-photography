// The roast score formula's weights, shared by the server (lib/claude.ts) and the card's breakdown.
export const SCORE_WEIGHTS = { moment: 0.30, composition: 0.25, light: 0.15, color: 0.10, sharpness: 0.10, creativity: 0.10 } as const;
export const WEAKEST_LINK_GAP = 3.5;
