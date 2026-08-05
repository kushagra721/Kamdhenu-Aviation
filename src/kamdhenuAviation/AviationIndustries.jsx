import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import { SectionHeading, Reveal, BRAND } from './aviationShared';

/* Inline SVG icons — a handful of 24px glyphs is far cheaper than pulling in
   @mui/icons-material (not installed) for six shapes. */
const Icon = ({ d, circles = [] }) => (
  <Box component="svg" viewBox="0 0 24 24" sx={{ width: 24, height: 24 }} aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    {circles.map((c, i) => (
      <circle key={i} cx={c[0]} cy={c[1]} r={c[2]} fill="none" stroke="currentColor" strokeWidth="1.8" />
    ))}
  </Box>
);

const INDUSTRIES = [
  {
    name: 'Commercial Airports',
    blurb: 'High-cycle equipment for scheduled operations, sized for peak-hour turnarounds.',
    icon: <Icon d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6" />,
  },
  {
    name: 'Military Aviation',
    blurb: 'Ruggedised, deployable units meeting defence procurement and mobility requirements.',
    icon: <Icon d="M12 3 4 6.5V12c0 5 3.4 8.2 8 9 4.6-.8 8-4 8-9V6.5L12 3Zm0 6v6m-3-3h6" />,
  },
  {
    name: 'Private & Business Aviation',
    blurb: 'Compact GSE for FBOs and business terminals where apron space is tight.',
    icon: <Icon d="M2 15h20M6 15l2-6h8l2 6M7 19h2m6 0h2" circles={[[12, 9, 0.01]]} />,
  },
  {
    name: 'Cargo Terminals',
    blurb: 'ULD handling, main-deck loaders and dollies built for continuous freight cycles.',
    icon: <Icon d="M3 8.5 12 4l9 4.5v7L12 20l-9-4.5v-7Zm0 0 9 4.5 9-4.5M12 13v7" />,
  },
  {
    name: 'MRO Facilities',
    blurb: 'Towing, power and access equipment for hangar movements and line maintenance.',
    icon: <Icon d="M14.5 6.5a4 4 0 0 0 5 5l-8 8a2.8 2.8 0 0 1-4-4l8-8a4 4 0 0 0-1 -1Z" />,
  },
  {
    name: 'Ground Handling Companies',
    blurb: 'Mixed fleets, shared aprons and multi-airline SLAs — with parts availability to match.',
    icon: <Icon d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20m17 0v-1.5a3.5 3.5 0 0 0-2.6-3.4" circles={[[10, 8, 3.2], [17.5, 8, 2.4]]} />,
  },
];

/** Industries served — icon cards, deliberately image-free so the section
 *  reads quickly between two heavily photographic blocks. */
export default function AviationIndustries() {
  return (
    <Box component="section" id="industries" sx={{ py: { xs: 8, md: 13 }, bgcolor: '#fff' }}>
      <Container maxWidth="lg">
        <SectionHeading
          overline="Who we serve"
          title="Equipment for every kind of apron"
          subtitle="From a single-stand regional field to a multi-terminal hub, the requirement changes — so does the specification."
        />

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
            gap: { xs: 2, md: 2.75 },
          }}
        >
          {INDUSTRIES.map((ind, i) => (
            <Reveal key={ind.name} delay={i * 60}>
              <Box
                sx={{
                  height: '100%',
                  p: { xs: 3, md: 3.5 },
                  borderRadius: '20px',
                  bgcolor: '#fff',
                  border: '1px solid #e6eefb',
                  transition: 'transform 260ms cubic-bezier(0.22,1,0.36,1), box-shadow 260ms ease, border-color 260ms ease',
                  '&:hover': {
                    transform: 'translateY(-5px)',
                    boxShadow: '0 20px 42px rgba(10,42,82,0.13)',
                    borderColor: '#c9dcfa',
                  },
                  '&:hover .ind-icon': {
                    background: `linear-gradient(135deg, ${BRAND.blue}, ${BRAND.blueLight})`,
                    color: '#fff',
                    transform: 'rotate(-6deg) scale(1.06)',
                  },
                }}
              >
                <Box
                  className="ind-icon"
                  sx={{
                    width: 52,
                    height: 52,
                    borderRadius: '15px',
                    display: 'grid',
                    placeItems: 'center',
                    mb: 2.25,
                    bgcolor: '#eaf3ff',
                    color: BRAND.blue,
                    transition: 'background 300ms ease, color 300ms ease, transform 300ms ease',
                  }}
                >
                  {ind.icon}
                </Box>
                <Typography component="h3" sx={{ fontSize: 17.5, fontWeight: 800, color: BRAND.ink, mb: 1 }}>
                  {ind.name}
                </Typography>
                <Typography sx={{ fontSize: 14.5, lineHeight: 1.7, color: BRAND.slate }}>
                  {ind.blurb}
                </Typography>
              </Box>
            </Reveal>
          ))}
        </Box>
      </Container>
    </Box>
  );
}
