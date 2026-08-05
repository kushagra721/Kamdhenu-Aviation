import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import GseImage from './GseImage';
import { SectionHeading, Reveal, scrollToSection, BRAND } from './aviationShared';

const PRODUCTS = [
  {
    image: 'prodPushback',
    name: 'KA-PB Series Pushback Tractor',
    tag: 'Pushback',
    blurb:
      'Low-profile conventional tractor with a 60-tonne drawbar pull rating, hydrostatic drive and a full-vision cab for single-operator pushback.',
    points: ['Up to 60 t drawbar pull', 'Hydrostatic drive', 'Full-vision cab'],
  },
  {
    image: 'prodBaggage',
    name: 'KA-BT Baggage Tractor',
    tag: 'Baggage',
    blurb:
      'Compact four-wheel tractor for baggage and container trains, available diesel or battery-electric with regenerative braking.',
    points: ['Diesel or electric', 'Regenerative braking', 'Tight turning circle'],
  },
  {
    image: 'prodCatering',
    name: 'KA-CT Catering Truck',
    tag: 'Catering',
    blurb:
      'Scissor-lift catering body with insulated cabin, powered platform bridge and anti-collision aircraft protection.',
    points: ['Insulated body', 'Powered bridge', 'Anti-collision guard'],
  },
  {
    image: 'prodDeicer',
    name: 'KA-DI De-Icing Vehicle',
    tag: 'Winter ops',
    blurb:
      'Single-operator de-icer with heated fluid tanks, proportional blend control and a telescopic boom with enclosed basket.',
    points: ['Blend control', 'Heated tanks', 'Enclosed basket'],
  },
];

/**
 * Featured products — larger, alternating rows rather than another card grid.
 *
 * The categories section above is already a 6-up grid; repeating that shape
 * here would make the two sections read as one long undifferentiated wall.
 * Alternating image/copy gives each product room for real specification detail,
 * which is what a buyer at this stage is actually looking for.
 */
export default function AviationFeatured() {
  return (
    <Box component="section" id="featured" sx={{ py: { xs: 8, md: 13 }, bgcolor: '#f6f9ff' }}>
      <Container maxWidth="lg">
        <SectionHeading
          overline="Featured equipment"
          title="Built for the turnaround, proven on the ramp"
          subtitle="A selection from the current range. Every unit is configurable to your fleet mix, apron layout and local regulations."
        />

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: { xs: 4, md: 7 } }}>
          {PRODUCTS.map((p, i) => {
            const flip = i % 2 === 1;
            return (
              <Reveal key={p.name}>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                    gap: { xs: 2.5, md: 5 },
                    alignItems: 'center',
                    p: { xs: 2, md: 2.5 },
                    borderRadius: '24px',
                    bgcolor: '#fff',
                    border: '1px solid #e6eefb',
                    boxShadow: '0 6px 24px rgba(10,42,82,0.06)',
                    transition: 'box-shadow 300ms ease, transform 300ms ease',
                    '&:hover': {
                      boxShadow: '0 22px 50px rgba(10,42,82,0.13)',
                      transform: 'translateY(-4px)',
                    },
                    '&:hover .prod-img': { transform: 'scale(1.05)' },
                  }}
                >
                  <Box
                    sx={{
                      // `order` rather than swapping the markup: the DOM stays in
                      // reading order for screen readers and keyboard users, and
                      // the visual alternation is presentation only. On mobile
                      // the image always leads.
                      order: { xs: 0, md: flip ? 1 : 0 },
                      overflow: 'hidden',
                      borderRadius: '18px',
                    }}
                  >
                    <Box className="prod-img" sx={{ transition: 'transform 560ms cubic-bezier(0.22,1,0.36,1)' }}>
                      <GseImage name={p.image} rounded="18px" />
                    </Box>
                  </Box>

                  <Box sx={{ px: { xs: 0.5, md: 2 }, py: { xs: 1, md: 2 } }}>
                    <Box
                      sx={{
                        display: 'inline-block',
                        px: 1.4,
                        py: 0.5,
                        mb: 1.75,
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 800,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        color: BRAND.blue,
                        bgcolor: '#eaf3ff',
                      }}
                    >
                      {p.tag}
                    </Box>

                    <Typography
                      component="h3"
                      sx={{
                        fontSize: { xs: 22, md: 27 },
                        fontWeight: 800,
                        color: BRAND.ink,
                        lineHeight: 1.2,
                        mb: 1.5,
                      }}
                    >
                      {p.name}
                    </Typography>

                    <Typography sx={{ fontSize: 15.5, lineHeight: 1.75, color: BRAND.slate, mb: 2.5 }}>
                      {p.blurb}
                    </Typography>

                    <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mb: 3.25, display: 'grid', gap: 1 }}>
                      {p.points.map((pt) => (
                        <Box
                          component="li"
                          key={pt}
                          sx={{ display: 'flex', alignItems: 'center', gap: 1.25, fontSize: 14.5, color: BRAND.ink }}
                        >
                          <Box
                            aria-hidden="true"
                            sx={{
                              width: 20,
                              height: 20,
                              flexShrink: 0,
                              borderRadius: '50%',
                              display: 'grid',
                              placeItems: 'center',
                              bgcolor: '#e6f6ec',
                              color: '#1c8a4b',
                            }}
                          >
                            <Box component="svg" viewBox="0 0 24 24" sx={{ width: 12, height: 12 }}>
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
                          {pt}
                        </Box>
                      ))}
                    </Box>

                    <Button
                      variant="outlined"
                      onClick={() => scrollToSection('contact')}
                      sx={{
                        px: 2.8,
                        py: 1.15,
                        color: BRAND.blue,
                        borderColor: '#c9dcfa',
                        fontWeight: 700,
                        '&:hover': {
                          borderColor: BRAND.blue,
                          bgcolor: '#eaf3ff',
                        },
                      }}
                    >
                      Learn More
                    </Button>
                  </Box>
                </Box>
              </Reveal>
            );
          })}
        </Box>
      </Container>
    </Box>
  );
}
