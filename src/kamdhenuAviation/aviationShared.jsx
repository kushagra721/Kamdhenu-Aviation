import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

/* ---------- shared helpers for the Kamdhenu Aviation landing ---------- */

/** Smooth-scroll to an in-page section id (offset handled by scroll-margin on sections). */
export function scrollToSection(id) {
  const el = document.getElementById(id);
  if (el) {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }
}

/** True when the OS asks for reduced motion — used to skip decorative animations. */
export function usePrefersReducedMotion() {
  const [reduce, setReduce] = React.useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  React.useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReduce(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduce;
}

/** IntersectionObserver hook — returns [ref, inView]; fires once. */
export function useInView(options = { threshold: 0.25 }) {
  const ref = React.useRef(null);
  const [inView, setInView] = React.useState(false);
  React.useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }
    const obs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setInView(true);
        obs.disconnect();
      }
    }, options);
    obs.observe(node);
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [ref, inView];
}

/* ---------- brand tokens ----------
 * One place for the palette the whole landing page shares, so a colour change
 * is a single edit rather than a search across ten section files. */
export const BRAND = {
  navy: '#08203f',
  navyDeep: '#061729',
  blue: '#0a4da3',
  blueLight: '#2196f3',
  sky: '#e8f2ff',
  grey: '#5b7a9d',
  slate: '#4d6584',
  ink: '#0a2a52',
  /** Accent for CTAs — amber reads as "action" against all that aviation blue
   *  and is the one warm colour on the page, so it never competes. */
  accent: '#f5a524',
  accentDeep: '#d98a0b',
  line: 'rgba(255,255,255,0.12)',
};

/**
 * Scroll-reveal wrapper: fades + lifts its children the first time they enter
 * the viewport.
 *
 * CSS transition rather than an animation library — Framer Motion is not a
 * dependency of this project and adding ~50KB for a fade would cost more than
 * it buys on a marketing page. Honours `prefers-reduced-motion` by rendering
 * the final state immediately, so the content is never withheld from someone
 * who asked for less movement.
 */
export function Reveal({ children, delay = 0, y = 22, sx }) {
  const [ref, inView] = useInView({ threshold: 0.15 });
  const reduce = usePrefersReducedMotion();
  const shown = inView || reduce;
  return (
    <Box
      ref={ref}
      sx={{
        opacity: shown ? 1 : 0,
        transform: shown ? 'none' : `translateY(${y}px)`,
        transition: reduce
          ? 'none'
          : `opacity 620ms cubic-bezier(0.22,1,0.36,1) ${delay}ms, transform 620ms cubic-bezier(0.22,1,0.36,1) ${delay}ms`,
        ...sx,
      }}
    >
      {children}
    </Box>
  );
}

/**
 * Counts from 0 to `target` once the element is on screen.
 *
 * Driven by requestAnimationFrame against a timestamp, not by a fixed
 * increment per tick: a step-based counter runs at a different speed on a
 * 120Hz display than on a 60Hz one, and drops frames under load. This always
 * takes `duration` regardless. Reduced motion jumps straight to the number.
 */
export function useCountUp(target, { duration = 1600 } = {}) {
  const [ref, inView] = useInView({ threshold: 0.4 });
  const reduce = usePrefersReducedMotion();
  const [value, setValue] = React.useState(0);

  React.useEffect(() => {
    if (!inView) return undefined;
    if (reduce) {
      setValue(target);
      return undefined;
    }
    let raf;
    let start = null;
    const tick = (ts) => {
      if (start === null) start = ts;
      const p = Math.min(1, (ts - start) / duration);
      // easeOutCubic — fast then settling, which reads as "counting up".
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduce, target, duration]);

  return [ref, value];
}

/** Consistent section overline + heading + optional subtitle. */
export function SectionHeading({ overline, title, subtitle, align = 'center', maxWidth = 640, dark = false }) {
  return (
    <Box
      sx={{
        mb: { xs: 5, md: 7 },
        textAlign: align,
        mx: align === 'center' ? 'auto' : 0,
        maxWidth,
      }}
    >
      {overline && (
        <Typography
          component="p"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 1,
            color: dark ? BRAND.accent : 'primary.main',
            fontWeight: 700,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            fontSize: 12.5,
            mb: 1.75,
            '&::before': {
              content: '""',
              width: 26,
              height: 2,
              borderRadius: 2,
              bgcolor: 'currentColor',
              opacity: 0.7,
            },
          }}
        >
          {overline}
        </Typography>
      )}
      <Typography
        component="h2"
        variant="h3"
        sx={{
          fontWeight: 800,
          color: dark ? '#ffffff' : BRAND.ink,
          mb: subtitle ? 2 : 0,
          fontSize: { xs: 30, sm: 36, md: 42 },
          lineHeight: 1.15,
        }}
      >
        {title}
      </Typography>
      {subtitle && (
        <Typography
          sx={{
            color: dark ? 'rgba(255,255,255,0.72)' : 'text.secondary',
            fontSize: { xs: 15.5, md: 17 },
            lineHeight: 1.75,
          }}
        >
          {subtitle}
        </Typography>
      )}
    </Box>
  );
}
