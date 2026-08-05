import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import GseImage from './GseImage';
import { SectionHeading, Reveal, scrollToSection, BRAND } from './aviationShared';

const CATEGORIES = [
  {
    image: 'catTowTractor',
    name: 'Tow Tractors',
    blurb: 'Conventional and towbarless tractors for pushback and maintenance towing, from regional jets to widebodies.',
    specs: ['Towbarless & conventional', 'Diesel / electric'],
  },
  {
    image: 'catStairs',
    name: 'Passenger Stairs',
    blurb: 'Self-propelled and towable boarding stairs with adjustable height, canopies and non-slip treads.',
    specs: ['Self-propelled & towable', 'Canopy options'],
  },
  {
    image: 'catBeltLoader',
    name: 'Belt Loaders',
    blurb: 'Hold loaders with variable-speed belts and gentle handover geometry that protects baggage and aircraft skin.',
    specs: ['Variable-speed belt', 'Guard rails'],
  },
  {
    image: 'catCargo',
    name: 'Cargo Equipment',
    blurb: 'Main-deck and lower-deck loaders, container dollies and transporters for ULD handling.',
    specs: ['Main & lower deck', 'ULD dollies'],
  },
  {
    image: 'catGpu',
    name: 'Ground Power Units',
    blurb: '400 Hz power and 28 V DC start units — diesel, electric and battery, sized to your fleet mix.',
    specs: ['400 Hz / 28 V DC', 'Diesel & electric'],
  },
  {
    image: 'catUtility',
    name: 'Airport Utility Vehicles',
    blurb: 'Water and lavatory service, catering trucks, baggage tractors and apron support vehicles.',
    specs: ['Water & lavatory', 'Catering & baggage'],
  },
];

/**
 * Product categories — the section the hero's primary CTA scrolls to, hence
 * `id="products"`.
 *
 * Each card is a single interactive element (`<button>`) rather than a div with
 * a nested link, so it is reachable and operable by keyboard exactly once, and
 * announces itself properly. The whole card is the target because a 6-up grid
 * of images with a small "view" link is a fiddly hit area on a phone.
 */
export default function AviationCategories() {
  return (
    <Box
      component="section"
      id="products"
      sx={{ py: { xs: 8, md: 13 }, bgcolor: '#fff' }}
    >
      <Container maxWidth="lg">
        <SectionHeading
          overline="What we build"
          title="Ground support equipment, end to end"
          subtitle="Six product families covering the full aircraft turnaround — engineered in-house, supported worldwide."
        />

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
            gap: { xs: 2.5, md: 3.5 },
          }}
        >
          {CATEGORIES.map((c, i) => (
            <Reveal key={c.name} delay={i * 70}>
              <Box
                component="button"
                type="button"
                onClick={() => scrollToSection('featured')}
                aria-label={`${c.name} — see featured products`}
                sx={{
                  width: '100%',
                  height: '100%',
                  textAlign: 'left',
                  font: 'inherit',
                  color: 'inherit',
                  cursor: 'pointer',
                  p: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  borderRadius: '20px',
                  overflow: 'hidden',
                  bgcolor: '#fff',
                  border: '1px solid #e6eefb',
                  boxShadow: '0 4px 18px rgba(10,42,82,0.06)',
                  transition: 'transform 260ms cubic-bezier(0.22,1,0.36,1), box-shadow 260ms ease, border-color 260ms ease',
                  '&:hover, &:focus-visible': {
                    transform: 'translateY(-6px)',
                    boxShadow: '0 22px 46px rgba(10,42,82,0.16)',
                    borderColor: '#c9dcfa',
                  },
                  '&:focus-visible': { outline: `3px solid ${BRAND.blueLight}`, outlineOffset: 2 },
                  // Zoom the photo, not the card — scaling the card would blur
                  // its text and nudge its neighbours in the grid.
                  '&:hover .cat-img, &:focus-visible .cat-img': { transform: 'scale(1.06)' },
                  '&:hover .cat-arrow, &:focus-visible .cat-arrow': {
                    transform: 'translateX(4px)',
                    bgcolor: BRAND.accent,
                    color: '#22160a',
                  },
                }}
              >
                <Box sx={{ position: 'relative', overflow: 'hidden' }}>
                  <Box
                    className="cat-img"
                    sx={{ transition: 'transform 520ms cubic-bezier(0.22,1,0.36,1)' }}
                  >
                    <GseImage name={c.image} rounded="0px" />
                  </Box>
                  {/* Legibility scrim so the spec chips never fight the photo. */}
                  <Box
                    aria-hidden="true"
                    sx={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(to top, rgba(8,32,63,0.78) 0%, rgba(8,32,63,0.12) 45%, transparent 70%)',
                    }}
                  />
                  <Box
                    sx={{
                      position: 'absolute',
                      left: 14,
                      bottom: 12,
                      right: 14,
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 0.75,
                    }}
                  >
                    {c.specs.map((s) => (
                      <Box
                        key={s}
                        sx={{
                          px: 1.1,
                          py: 0.42,
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 700,
                          color: '#fff',
                          bgcolor: 'rgba(255,255,255,0.16)',
                          border: '1px solid rgba(255,255,255,0.28)',
                          backdropFilter: 'blur(6px)',
                        }}
                      >
                        {s}
                      </Box>
                    ))}
                  </Box>
                </Box>

                <Box sx={{ p: { xs: 2.5, md: 3 }, display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <Typography
                    component="h3"
                    sx={{ fontSize: 19, fontWeight: 800, color: BRAND.ink, mb: 1 }}
                  >
                    {c.name}
                  </Typography>
                  <Typography sx={{ fontSize: 14.5, lineHeight: 1.7, color: BRAND.slate, flex: 1 }}>
                    {c.blurb}
                  </Typography>
                  <Box
                    sx={{
                      mt: 2.25,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 1,
                      fontSize: 13.5,
                      fontWeight: 800,
                      color: BRAND.blue,
                    }}
                  >
                    View range
                    <Box
                      className="cat-arrow"
                      sx={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        bgcolor: '#eaf3ff',
                        color: BRAND.blue,
                        transition: 'transform 260ms ease, background-color 260ms ease, color 260ms ease',
                      }}
                    >
                      <Box component="svg" viewBox="0 0 24 24" sx={{ width: 14, height: 14 }} aria-hidden="true">
                        <path
                          d="M5 12h13m0 0-5-5m5 5-5 5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </Box>
                    </Box>
                  </Box>
                </Box>
              </Box>
            </Reveal>
          ))}
        </Box>
      </Container>
    </Box>
  );
}
