import type { RoastFrame, RoastMove } from '@/lib/claude';

// First-time page: four of Ashrut's own favourite shots (from the after-images exhibition), judged once by the
// live Judge on 2026-11-17 and frozen here, so the page costs nothing to show. Regenerate with reports/ftue-critiques.json.
export interface FtueShot { id: string; src: string; score: number; roast: string; fix: string; move?: RoastMove; frame?: RoastFrame }

export const FTUE_SHOTS: FtueShot[] = [
  {
    "id": "1a100b0eff",
    "src": "/ftue/1a100b0eff.jpg",
    "score": 8,
    "roast": "You matched your shirt to the entire gallery walls, but couldn't quite manage to sit dead center on that bench.",
    "fix": "Tilt your lens down slightly or crop the top so the framed prints lead straight to the screen without the industrial clutter.",
    "move": {
      "action": "tilt",
      "dir": "down",
      "target": [
        0.51,
        0.14
      ]
    },
    "frame": {
      "crop": [
        0.05,
        0.18,
        0.9,
        0.82
      ],
      "technique": "symmetry",
      "why": "Cuts the industrial ceiling pipes to lock in clean gallery symmetry."
    }
  },
  {
    "id": "840722e387",
    "src": "/ftue/840722e387.jpg",
    "score": 6,
    "roast": "You two look like cryptids caught on a blurry lake cam trying to reenact Michael Jackson's Thriller.",
    "fix": "Crouch down low so their upper bodies rise into the bright sunlit patch of the lake for a crisp silhouette.",
    "move": {
      "action": "crouch",
      "dir": "down",
      "target": [
        0.49,
        0.72
      ]
    },
    "frame": {
      "crop": [
        0.15,
        0.16,
        0.72,
        0.82
      ],
      "technique": "fill the frame",
      "why": "Cuts distant buildings and centers the action under the sunbeam"
    }
  },
  {
    "id": "39e73287d0",
    "src": "/ftue/39e73287d0.jpg",
    "score": 6,
    "roast": "That little dandelion is fighting for its life against the moody storm clouds and an army of purple lupines.",
    "fix": "Rise up slightly and tilt your hand down so the dark green forest hill sits directly behind the puffball.",
    "move": {
      "action": "rise",
      "dir": "up",
      "target": [
        0.48,
        0.38
      ]
    },
    "frame": {
      "crop": [
        0.12,
        0.12,
        0.75,
        0.68
      ],
      "technique": "cut the clutter",
      "why": "Drops the tourist rope and tower so the flowers take over."
    }
  },
  {
    "id": "4b8be598ef",
    "src": "/ftue/4b8be598ef.jpg",
    "score": 5,
    "roast": "You managed to make those tiny metal cups of chai look like giant planetary craters on a granite moon.",
    "fix": "Slide that extra tableware out of the shot before you press the shutter so the focus stays on the cups.",
    "move": {
      "action": "step",
      "dir": "right",
      "target": [
        0.05,
        0.2
      ]
    },
    "frame": {
      "crop": [
        0.08,
        0.08,
        0.85,
        0.85
      ],
      "technique": "cut the clutter",
      "why": "Drops the distracting metal edges and locks onto the tea."
    }
  }
];
