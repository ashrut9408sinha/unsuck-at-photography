'use client';

// Every picked photo goes through here first, so the rest of the app only ever sees formats the browser can draw.
// iPhones save HEIC/HEIF, which only Safari decodes; everyone else gets a JPEG converted on the phone.

export class PhotoFormatError extends Error {
  constructor() { super('This photo’s format didn’t open. Try a JPEG, or take a screenshot of it.'); }
}

const isHeic = (f: File) => /image\/hei[cf]/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);

async function canDecode(f: File): Promise<boolean> {
  try { const b = await createImageBitmap(f); b.close(); return true; } catch { /* try <img> next */ }
  return new Promise(resolve => {
    const img = new Image(); const url = URL.createObjectURL(f);
    img.onload = () => { URL.revokeObjectURL(url); resolve(img.naturalWidth > 0); };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(false); };
    img.src = url;
  });
}

// Checked the moment a photo is picked, so a bad file is caught on the spot, not three screens later
export async function normalizePhoto(file: File): Promise<File> {
  if (await canDecode(file)) return file;
  if (!isHeic(file)) throw new PhotoFormatError();
  try {
    const heic2any = (await import('heic2any')).default; // only downloaded when a HEIC shows up
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
    const blob = Array.isArray(out) ? out[0] : out;
    return new File([blob], file.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' });
  } catch {
    throw new PhotoFormatError();
  }
}
