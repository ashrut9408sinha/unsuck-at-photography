'use client';

export interface ShareData {
  roastLine: string;
  overallScore: number;
  compositionScore: number;
  exposureLabel: string;
  colorMood: string;
  improvements: Array<{ observation: string; fix: string }>;
}

/** Wraps text within maxW, draws each line, returns the Y after the last line. */
function drawWrapped(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxW: number,
  lineH: number,
  maxLines: number
): number {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && line !== lines[maxLines - 1]) {
    // Ellipsis on last line if truncated
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s?\S+$/, '') + '…';
  }

  let y = startY;
  for (const l of lines) {
    ctx.fillText(l, x, y);
    y += lineH;
  }
  return y;
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pct: number, trackColor: string, fillColor: string) {
  pill(ctx, x, y, w, h, trackColor);
  pill(ctx, x, y, Math.max(h, w * pct), h, fillColor);
}

export async function generateShareCard(imageUrl: string, data: ShareData): Promise<File> {
  await document.fonts.ready;

  const W = 1080;
  const H = 1350;
  const PAD = 52;
  const IW = W - PAD * 2; // inner width

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // ── Background ──────────────────────────────────────────
  ctx.fillStyle = '#111318';
  ctx.fillRect(0, 0, W, H);

  // Halftone dots
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let x = 14; x < W; x += 20) {
    for (let y = 14; y < H; y += 20) {
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ── Top bar ──────────────────────────────────────────────
  ctx.fillStyle = '#FFE000';
  ctx.fillRect(0, 0, W, 84);
  ctx.fillStyle = '#0D0D0D';
  ctx.font = `bold 46px Bangers, Impact, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('UNSUCK AT PHOTOGRAPHY', PAD, 42);

  // ── Photo ────────────────────────────────────────────────
  const photoY = 100;
  const photoH = 456;
  const photoW = IW;

  // Load image
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = imageUrl;
  await new Promise<void>((res) => { img.onload = () => res(); img.onerror = () => res(); });

  // Border (4px light)
  ctx.fillStyle = '#C8C5B8';
  ctx.fillRect(PAD - 4, photoY - 4, photoW + 8, photoH + 8);

  if (img.complete && img.naturalWidth > 0) {
    const scale = Math.max(photoW / img.naturalWidth, photoH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = PAD + (photoW - dw) / 2;
    const dy = photoY + (photoH - dh) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD, photoY, photoW, photoH);
    ctx.clip();
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  // Score badge — bottom-right corner of photo
  const bW = 164, bH = 64;
  const bX = PAD + photoW - bW;
  const bY = photoY + photoH - bH;
  ctx.fillStyle = '#FFE000';
  ctx.fillRect(bX, bY, bW, bH);
  ctx.fillStyle = '#0D0D0D';
  ctx.font = `bold 46px Bangers, Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${data.overallScore.toFixed(1)} / 10`, bX + bW / 2, bY + bH / 2);

  // ── Roast panel ──────────────────────────────────────────
  const roastY = photoY + photoH + 20;
  const roastH = 192;

  ctx.fillStyle = '#1E1F2A';
  ctx.fillRect(PAD, roastY, photoW, roastH);
  ctx.strokeStyle = '#3A3B4A';
  ctx.lineWidth = 2;
  ctx.strokeRect(PAD, roastY, photoW, roastH);

  // Quote mark
  ctx.fillStyle = '#FFE000';
  ctx.font = `bold 52px Bangers, Impact, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('"', PAD + 16, roastY + 10);

  ctx.fillStyle = '#E8E5D8';
  ctx.font = `600 28px Nunito, Arial, sans-serif`;
  ctx.textBaseline = 'top';
  drawWrapped(ctx, data.roastLine, PAD + 20, roastY + 52, photoW - 40, 40, 3);

  // ── Stats section ─────────────────────────────────────────
  const statsY = roastY + roastH + 28;

  ctx.fillStyle = '#C8C5B8';
  ctx.font = `bold 30px Bangers, Impact, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHOT BREAKDOWN', PAD, statsY + 14);

  // Horizontal rule
  ctx.fillStyle = 'rgba(200,197,184,0.15)';
  ctx.fillRect(PAD + 270, statsY + 14, IW - 270, 2);

  const statRows: { label: string; pct: number; valueStr: string; color: string }[] = [
    {
      label: 'COMPOSITION',
      pct: data.compositionScore / 10,
      valueStr: `${data.compositionScore.toFixed(1)}`,
      color: '#64B5F6',
    },
    {
      label: 'EXPOSURE',
      pct: data.exposureLabel === 'good' ? 0.9 : data.exposureLabel === 'unknown' ? 0.5 : 0.3,
      valueStr: data.exposureLabel.toUpperCase(),
      color: data.exposureLabel === 'good' ? '#6DCF72' : data.exposureLabel === 'unknown' ? '#FFE000' : '#FF5252',
    },
    {
      label: 'COLOR MOOD',
      pct: 1,
      valueStr: data.colorMood.toUpperCase(),
      color: '#FF9A6C',
    },
  ];

  const rowH = 46;
  const barLabelW = 210;
  const barTrackX = PAD + barLabelW;
  const barTrackW = IW - barLabelW - 160;
  const barValX = barTrackX + barTrackW + 16;

  statRows.forEach((row, i) => {
    const ry = statsY + 38 + i * rowH;
    const midY = ry + 14;

    ctx.fillStyle = 'rgba(200,197,184,0.55)';
    ctx.font = `400 22px Nunito, Arial, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.label, PAD, midY);

    if (row.label !== 'COLOR MOOD') {
      bar(ctx, barTrackX, midY - 8, barTrackW, 16, row.pct, 'rgba(255,255,255,0.08)', row.color);
    }

    ctx.fillStyle = row.color;
    ctx.font = `bold 22px Bangers, Impact, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.valueStr, barValX, midY);
  });

  // ── Improvements ─────────────────────────────────────────
  const impHeaderY = statsY + 38 + statRows.length * rowH + 20;

  ctx.fillStyle = '#C8C5B8';
  ctx.font = `bold 30px Bangers, Impact, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('HOW TO FIX IT', PAD, impHeaderY + 14);

  ctx.fillStyle = 'rgba(200,197,184,0.15)';
  ctx.fillRect(PAD + 230, impHeaderY + 14, IW - 230, 2);

  let impCurY = impHeaderY + 38;
  const impItems = data.improvements.slice(0, 3);

  impItems.forEach((item, i) => {
    const badgeSize = 36;
    const badgeY = impCurY + 2;

    // Badge
    ctx.fillStyle = '#FFE000';
    ctx.fillRect(PAD, badgeY, badgeSize, badgeSize);
    ctx.fillStyle = '#0D0D0D';
    ctx.font = `bold 24px Bangers, Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1}`, PAD + badgeSize / 2, badgeY + badgeSize / 2);

    const textX = PAD + badgeSize + 14;
    const textW = IW - badgeSize - 14;

    // Observation line (dimmer)
    ctx.fillStyle = 'rgba(200,197,184,0.50)';
    ctx.font = `400 20px Nunito, Arial, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    drawWrapped(ctx, item.observation, textX, impCurY, textW, 26, 1);

    // Fix line (bright, bold)
    ctx.fillStyle = 'rgba(232,229,216,0.92)';
    ctx.font = `600 23px Nunito, Arial, sans-serif`;
    const endY = drawWrapped(ctx, item.fix, textX, impCurY + 28, textW, 30, 2);
    impCurY = Math.max(endY + 12, impCurY + 72);
  });

  // ── Footer ───────────────────────────────────────────────
  const footerY = H - 68;
  ctx.fillStyle = 'rgba(200,197,184,0.12)';
  ctx.fillRect(PAD, footerY, IW, 1);

  ctx.fillStyle = '#FFE000';
  ctx.font = `bold 26px Bangers, Impact, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('unsuck-at-photography.vercel.app', PAD, footerY + 34);

  ctx.fillStyle = 'rgba(200,197,184,0.35)';
  ctx.font = `400 22px Nunito, Arial, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText('Roast your shots. Improve your eye.', W - PAD, footerY + 34);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(new File([blob!], 'photographer-stats.png', { type: 'image/png' })),
      'image/png'
    );
  });
}
