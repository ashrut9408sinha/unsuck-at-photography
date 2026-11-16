'use client';

export interface ShareData {
  roastLine: string;
  overallScore: number;
  compositionScore: number;
  exposureLabel: string;
  colorMood: string;
  improvements: Array<{ observation: string; fix: string }>;
  personaLabel?: string;
}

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
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s?\S+$/, '') + '…';
  }

  let y = startY;
  for (const l of lines) {
    ctx.fillText(l, x, y);
    y += lineH;
  }
  return y;
}

export async function generateShareCard(imageUrl: string, data: ShareData): Promise<File> {
  await document.fonts.ready;

  const W = 1080;
  const H = 1350;
  const PAD = 52;
  const IW = W - PAD * 2;

  // Circulus palette
  const BONE = '#E9E3D5';
  const NEAR_BLACK = '#16130F';
  const ORANGE = '#E14A1E';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Background — bone
  ctx.fillStyle = BONE;
  ctx.fillRect(0, 0, W, H);

  // Left vertical orange bar
  ctx.fillStyle = ORANGE;
  ctx.fillRect(0, 0, 8, H);

  // Header
  const headerY = 52;
  ctx.fillStyle = NEAR_BLACK;
  ctx.font = `700 52px "Zilla Slab", Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('UNSUCK AT PHOTOGRAPHY', PAD + 16, headerY);

  // Dotted rule
  ctx.strokeStyle = `rgba(22,19,15,0.25)`;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(PAD, headerY + 70);
  ctx.lineTo(W - PAD, headerY + 70);
  ctx.stroke();
  ctx.setLineDash([]);

  // Photo
  const photoY = headerY + 88;
  const photoH = 480;
  const photoW = IW;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = imageUrl;
  await new Promise<void>((res) => { img.onload = () => res(); img.onerror = () => res(); });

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

  // Score badge — bottom right of photo
  const bW = 180, bH = 68;
  const bX = PAD + photoW - bW;
  const bY = photoY + photoH - bH;
  ctx.fillStyle = NEAR_BLACK;
  ctx.fillRect(bX, bY, bW, bH);
  ctx.fillStyle = ORANGE;
  ctx.font = `700 44px "Zilla Slab", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${data.overallScore.toFixed(1)} / 10`, bX + bW / 2, bY + bH / 2);

  // Persona badge
  if (data.personaLabel) {
    ctx.fillStyle = `rgba(22,19,15,0.08)`;
    ctx.fillRect(PAD, bY, bX - PAD - 8, bH);
    ctx.fillStyle = ORANGE;
    ctx.font = `600 20px "Archivo", Arial, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`● ${data.personaLabel.toUpperCase()}`, PAD + 12, bY + bH / 2);
  }

  // Dotted rule
  const divY = photoY + photoH + 32;
  ctx.strokeStyle = `rgba(22,19,15,0.2)`;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(PAD, divY);
  ctx.lineTo(W - PAD, divY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Roast line
  const roastY = divY + 28;
  ctx.fillStyle = NEAR_BLACK;
  ctx.font = `italic 700 32px "Zilla Slab", Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('“', PAD, roastY);
  ctx.font = `italic 400 28px "Zilla Slab", Georgia, serif`;
  const roastEndY = drawWrapped(ctx, data.roastLine, PAD + 28, roastY + 4, IW - 40, 42, 3);

  // Dotted rule
  const div2Y = roastEndY + 24;
  ctx.strokeStyle = `rgba(22,19,15,0.2)`;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(PAD, div2Y);
  ctx.lineTo(W - PAD, div2Y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Fixes header
  ctx.fillStyle = `rgba(22,19,15,0.4)`;
  ctx.font = `600 22px "Archivo", Arial, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('YOUR FIXES', PAD, div2Y + 28);

  // Fix items
  let fixY = div2Y + 60;
  const impItems = data.improvements.slice(0, 3);

  impItems.forEach((item, i) => {
    const num = String(i + 1).padStart(2, '0');

    ctx.fillStyle = ORANGE;
    ctx.font = `700 32px "Zilla Slab", Georgia, serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(num, PAD, fixY);

    const textX = PAD + 52;
    const textW = IW - 52;

    ctx.fillStyle = `rgba(22,19,15,0.4)`;
    ctx.font = `400 20px "Archivo", Arial, sans-serif`;
    drawWrapped(ctx, item.observation, textX, fixY, textW, 28, 1);

    ctx.fillStyle = NEAR_BLACK;
    ctx.font = `600 22px "Archivo", Arial, sans-serif`;
    const endY = drawWrapped(ctx, item.fix, textX, fixY + 30, textW, 32, 2);
    fixY = Math.max(endY + 20, fixY + 90);
  });

  // Footer
  const footerY = H - 72;
  ctx.strokeStyle = `rgba(22,19,15,0.15)`;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(PAD, footerY);
  ctx.lineTo(W - PAD, footerY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = ORANGE;
  ctx.font = `700 24px "Zilla Slab", Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('unsuck-at-photography.vercel.app', PAD, footerY + 36);

  ctx.fillStyle = `rgba(22,19,15,0.3)`;
  ctx.font = `400 20px "Archivo", Arial, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText('Roast your shots. Improve your eye.', W - PAD, footerY + 36);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(new File([blob!], 'photographer-stats.png', { type: 'image/png' })),
      'image/png'
    );
  });
}
