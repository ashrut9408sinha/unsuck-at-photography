import { ExifData } from '@/types';

interface MetadataRowProps {
  exif: ExifData;
}

function Badge({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex-1 min-w-0 bg-ink/5 rounded-sm px-2 py-2 text-center">
      <div className="font-body font-black text-[9px] tracking-widest text-ink/40 uppercase">{label}</div>
      <div className="font-body font-black text-lg text-ink leading-tight mt-0.5">{value}</div>
      {note && <div className="font-body text-[9px] text-ink/40 mt-0.5">{note}</div>}
    </div>
  );
}

export default function MetadataRow({ exif }: MetadataRowProps) {
  if (!exif.hasExif) {
    return (
      <div className="text-center py-3 font-body text-xs text-ink/40 border border-dashed border-ink/20 rounded">
        No camera info found — was this a screenshot or shared photo?
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {exif.camera && (
        <p className="font-body text-xs text-ink/50 text-center">
          {exif.camera}{exif.lens ? ` · ${exif.lens}` : ''}
        </p>
      )}
      <div className="flex gap-1.5">
        <Badge
          label="ISO"
          value={exif.iso ? String(exif.iso) : '—'}
          note={exif.iso ? (exif.iso > 1600 ? 'high' : exif.iso > 400 ? 'medium' : 'low') : undefined}
        />
        <Badge
          label="Speed"
          value={exif.shutterSpeed ?? '—'}
          note={exif.shutterSpeedRaw ? (exif.shutterSpeedRaw < 1 / 60 ? 'fast' : 'slow') : undefined}
        />
        <Badge
          label="f-stop"
          value={exif.aperture ? `f/${exif.aperture}` : '—'}
          note={exif.aperture ? (exif.aperture < 2.8 ? 'blurry BG' : exif.aperture > 8 ? 'sharp BG' : 'medium') : undefined}
        />
        {exif.focalLength && (
          <Badge
            label="Zoom"
            value={`${exif.focalLength}mm`}
            note={exif.focalLength < 35 ? 'wide' : exif.focalLength > 85 ? 'tele' : 'normal'}
          />
        )}
      </div>
    </div>
  );
}
