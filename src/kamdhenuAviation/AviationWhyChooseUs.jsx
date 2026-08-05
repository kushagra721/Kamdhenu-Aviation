import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import { SectionHeading, Reveal, BRAND } from './aviationShared';

const Icon = ({ d, circles = [] }) => (
  <Box component="svg" viewBox="0 0 24 24" sx={{ width: 24, height: 24 }} aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    {circles.map((c, i) => (
      <circle key={i} cx={c[0]} cy={c[1]} r={c[2]} fill="none" stroke="currentColor" strokeWidth="1.8" />
    ))}
  </Box>
);

const REASONS = [
  {
    name: 'High-Quality Engineering',
    blurb:
      'Designed in-house, fabricated on jigs and tested loaded before despatch. Structural welds are inspected, not assumed.',
    icon: (
      <Icon
        d="M12 3v3m0 12v3M3 12h3m12 0h3M6.3 6.3l2.1 2.1m7.2 7.2 2.1 2.1m0-11.4-2.1 2.1M8.4 15.6l-2.1 2.1"
        circles={[[12, 12, 3.4]]}
      />
    ),
  },
  {
    name: 'Reliable Performance',
    blurb:
      'Drivetrains and hydraulics specified with headroom for peak-hour duty cycles, so availability holds through the busy bank.',
    icon: <Icon d="M12 3a9 9 0 1 0 9 9M12 7v5l3.5 2M15 3h6v6" />,
  },
  {
    name: 'Global Standards',
    blurb:
      'Built to IATA AHM guidance and applicable EN/ISO requirements, with documentation packs your auditors will accept.',
    icon: <Icon d="M12 3v18M3 12h18M5.6 5.6a12 12 0 0 0 0 12.8m12.8-12.8a12 12 0 0 1 0 12.8" circles={[[12, 12, 9]]} />,
  },
  {
    name: 'Custom Solutions',
    blurb:
      'Fleet mix, apron geometry and climate all change the answer. Units are configured to the operation, not to a catalogue.',
    icon: (
      <Icon
        d="M11 4h2l.6 2.4 2.1.9 2.1-1.3 1.4 1.4-1.3 2.1.9 2.1L21 12v2l-2.4.6-.9 2.1 1.3 2.1-1.4 1.4-2.1-1.3-2.1.9L13 21h-2"
        circles={[[12, 12, 3]]}
      />
    ),
  },
  {
    name: 'Experienced Team',
    blurb:
      'Engineers who have stood on the ramp at 3am. Commissioning and operator training come with the equipment.',
    icon: (
      <Icon
        d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M21 20v-1.5a3.5 3.5 0 0 0-2.6-3.4"
        circles={[[10, 8, 3.2], [17.5, 8, 2.4]]}
      />
    ),
  },
  {
    name: 'After-Sales Support',
    blurb:
      'Parts held to an availability target, remote diagnostics and a support line that is answered 24/7 — not a ticket queue.',
    icon: (
      <Icon d="M4 13v-1a8 8 0 0 1 16 0v1m0 0v3a3 3 0 0 1-3 3h-2M4 13a2 2 0 0 1 2 2v1a2 2 0 1 1-4 0v-1a2 2 0 0 1 2-2Zm16 0a2 2 0 0 1 2 2v1a2 2 0 1 1-4 0v-1a2 2 0 0 1 2-2Z" />
    ),
  },
];

/**
 * Capabilities.
 *
 * The wide panel at the bottom is aircraft painting and surface treatment —
 * retained from this site's previous positioning, and the capability the
 * Kamdhenu ERP behind it actually tracks (job works, before/after unit
 * photography, approver sign-off). It sits deliberately apart from the six GSE
 * reasons above, in its own panel, so it reads as a distinct service line
 * rather than as another bullet in a GSE list.
 */
