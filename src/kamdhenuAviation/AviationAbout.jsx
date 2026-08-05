import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import GseImage from './GseImage';
import { Reveal, scrollToSection, BRAND } from './aviationShared';

const PILLARS = [
  {
    title: 'Engineered in-house',
    body: 'Design, fabrication, hydraulics and final assembly under one roof — so a change request reaches the people who build it.',
  },
  {
    title: 'Tested before it ships',
    body: 'Every unit runs a loaded functional test and a documented pre-delivery inspection. The report travels with the machine.',
  },
  {
    title: 'Supported for its life',
    body: 'Parts, retrofits and refurbishment for equipment we built a decade ago. Long service life is a design goal, not a slogan.',
  },
];

/**
 * About — split layout: story on one side, facility photograph on the other,
 * with a small credential card overlapping the image so the two columns
 * interlock rather than sitting as two separate blocks.
 */
export default function AviationAbout() {
  return (
    <Box component="section" id="about" sx={{ py: { xs: 8, md: 13 }, bgcolor: '#fff' }}>
      <Container maxWidth="lg">
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
            gap: { xs: 5, md: 8 },
            alignItems: 'center',
          }}
        >
          {/* ---------- image ---------- */}
          <Reveal>
            <Box sx={{ position: 'relative', pb: { xs: 6, md: 7 }, pr: { xs: 0, md: 5 } }}>
              <GseImage
                name="aboutFacility"
                rounded="24px"
                sx={{ boxShadow: '0 26px 56px rgba(10,42,82,0.20)' }}
              />

              {/* Overlapping credential card */}
              <Box
                sx={{
                  position: 'absolute',
                  right: { xs: 12, md: 0 },
                  bottom: 0,
                  px: 2.75,
                  py: 2.25,
                  borderRadius: '18px',
                  bgcolor: '#fff',
                  border: '1px solid #e6eefb',
                  boxShadow: '0 20px 44px rgba(10,42,82,0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                  maxWidth: { xs: 260, md: 300 },
                }}
              >
                <Box
                  sx={{
                    width: 46,
                    height: 46,
                    flexShrink: 0,
                    borderRadius: '13px',
                    display: 'grid',
                    placeItems: 'center',
                    background: `linear-gradient(135deg, ${BRAND.blue}, ${BRAND.blueLight})`,
                    color: '#fff',
                  }}
                >
                  <Box component="svg" viewBox="0 0 24 24" sx={{ width: 22, height: 22 }} aria-hidden="true">
                    <path
                      d="M12 3 4 6.5V12c0 5 3.4 8.2 8 9 4.6-.8 8-4 8-9V6.5L12 3Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <path
                      d="m8.6 12.2 2.4 2.4 4.4-4.6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Box>
                </Box>
                <Box>
                  <Typography sx={{ fontSize: 15, fontWeight: 800, color: BRAND.ink, lineHeight: 1.3 }}>
                    Quality management
                  </Typography>
                  <Typography sx={{ fontSize: 12.5, color: BRAND.slate, mt: 0.3 }}>
                    ISO-aligned processes, documented at every stage
                  </Typography>
                </Box>
              </Box>
            </Box>
          </Reveal>

          {/* ---------- copy ---------- */}
          <Reveal delay={100}>
            <Box>
              <Typography
                component="p"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 1,
                  color: BRAND.blue,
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
                About Kamdhenu
              </Typography>

              <Typography
                component="h2"
                sx={{
                  fontSize: { xs: 30, sm: 36, md: 42 },
                  fontWeight: 800,
                  color: BRAND.ink,
                  lineHeight: 1.15,
                  letterSpacing: '-0.02em',
                  mb: 2.5,
                }}
              >
                Ground support equipment, built by people who maintain it
              </Typography>

              <Typography sx={{ fontSize: { xs: 15.5, md: 17 }, lineHeight: 1.8, color: BRAND.slate, mb: 2 }}>
                Kamdhenu Aviation designs and manufactures ground support equipment for airports,
                cargo terminals, MRO facilities and defence operators. We started in aviation
                surface treatment and moved into GSE for the same reason our customers stay: the
                work is judged on whether the aircraft leaves on time.
              </Typography>

              <Typography sx={{ fontSize: { xs: 15.5, md: 17 }, lineHeight: 1.8, color: BRAND.slate, mb: 4 }}>
                Everything is engineered against the operation it will serve — fleet mix, apron
                geometry, climate and the shift pattern of the crew who will use it at three in the
                morning.
              </Typography>

              <Box sx={{ display: 'grid', gap: 2.5, mb: 4.5 }}>
                {PILLARS.map((p) => (
                  <Box key={p.title} sx={{ display: 'flex', gap: 2 }}>
                    <Box
                      aria-hidden="true"
                      sx={{
                        width: 24,
                        height: 24,
                        mt: 0.35,
                        flexShrink: 0,
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        bgcolor: '#e6f6ec',
                        color: '#1c8a4b',
                      }}
                    >
                      <Box component="svg" viewBox="0 0 24 24" sx={{ width: 13, height: 13 }}>
                        <path
                          d="m5 13 4.5 4.5L19 8"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </Box>
                    </Box>
                    <Box>
                      <Typography sx={{ fontSize: 16, fontWeight: 800, color: BRAND.ink, mb: 0.4 }}>
                        {p.title}
                      </Typography>
                      <Typography sx={{ fontSize: 14.5, lineHeight: 1.7, color: BRAND.slate }}>
                        {p.body}
                      </Typography>
                    </Box>
                  </Box>
                ))}
              </Box>

              <Button
                variant="contained"
                size="large"
                onClick={() => scrollToSection('contact')}
                sx={{
                  px: 3.4,
                  py: 1.4,
                  background: `linear-gradient(135deg, ${BRAND.blue} 0%, ${BRAND.blueLight} 100%)`,
                  boxShadow: '0 10px 26px rgba(10,77,163,0.30)',
                  '&:hover': {
                    background: `linear-gradient(135deg, #083a7c 0%, #1a86e0 100%)`,
                    boxShadow: '0 14px 32px rgba(10,77,163,0.40)',
                  },
                }}
              >
                Talk to our team
              </Button>
            </Box>
          </Reveal>
        </Box>
      </Container>
    </Box>
  );
}
