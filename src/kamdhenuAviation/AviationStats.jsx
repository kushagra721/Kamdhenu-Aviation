import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import { useCountUp, BRAND } from './aviationShared';

const STATS = [
  { target: 25, suffix: '+', label: 'Years of experience', hint: 'Engineering since 2000' },
  { target: 1200, suffix: '+', label: 'Units delivered', hint: 'Across five continents' },
  { target: 90, suffix: '+', label: 'Airport clients', hint: 'Commercial & defence' },
  { target: 18, suffix: '', label: 'Countries served', hint: 'With local support' },
];

function Stat({ target, suffix, label, hint }) {
  const [ref, value] = useCountUp(target);
  return (
    <Box ref={ref} sx={{ textAlign: { xs: 'center', sm: 'left' } }}>
      <Typography
        sx={{
          fontSize: { xs: 38, md: 48 },
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: '-0.03em',
          color: '#fff',
          // `tabular-nums` stops the number jittering sideways as it counts —
          // proportional digits are different widths, so 1→2→3 would shuffle
          // the layout on every frame.
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value.toLocaleString()}
        <Box component="span" sx={{ color: BRAND.accent }}>
          {suffix}
        </Box>
      </Typography>
      <Typography sx={{ mt: 1.25, fontSize: 15, fontWeight: 700, color: 'rgba(255,255,255,0.94)' }}>
        {label}
      </Typography>
      <Typography sx={{ mt: 0.4, fontSize: 13, color: 'rgba(255,255,255,0.56)' }}>{hint}</Typography>
    </Box>
  );
}

/** Statistics band — a dark rule between the product sections and the company
 *  story, so the page alternates rather than running white for six screens. */
export default function AviationStats() {
  return (
    <Box
      component="section"
      aria-label="Kamdhenu by the numbers"
      sx={{
        position: 'relative',
        overflow: 'hidden',
        py: { xs: 6.5, md: 9 },
        background: `linear-gradient(120deg, ${BRAND.navyDeep} 0%, ${BRAND.navy} 55%, #0d3a72 100%)`,
      }}
    >
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'radial-gradient(520px 300px at 88% 12%, rgba(33,150,243,0.26), transparent 65%), radial-gradient(420px 260px at 4% 88%, rgba(245,165,36,0.13), transparent 62%)',
        }}
      />
      <Container maxWidth="lg" sx={{ position: 'relative' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
            gap: { xs: 4, md: 3 },
          }}
        >
          {STATS.map((s) => (
            <Stat key={s.label} {...s} />
          ))}
        </Box>
      </Container>
    </Box>
  );
}