export default function AviationWhyChooseUs() {
  return (
    <Box component="section" id="why-us" sx={{ py: { xs: 8, md: 13 }, bgcolor: '#f6f9ff' }}>
      <Container maxWidth="lg">
        <SectionHeading
          overline="Why Kamdhenu"
          title="The difference shows up on the ramp"
          subtitle="Equipment is easy to buy and hard to keep running. Everything below is aimed at the second part."
        />

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
            gap: { xs: 2, md: 2.75 },
          }}
        >
          {REASONS.map((r, i) => (
            <Reveal key={r.name} delay={i * 60}>
              <Box
                sx={{
                  position: 'relative',
                  height: '100%',
                  p: { xs: 3, md: 3.5 },
                  borderRadius: '20px',
                  bgcolor: '#fff',
                  border: '1px solid #e6eefb',
                  overflow: 'hidden',
                  transition: 'transform 260ms cubic-bezier(0.22,1,0.36,1), box-shadow 260ms ease',
                  '&:hover': { transform: 'translateY(-5px)', boxShadow: '0 20px 42px rgba(10,42,82,0.13)' },
                  // Accent rail that wipes in on hover — a small, cheap signal
                  // that the card is a coherent unit.
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: 4,
                    background: `linear-gradient(180deg, ${BRAND.blueLight}, ${BRAND.blue})`,
                    transform: 'scaleY(0)',
                    transformOrigin: 'top',
                    transition: 'transform 320ms cubic-bezier(0.22,1,0.36,1)',
                  },
                  '&:hover::before': { transform: 'scaleY(1)' },
                }}
              >
                <Box
                  sx={{
                    width: 50,
                    height: 50,
                    borderRadius: '14px',
                    display: 'grid',
                    placeItems: 'center',
                    mb: 2.25,
                    bgcolor: '#eaf3ff',
                    color: BRAND.blue,
                  }}
                >
                  {r.icon}
                </Box>
                <Typography component="h3" sx={{ fontSize: 17.5, fontWeight: 800, color: BRAND.ink, mb: 1 }}>
                  {r.name}
                </Typography>
                <Typography sx={{ fontSize: 14.5, lineHeight: 1.7, color: BRAND.slate }}>{r.blurb}</Typography>
              </Box>
            </Reveal>
          ))}
        </Box>

        {/* ---- Retained service line: aircraft painting & surface treatment ---- */}
        <Reveal delay={120}>
          <Box
            sx={{
              mt: { xs: 2.5, md: 3.5 },
              p: { xs: 3, md: 4.5 },
              borderRadius: '22px',
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'auto 1fr auto' },
              alignItems: 'center',
              gap: { xs: 2.5, md: 4 },
              color: '#fff',
              background: `linear-gradient(120deg, ${BRAND.navy} 0%, #123f7d 60%, ${BRAND.blue} 100%)`,
              boxShadow: '0 22px 50px rgba(10,42,82,0.24)',
            }}
          >
            <Box
              sx={{
                width: 58,
                height: 58,
                borderRadius: '16px',
                display: 'grid',
                placeItems: 'center',
                bgcolor: 'rgba(255,255,255,0.13)',
                border: '1px solid rgba(255,255,255,0.24)',
                color: '#fff',
                justifySelf: { xs: 'start', md: 'center' },
              }}
            >
              <Icon d="M4 20h16M6 16.5 15 7.5a2.5 2.5 0 0 0-3.5-3.5L2.5 13v3.5H6ZM13 6l3.5 3.5M17 3l1.2 2.3L20.5 6.5 18.2 7.7 17 10l-1.2-2.3L13.5 6.5l2.3-1.2L17 3Z" />
            </Box>

            <Box>
              <Typography
                sx={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  color: BRAND.accent,
                  mb: 1,
                }}
              >
                Also from Kamdhenu
              </Typography>
              <Typography component="h3" sx={{ fontSize: { xs: 21, md: 25 }, fontWeight: 800, mb: 1.25 }}>
                Aircraft Painting &amp; Surface Treatment
              </Typography>
              <Typography sx={{ fontSize: 15.5, lineHeight: 1.75, color: 'rgba(255,255,255,0.78)', maxWidth: 720 }}>
                Livery application, stripping, corrosion protection and detail finishing — delivered
                with the same engineering discipline, every unit photographed before and after and
                signed off by a named approver on completion.
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, justifySelf: { xs: 'start', md: 'end' } }}>
              {['Livery', 'Stripping', 'Corrosion control'].map((t) => (
                <Box
                  key={t}
                  sx={{
                    px: 1.5,
                    py: 0.7,
                    borderRadius: 999,
                    fontSize: 12.5,
                    fontWeight: 700,
                    bgcolor: 'rgba(255,255,255,0.12)',
                    border: '1px solid rgba(255,255,255,0.22)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t}
                </Box>
              ))}
            </Box>
          </Box>
        </Reveal>
      </Container>
    </Box>
  );
}
