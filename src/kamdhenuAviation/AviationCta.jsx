import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import GseImage from './GseImage';
import { Reveal, scrollToSection, BRAND } from './aviationShared';

/**
 * Closing CTA banner.
 *
 * The ramp photograph sits *behind* the copy with a heavy navy scrim over it.
 * The scrim is not decoration — white text over an unknown photograph is a
 * contrast gamble, and this frame will hold whatever image is supplied later.
 * The overlay guarantees the text stays readable regardless of what lands in
 * `cta-ramp`, including a bright daylight shot.
 */
export default function AviationCta() {
  return (
    <Box component="section" sx={{ px: { xs: 2, md: 3 }, pb: { xs: 8, md: 12 }, bgcolor: '#fff' }}>
      <Container maxWidth="lg" disableGutters>
        <Reveal>
          <Box
            sx={{
              position: 'relative',
              overflow: 'hidden',
              borderRadius: { xs: '24px', md: '32px' },
              boxShadow: '0 30px 64px rgba(10,42,82,0.26)',
            }}
          >
            {/* Background photo */}
            <Box sx={{ position: 'absolute', inset: 0 }}>
              <GseImage name="ctaRamp" rounded="0px" sx={{ height: '100%', aspectRatio: 'auto' }} />
            </Box>

            {/* Scrim — guarantees text contrast over any supplied photo. */}
            <Box
              aria-hidden="true"
              sx={{
                position: 'absolute',
                inset: 0,
                background: `linear-gradient(115deg, rgba(6,23,41,0.95) 0%, rgba(8,32,63,0.88) 45%, rgba(10,77,163,0.72) 100%)`,
              }}
            />

            <Box
              sx={{
                position: 'relative',
                px: { xs: 3, md: 8 },
                py: { xs: 6, md: 9 },
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: '1.35fr auto' },
                gap: { xs: 4, md: 6 },
                alignItems: 'center',
                color: '#fff',
              }}
            >
              <Box>
                <Typography
                  sx={{
                    fontSize: 12,
                    fontWeight: 800,
                    letterSpacing: '0.2em',
                    textTransform: 'uppercase',
                    color: BRAND.accent,
                    mb: 1.75,
                  }}
                >
                  Ready when you are
                </Typography>
                <Typography
                  component="h2"
                  sx={{
                    fontSize: { xs: 28, sm: 34, md: 42 },
                    fontWeight: 800,
                    lineHeight: 1.15,
                    letterSpacing: '-0.02em',
                    mb: 2,
                  }}
                >
                  Looking for reliable ground
                  <br />
                  support equipment?
                </Typography>
                <Typography
                  sx={{
                    fontSize: { xs: 15.5, md: 17 },
                    lineHeight: 1.75,
                    color: 'rgba(255,255,255,0.78)',
                    maxWidth: 620,
                  }}
                >
                  Tell us your fleet mix, stand layout and turnaround targets. We will come back with
                  a specification and a delivery schedule — not a brochure.
                </Typography>
              </Box>

              <Box
                sx={{
                  display: 'flex',
                  flexDirection: { xs: 'column', sm: 'row', md: 'column' },
                  gap: 1.75,
                  minWidth: { md: 230 },
                }}
              >
                <Button
                  size="large"
                  variant="contained"
                  onClick={() => scrollToSection('contact')}
                  sx={{
                    px: 3.4,
                    py: 1.5,
                    fontSize: 15.5,
                    color: '#22160a',
                    background: `linear-gradient(135deg, ${BRAND.accent} 0%, #ffc257 100%)`,
                    boxShadow: '0 12px 28px rgba(245,165,36,0.38)',
                    '&:hover': {
                      background: `linear-gradient(135deg, ${BRAND.accentDeep} 0%, ${BRAND.accent} 100%)`,
                      transform: 'translateY(-2px)',
                    },
                    transition: 'transform 180ms ease',
                  }}
                >
                  Contact Us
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
                    borderColor: 'rgba(255,255,255,0.5)',
                    bgcolor: 'rgba(255,255,255,0.07)',
                    backdropFilter: 'blur(6px)',
                    '&:hover': {
                      borderColor: '#fff',
                      bgcolor: 'rgba(255,255,255,0.16)',
                      transform: 'translateY(-2px)',
                    },
                    transition: 'transform 180ms ease',
                  }}
                >
                  Request a Quote
                </Button>
              </Box>
            </Box>
          </Box>
        </Reveal>
      </Container>
    </Box>
  );
}
