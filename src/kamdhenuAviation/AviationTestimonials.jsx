import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import { SectionHeading, usePrefersReducedMotion, BRAND } from './aviationShared';

const QUOTES = [
  {
    quote:
      'We replaced three ageing tractors with Kamdhenu units and the change showed up in our on-time departures within a month. Commissioning was done with our crews, on our stands, in one shift.',
    name: 'Operations Director',
    role: 'International hub, South Asia',
    initials: 'OD',
  },
  {
    quote:
      'What we actually buy is availability. Parts arrive when they say they will, and the support line is answered by somebody who knows the machine rather than reading from a script.',
    name: 'Head of Ground Services',
    role: 'Ground handling group',
    initials: 'HG',
  },
  {
    quote:
      'They specified for our climate rather than sending the catalogue model. Two seasons in, the hydraulics have needed nothing beyond scheduled service.',
    name: 'Technical Manager',
    role: 'Cargo terminal operator',
    initials: 'TM',
  },
];

function Chevron({ dir = 'left' }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" sx={{ width: 20, height: 20 }} aria-hidden="true">
      <path
        d={dir === 'left' ? 'M15 5 8 12l7 7' : 'M9 5l7 7-7 7'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Box>
  );
}

/**
 * Testimonial carousel.
 *
 * Hand-rolled rather than pulling in Swiper (~40KB, not installed) for three
 * quotes. It advances on a timer, but the timer is **paused on hover and on
 * keyboard focus** — a carousel that moves while you are reading it, or that
 * slides away mid-tab-stop, is worse than no carousel.
 *
 * Only the active quote is in the accessibility tree; the others are
 * `aria-hidden` and inert, so a screen reader is not read all three at once.
 */
export default function AviationTestimonials() {
  const reduce = usePrefersReducedMotion();
  const [index, setIndex] = React.useState(0);
  const [paused, setPaused] = React.useState(false);

  const go = React.useCallback((next) => {
    setIndex((i) => (next + QUOTES.length) % QUOTES.length);
  }, []);

  React.useEffect(() => {
    // Auto-advance is a convenience, not the only way through — the arrows and
    // dots always work, so disabling it under reduced motion loses nothing.
    if (paused || reduce) return undefined;
    const t = setTimeout(() => go(index + 1), 7000);
    return () => clearTimeout(t);
  }, [index, paused, reduce, go]);

  return (
    <Box component="section" id="testimonials" sx={{ py: { xs: 8, md: 13 }, bgcolor: '#f6f9ff' }}>
      <Container maxWidth="md">
        <SectionHeading
          overline="What operators say"
          title="Judged on the turnaround"
          subtitle="The equipment is only as good as the day it has to work hardest."
        />

        <Box
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
          sx={{ position: 'relative' }}
        >
          <Box
            sx={{
              position: 'relative',
              p: { xs: 3, md: 5.5 },
              borderRadius: '24px',
              bgcolor: '#fff',
              border: '1px solid #e6eefb',
              boxShadow: '0 14px 40px rgba(10,42,82,0.10)',
              overflow: 'hidden',
              // Fixed min-height so the card does not resize as quotes of
              // different lengths swap in, which would jog the page.
              minHeight: { xs: 300, md: 268 },
            }}
          >
            <Box
              aria-hidden="true"
              sx={{
                position: 'absolute',
                top: -10,
                left: 18,
                fontSize: 140,
                lineHeight: 1,
                fontWeight: 800,
                color: '#eaf3ff',
                userSelect: 'none',
              }}
            >
              &ldquo;
            </Box>

            {QUOTES.map((q, i) => {
              const active = i === index;
              return (
                <Box
                  key={q.name + i}
                  aria-hidden={!active}
                  sx={{
                    position: active ? 'relative' : 'absolute',
                    inset: active ? 'auto' : 0,
                    p: active ? 0 : { xs: 3, md: 5.5 },
                    opacity: active ? 1 : 0,
                    transform: active ? 'none' : 'translateY(10px)',
                    transition: reduce ? 'none' : 'opacity 420ms ease, transform 420ms ease',
                    pointerEvents: active ? 'auto' : 'none',
                  }}
                >
                  <Typography
                    sx={{
                      position: 'relative',
                      fontSize: { xs: 17, md: 21 },
                      lineHeight: 1.7,
                      color: BRAND.ink,
                      fontWeight: 500,
                      mb: 3.5,
                    }}
                  >
                    {q.quote}
                  </Typography>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Box
                      aria-hidden="true"
                      sx={{
                        width: 46,
                        height: 46,
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        fontWeight: 800,
                        fontSize: 15,
                        color: '#fff',
                        background: `linear-gradient(135deg, ${BRAND.blue}, ${BRAND.blueLight})`,
                      }}
                    >
                      {q.initials}
                    </Box>
                    <Box>
                      <Typography sx={{ fontSize: 15.5, fontWeight: 800, color: BRAND.ink }}>
                        {q.name}
                      </Typography>
                      <Typography sx={{ fontSize: 13.5, color: BRAND.slate }}>{q.role}</Typography>
                    </Box>
                  </Box>
                </Box>
              );
            })}
          </Box>

          {/* Controls */}
          <Box
            sx={{
              mt: 3,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
            }}
          >
            <IconButton
              aria-label="Previous testimonial"
              onClick={() => go(index - 1)}
              sx={{
                border: '1px solid #d7e5fb',
                color: BRAND.blue,
                bgcolor: '#fff',
                '&:hover': { bgcolor: '#eaf3ff' },
              }}
            >
              <Chevron dir="left" />
            </IconButton>

            <Box sx={{ display: 'flex', gap: 1 }}>
              {QUOTES.map((q, i) => (
                <Box
                  key={q.name + i}
                  component="button"
                  type="button"
                  aria-label={`Show testimonial ${i + 1} of ${QUOTES.length}`}
                  aria-current={i === index}
                  onClick={() => setIndex(i)}
                  sx={{
                    p: 0,
                    border: 0,
                    cursor: 'pointer',
                    height: 8,
                    width: i === index ? 26 : 8,
                    borderRadius: 999,
                    bgcolor: i === index ? BRAND.blue : '#c9dcfa',
                    transition: 'width 260ms ease, background-color 260ms ease',
                    '&:focus-visible': { outline: `3px solid ${BRAND.blueLight}`, outlineOffset: 3 },
                  }}
                />
              ))}
            </Box>

            <IconButton
              aria-label="Next testimonial"
              onClick={() => go(index + 1)}
              sx={{
                border: '1px solid #d7e5fb',
                color: BRAND.blue,
                bgcolor: '#fff',
                '&:hover': { bgcolor: '#eaf3ff' },
              }}
            >
              <Chevron dir="right" />
            </IconButton>
          </Box>
        </Box>
      </Container>
    </Box>
  );
}
