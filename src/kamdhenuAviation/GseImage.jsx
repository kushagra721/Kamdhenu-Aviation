import React from 'react';
import Box from '@mui/material/Box';
import { GSE_IMAGES, GSE_IMAGE_DIR } from './gseImages';

/**
 * One image frame on the landing page — a real photo once you supply one, a
 * labelled placeholder until then.
 *
 * RESOLUTION ORDER
 *   1. `url` on the manifest slot (absolute, e.g. a CDN)
 *   2. a file in `src/assets/gse/` whose name matches the slot's `file`
 *   3. the placeholder, which prints the exact path to drop the file at
 *
 * `import.meta.glob` is what makes step 2 need no code change: Vite resolves
 * the whole folder at build time, so adding `hero-apron.jpg` is the entire
 * task of filling the hero. `eager` keeps it synchronous — these are
 * above-the-fold hero images and a promise per frame would flash empty boxes.
 *
 * THE FRAME RESERVES ITS SPACE BEFORE THE IMAGE LOADS. `w`/`h` set an
 * `aspect-ratio`, so the layout is stable whether the photo is present, still
 * downloading, or absent entirely — without that the page reflows as each
 * photo arrives, which is both ugly and a Core Web Vitals penalty.
 */

// Every candidate file in the drop folder, keyed by its full path.
const FILES = import.meta.glob('../assets/gse/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
  import: 'default',
});

/** Basename without extension -> resolved URL. */
const BY_NAME = Object.entries(FILES).reduce((acc, [path, url]) => {
  const name = path.split('/').pop().replace(/\.[^.]+$/, '');
  acc[name] = url;
  return acc;
}, {});

/** Resolves a manifest slot to a usable src, or null when none exists yet. */
export function resolveGseImage(slot) {
  if (!slot) return null;
  if (slot.url) return slot.url;
  return BY_NAME[slot.file] || null;
}

/** True when at least one real photo has been supplied — lets the page show a
 *  single "add your photos" hint instead of repeating it on every frame. */
export const hasAnyGseImage = Object.keys(BY_NAME).length > 0;

function Placeholder({ slot, rounded }) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: 'absolute',
        inset: 0,
        borderRadius: rounded,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1,
        px: 2,
        textAlign: 'center',
        color: 'rgba(255,255,255,0.92)',
        // Reads as a deliberate part of the design rather than a broken image:
        // brand-navy panel, faint apron hatching, dashed "drop here" edge.
        background:
          'linear-gradient(135deg, #0d2f5e 0%, #123f7d 55%, #0a4da3 100%)',
        backgroundImage: `
          repeating-linear-gradient(135deg, rgba(255,255,255,0.045) 0 12px, transparent 12px 24px),
          linear-gradient(135deg, #0d2f5e 0%, #123f7d 55%, #0a4da3 100%)`,
        border: '1px dashed rgba(255,255,255,0.34)',
        overflow: 'hidden',
      }}
    >
      <Box
        component="svg"
        viewBox="0 0 24 24"
        sx={{ width: 26, height: 26, opacity: 0.75, flexShrink: 0 }}
      >
        <path
          d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path d="m4 16 4.5-4.5 3 3L15 11l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="9" cy="9" r="1.4" fill="currentColor" />
      </Box>

      <Box sx={{ fontSize: 13, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
        {slot.label}
      </Box>
      <Box
        sx={{
          fontSize: 11,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          opacity: 0.8,
          wordBreak: 'break-all',
          lineHeight: 1.5,
        }}
      >
        {GSE_IMAGE_DIR}/{slot.file}.jpg
      </Box>
      <Box sx={{ fontSize: 11, opacity: 0.62 }}>
        {slot.w} × {slot.h}
      </Box>
    </Box>
  );
}

export default function GseImage({
  name, // key into GSE_IMAGES
  rounded = '18px',
  sx,
  /** Above-the-fold frames pass `priority` so they are NOT lazily loaded —
   *  lazy-loading the hero delays the largest paint on the page. */
  priority = false,
  children, // optional overlay content (badges, captions)
}) {
  const slot = GSE_IMAGES[name];
  if (!slot) return null;
  const src = resolveGseImage(slot);

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        aspectRatio: `${slot.w} / ${slot.h}`,
        borderRadius: rounded,
        overflow: 'hidden',
        bgcolor: '#0d2f5e',
        ...sx,
      }}
    >
      {src ? (
        <Box
          component="img"
          src={src}
          alt={slot.alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : undefined}
          sx={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      ) : (
        <Placeholder slot={slot} rounded={rounded} />
      )}
      {children}
    </Box>
  );
}
