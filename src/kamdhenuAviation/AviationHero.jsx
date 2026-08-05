import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import GseImage from './GseImage';
import { scrollToSection, usePrefersReducedMotion, BRAND } from './aviationShared';

/** Small proof points under the CTAs — concrete beats adjectives. */
const TRUST = [
  { value: '40+', label: 'GSE product lines' },
  { value: '18', label: 'Countries served' },
  { value: '24/7', label: 'After-sales support' },
];

function ArrowRight() {
  return (
    <Box component="svg" viewBox="0 0 24 24" sx={{ width: 18, height: 18 }} aria-hidden="true">
      <path
        d="M5 12h13m0 0-5.5-5.5M18 12l-5.5 5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Box>
  );
}

/**
 * Hero — dark navy apron scene with a layered image collage.
 *
 * The collage is one large frame with two smaller elements overlapping it,
 * rather than a tidy grid: overlap is what makes a set of photographs read as
 * a composition instead of a contact sheet, and it lets a single strong apron
 * shot carry the section while the smaller card names specific equipment.
 *
 * Dark section on purpose. Every category and product below sits on white, so
 * the page opens on its one high-contrast surface — and white-on-navy is where
 * the amber CTA has the most punch.
 */
export default function AviationHero() {
  const reduce = usePrefersReducedMotion();

  return (
    <Box
      component="section"
      id="home"
      sx={{
        position: 'relative',
        overflow: 'hidden',
        color: '#fff',
        background: `linear-gradient(155deg, ${BRAND.navyDeep} 0%, ${BRAND.navy} 42%, #0d3a72 100%)`,
        pt: { xs: 7, md: 11 },
        pb: { xs: 8, md: 13 },
      }}
    >
      {/* Decorative apron/runway geometry. Pure CSS so it costs no request, and
          aria-hidden because it carries no information. */}
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage: `
            radial-gradient(680px 420px at 78% 8%, rgba(33,150,243,0.30), transparent 65%),
            radial-gradient(520px 340px at 6% 92%, rgba(245,165,36,0.14), transparent 62%),
            linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px),
            linear-gradient(0deg, rgba(255,255,255,0.05) 1px, transparent 1px)`,
          backgroundSize: '100% 100%, 100% 100%, 84px 84px, 84px 84px',
          maskImage: 'radial-gradient(120% 100% at 50% 0%, #000 42%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(120% 100% at 50% 0%, #000 42%, transparent 100%)',
        }}
      />

      <Container maxWidth="lg" sx={{ position: 'relative' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1.02fr 0.98fr' },
            gap: { xs: 6, md: 7 },
            alignItems: 'center',
          }}
        >
          {/* ---------------- copy ---------------- */}
          <Box
            sx={{
              animation: reduce ? 'none' : 'heroIn 760ms cubic-bezier(0.22,1,0.36,1) both',
              '@keyframes heroIn': {
                from: { opacity: 0, transform: 'translateY(24px)' },
                to: { opacity: 1, transform: 'none' },
              },
            }}
          >
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 1.2,
                px: 1.8,
                py: 0.9,
                mb: 3,
                borderRadius: 999,
                fontSize: 12.5,
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: '#ffd79a',
                bgcolor: 'rgba(245,165,36,0.13)',
                border: '1px solid rgba(245,165,36,0.34)',
                backdropFilter: 'blur(6px)',
              }}
            >
              <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: BRAND.accent }} />
              Ground Support Equipment
            </Box>

            <Typography
              component="h1"
              sx={{
                fontWeight: 800,
                letterSpacing: '-0.025em',
                lineHeight: 1.06,
                fontSize: { xs: 38, sm: 48, md: 57 },
                mb: 2.5,
              }}
            >
              Reliable Ground Support
              <br />
              Equipment for{' '}
              <Box
                component="span"
                sx={{
                  background: `linear-gradient(100deg, ${BRAND.accent} 0%, #ffd27a 100%)`,
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  color: 'transparent',
                }}
              >
                Modern Aviation
              </Box>
            </Typography>

            <Typography
              sx={{
                fontSize: { xs: 16, md: 18.5 },
                lineHeight: 1.75,
                color: 'rgba(255,255,255,0.76)',
                maxWidth: 560,
                mb: 4,
              }}
            >
              Kamdhenu engineers, builds and supports the equipment that keeps aircraft
              moving — tow tractors, loaders, boarding stairs and ground power, built to
              international standards and backed by a service team that answers.
            </Typography>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.75, mb: { xs: 5, md: 6 } }}>
              <Button
                size="large"
                variant="contained"
                onClick={() => scrollToSection('products')}
                endIcon={<ArrowRight />}
                sx={{
                  px: 3.4,
                  py: 1.5,
                  fontSize: 15.5,
                  color: '#22160a',
                  background: `linear-gradient(135deg, ${BRAND.accent} 0%, #ffc257 100%)`,
                  boxShadow: '0 12px 28px rgba(245,165,36,0.36)',
                  '&:hover': {
                    background: `linear-gradient(135deg, ${BRAND.accentDeep} 0%, ${BRAND.accent} 100%)`,
                    boxShadow: '0 16px 34px rgba(245,165,36,0.46)',
                    transform: 'translateY(-2px)',
                  },
                  transition: 'transform 180ms ease, box-shadow 180ms ease',
                }}
              >
                Explore Products
              </Button>
              <Button
                size="large"
                variant="outlined"
                onClick={() => scrollToSection('contact')}
                sx={{
                  px: 3.4,
                  py: 1.5,
                  fontSize: 15.5,
                  color: '#fff',
                  borderColor: 'rgba(255,255,255,0.42)',
                  backdropFilter: 'blur(6px)',
                  bgcolor: 'rgba(255,255,255,0.06)',
                  '&:hover': {
                    borderColor: '#fff',
                    bgcolor: 'rgba(255,255,255,0.14)',
                    transform: 'translateY(-2px)',
                  },
                  transition: 'transform 180ms ease, background-color 180ms ease',
                }}
              >
                Contact Us
              </Button>
            </Box>

            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: { xs: 3, sm: 4.5 },
                pt: 3,
                borderTop: `1px solid ${BRAND.line}`,
              }}
            >
              {TRUST.map((t) => (
                <Box key={t.label}>
                  <Typography sx={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>
                    {t.value}
                  </Typography>
                  <Typography sx={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', mt: 0.4 }}>
                    {t.label}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>

          {/* ---------------- collage ---------------- */}
          <Box
            sx={{
              position: 'relative',
              // Room at the bottom-left for the overlapping card to sit outside
              // the main frame without being clipped.
              pb: { xs: 9, md: 11 },
              pl: { xs: 0, md: 3 },
              animation: reduce
                ? 'none'
                : 'collageIn 900ms cubic-bezier(0.22,1,0.36,1) 140ms both',
              '@keyframes collageIn': {
                from: { opacity: 0, transform: 'translateY(30px) scale(0.97)' },
                to: { opacity: 1, transform: 'none' },
              },
            }}
          >
            <GseImage
              name="heroApron"
              priority
              rounded="24px"
              sx={{
                boxShadow: '0 32px 70px rgba(0,0,0,0.46)',
                border: '1px solid rgba(255,255,255,0.14)',
              }}
            />

            {/* Overlapping equipment card — bottom left, breaking the frame. */}
            <Box
              sx={{
                position: 'absolute',
                left: { xs: '2%', md: '-6%' },
                bottom: 0,
                width: { xs: '52%', sm: '46%', md: '50%' },
                p: 1,
                borderRadius: '20px',
                bgcolor: 'rgba(255,255,255,0.10)',
                border: '1px solid rgba(255,255,255,0.22)',
                backdropFilter: 'blur(14px)',
                boxShadow: '0 22px 48px rgba(0,0,0,0.40)',
                animation: reduce ? 'none' : 'floatY 7s ease-in-out infinite',
                '@keyframes floatY': {
                  '0%,100%': { transform: 'translateY(0)' },
                  '50%': { transform: 'translateY(-12px)' },
                },
              }}
            >
              <GseImage name="heroPushback" rounded="14px" />
            </Box>

            {/* Certification chip — top right. */}
            <Box
              sx={{
                position: 'absolute',
                right: { xs: 8, md: -14 },
                top: { xs: 12, md: 26 },
                px: 2,
                py: 1.4,
                borderRadius: '14px',
                bgcolor: 'rgba(255,255,255,0.95)',
                boxShadow: '0 16px 34px rgba(0,0,0,0.28)',
                display: 'flex',
                alignItems: 'center',
                gap: 1.2,
                animation: reduce ? 'none' : 'floatY 8s ease-in-out 0.6s infinite',
                '@keyframes floatY': {
                  '0%,100%': { transform: 'translateY(0)' },
                  '50%': { transform: 'translateY(-12px)' },
                },
              }}
            >
              <Box
                sx={{
                  width: 34,
                  height: 34,
                  borderRadius: '10px',
                  display: 'grid',
                  placeItems: 'center',
                  background: `linear-gradient(135deg, ${BRAND.blue}, ${BRAND.blueLight})`,
                }}
              >
                <Box
                  component="svg"
                  viewBox="0 0 24 24"
                  sx={{ width: 19, height: 19, color: '#fff' }}
                  aria-hidden="true"
                >
                  <path
                    d="m5 13 4.5 4.5L19 8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Box>
              </Box>
              <Box>
                <Typography sx={{ fontSize: 13.5, fontWeight: 800, color: BRAND.ink, lineHeight: 1.2 }}>
                  IATA AHM &amp; ISO
                </Typography>
                <Typography sx={{ fontSize: 11.5, color: BRAND.slate }}>Built to standard</Typography>
              </Box>
            </Box>
          </Box>
        </Box>
      </Container>
    </Box>
  );
}
