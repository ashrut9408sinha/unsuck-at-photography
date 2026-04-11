import { ExifData } from '@/types';

interface MetadataRowProps {
  exif: ExifData;
}

function Badge({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex-1 min-w-0 border-2 border-ink bg-white p-2 text-center">
      <div className="font-display text-xs text-ink/60 uppercase tracking-wide">{label}</div>
      <div className="font-display text-xl text-ink leading-tight">{value}</div>
      {note && <div className="text-xs text-ink/50 font-body mt-0.5">{note}</div>}
    </div>
  );
}

export default function MetadataRow({ exif }: MetadataRowProps) {
  if (!exif.hasExif) {
    return (
      <div className="text-center py-3 font-body text-ink/60 text-sm border-2 border-dashed border-ink/30 rounded">
        No camera info found — was this a screenshot or shared photo?
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {exif.camera && (
        <div className="font-body text-sm text-ink/70 text-center">
          📷 {exif.camera}
          {exif.lens ? ` · ${exif.lens}` : ''}
        </div>
      )}
      <div className="flex gap-2">
        <Badge
          label="ISO"
          value={exif.iso ? String(exif.iso) : '—'}
          note={exif.iso ? (exif.iso > 1600 ? 'high (noisy)' : exif.iso > 400 ? 'medium' : 'low (clean)') : undefined}
        />
        <Badge
          label="Speed"
          value={exif.shutterSpeed ?? '—'}
          note={exif.shutterSpeedRaw ? (exif.shutterSpeedRaw < 1 / 60 ? 'fast' : 'slow (hold still!)') : undefined}
        />
        <Badge
          label="Opening"
          value={exif.aperture ? `f/${exif.aperture}` : '—'}
          note={exif.aperture ? (exif.aperture < 2.8 ? 'blurry BG' : exif.aperture > 8 ? 'sharp BG' : 'medium') : undefined}
        />
        {exif.focalLength && (
          <Badge
            label="Zoom"
            value={`${exif.focalLength}mm`}
            note={exif.focalLength < 35 ? 'wide' : exif.focalLength > 85 ? 'telephoto' : 'normal'}
          />
        )}
      </div>
    </div>
  );
}
