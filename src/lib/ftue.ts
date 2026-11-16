import type { Criteria, RoastFrame, RoastMove } from '@/lib/claude';

// First-time page: four of Ashrut's own favourite shots (from the after-images exhibition), judged once by the
// live Judge (score formula + concept library, 2026-11-17) and frozen here, so the page costs nothing to show.
// Source: reports/ftue-critiques.json.
export interface FtueShot {
  id: string; src: string; score: number; criteria?: Criteria; roast: string; fix: string; concept?: string;
  more: Array<{ concept?: string; fix: string }>; move?: RoastMove; frame?: RoastFrame;
}

export const FTUE_SHOTS: FtueShot[] = [
  {
    "id": "1a100b0eff",
    "src": "/ftue/1a100b0eff.jpg",
    "score": 7.5,
    "criteria": {
      "moment": 7,
      "composition": 8,
      "light": 7,
      "color": 8,
      "sharpness": 7,
      "creativity": 8
    },
    "roast": "My man matched his shirt to the mustard gallery walls so hard he became part of the exhibit.",
    "fix": "Take a half-step to your right so the ceiling pipes, the projector, the person's head, and the floor line all stack into one clean vertical spine.",
    "concept": "Symmetry and patterns",
    "more": [
      {
        "concept": "Blown highlights",
        "fix": "Tap the bright projection screen on your phone to set exposure there and pull down the brightness slider slightly so the illustration holds its colour."
      },
      {
        "concept": "Straighten and perspective",
        "fix": "Use the vertical perspective slider in your editing app to make the outer frame edges run dead parallel to the borders of the photo."
      }
    ],
    "move": {
      "action": "step",
      "dir": "right",
      "target": [
        0.51,
        0.18
      ]
    },
    "frame": {
      "crop": [
        0.04,
        0.04,
        0.94,
        0.92
      ],
      "technique": "symmetry",
      "why": "Centres the hallway spine and trims the cut-off outer frames"
    }
  },
  {
    "id": "840722e387",
    "src": "/ftue/840722e387.jpg",
    "score": 6.4,
    "criteria": {
      "moment": 7,
      "composition": 6,
      "light": 7,
      "color": 7,
      "sharpness": 4,
      "creativity": 6
    },
    "roast": "You two look like you are about to skip stones, but the sunset reflection is trying to summon a UFO right between you.",
    "fix": "Crouch down to get your camera closer to the ground so their entire bodies are framed cleanly against the bright, glowing water.",
    "concept": "Backlight",
    "more": [
      {
        "concept": "Lens smudge",
        "fix": "Give your phone lens a quick wipe with your shirt before shooting straight into a bright sunset."
      },
      {
        "concept": "Cut the clutter",
        "fix": "Tilt your lens down slightly or crop in from the top to end the frame inside the dark treeline."
      }
    ],
    "move": {
      "action": "crouch",
      "dir": "down",
      "target": [
        0.5,
        0.75
      ]
    },
    "frame": {
      "crop": [
        0.08,
        0.06,
        0.84,
        0.88
      ],
      "technique": "cut the clutter",
      "why": "Removes the distracting top skyline and tightens focus on the playful silhouettes."
    }
  },
  {
    "id": "39e73287d0",
    "src": "/ftue/39e73287d0.jpg",
    "score": 5.9,
    "criteria": {
      "moment": 6,
      "composition": 5,
      "light": 6,
      "color": 7,
      "sharpness": 7,
      "creativity": 5
    },
    "roast": "That red sleeve is yelling louder than the dandelion seed head against this moody gray sky.",
    "fix": "Raise the camera slightly so the white dandelion sits against the dark green pine trees on the left instead of the bright sky.",
    "concept": "Colour contrast",
    "more": [
      {
        "concept": "Cut the clutter",
        "fix": "Step up to the rope and hold your hand out over the flowers so the barrier falls completely below the bottom edge of the frame."
      },
      {
        "concept": "Timing",
        "fix": "Grab a full dandelion, blow gently on the seeds, and hold down the shutter for a burst as they float away into the purple field."
      }
    ],
    "move": {
      "action": "rise",
      "dir": "up",
      "target": [
        0.49,
        0.38
      ]
    },
    "frame": {
      "crop": [
        0.1,
        0.18,
        0.85,
        0.65
      ],
      "technique": "cut the clutter",
      "why": "Cuts the tourist rope and excess sky to focus on the flowers."
    }
  },
  {
    "id": "4b8be598ef",
    "src": "/ftue/4b8be598ef.jpg",
    "score": 6.2,
    "criteria": {
      "moment": 6,
      "composition": 6,
      "light": 6,
      "color": 7,
      "sharpness": 7,
      "creativity": 6
    },
    "roast": "You managed to make two tiny cups of chai look like dramatic crime scene evidence on a granite kitchen island.",
    "fix": "Slide that metal dish out of the way or nudge your camera an inch to the right before you click.",
    "concept": "Cut the clutter",
    "more": [
      {
        "concept": "Blown highlights / clipped sky",
        "fix": "Tap the bright part of the hand on your screen and slide the exposure brightness down just a touch."
      },
      {
        "concept": "Expression and gesture",
        "fix": "Have your friend bring their other hand toward the second cup so both cups feel part of the action."
      }
    ],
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
        0,
        0.92,
        0.92
      ],
      "technique": "cut the clutter",
      "why": "Trims out the distracting metal plate on the left edge."
    }
  }
];
