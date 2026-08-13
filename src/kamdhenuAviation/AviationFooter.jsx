import React from 'react';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Link from '@mui/material/Link';
import AviationLogo from './AviationLogo';
import { scrollToSection, BRAND } from './aviationShared';
import KamdhenuFooter from '../kamdhenu/components/KamdhenuFooter.jsx';
import { COMPANY_LINKS } from '../kamdhenu/kamdhenuLinks.js';

const PRODUCTS = [
  'Tow Tractors',
  'Passenger Stairs',
  'Belt Loaders',
  'Cargo Equipment',
  'Ground Power Units',
  'Utility Vehicles',
];

const QUICK_LINKS = [
  { label: 'Products', id: 'products' },
  { label: 'Featured Equipment', id: 'featured' },
  { label: 'Capabilities', id: 'why-us' },
  { label: 'Industries', id: 'industries' },
  { label: 'About', id: 'about' },
  { label: 'Contact', id: 'contact' },
];

const CONTACT = [
  {
    label: 'Address',
    value: 'Kamdhenu Aviation, Airport Road Industrial Area, India',
    icon: 'M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z',
    circles: [[12, 10, 2.6]],
  },
  { label: 'Phone', value: '+91 00000 00000', icon: 'M6 3h3l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4 5.2 2 2 0 0 1 6 3Z' },
  { label: 'Email', value: 'sales@kamdhenuaviation.com', icon: 'M3 6h18v12H3zM3 7l9 6 9-6' },
];

const SOCIALS = [
  { name: 'LinkedIn', d: 'M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3zM10 9h3.8v1.7h.05a4.2 4.2 0 0 1 3.75-2c4 0 4.75 2.6 4.75 6V21h-4v-5.6c0-1.35-.03-3.1-1.9-3.1s-2.2 1.47-2.2 3v5.7h-4Z' },
  { name: 'X', d: 'M3 3h4.5l4.2 5.8L16.8 3H21l-7 8.6L21.4 21h-4.6l-4.5-6.2L6.8 21H3l7.4-9.1Z' },
  { name: 'YouTube', d: 'M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8ZM10 15V9l5.2 3Z' },
];

const linkSx = {
  color: 'rgba(255,255,255,0.68)',
  fontSize: 14.5,
  textDecoration: 'none',
  cursor: 'pointer',
  display: 'block',
  width: 'fit-content',
  py: 0.55,
  border: 0,
  background: 'none',
  font: 'inherit',
  transition: 'color 160ms ease, transform 160ms ease',
  '&:hover': { color: BRAND.accent, transform: 'translateX(3px)' },
};

function ColHeading({ children }) {
  return (
    <Typography
      component="h3"
      sx={{
        fontWeight: 800,
        fontSize: 14,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        mb: 2.25,
        color: '#fff',
      }}
    >
      {children}
    </Typography>
  );
}

/** Rich four-column footer. `KamdhenuFooter` is kept at the very bottom — it is
 *  the shared product credit line used across the whole Kamdhenu surface. */
export default function AviationFooter() {
  const year = new Date().getFullYear();

  return (
    <Box
      component="footer"
      sx={{
        position: 'relative',
        color: '#fff',
        background: `linear-gradient(160deg, ${BRAND.navyDeep} 0%, ${BRAND.navy} 60%, #0b2c56 100%)`,
        pt: { xs: 7, md: 10 },
        pb: 3,
      }}
    >
      <Container maxWidth="lg">
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, 1fr)',
              md: '1.6fr 1fr 1fr 1.4fr',
            },
            gap: { xs: 5, md: 6 },
          }}
        >
          {/* Brand */}
          <Box>
            <AviationLogo size={40} variant="light" />
            <Typography
              sx={{ color: 'rgba(255,255,255,0.68)', fontSize: 14.5, lineHeight: 1.75, mt: 2.5, maxWidth: 330 }}
            >
              Ground support equipment engineered, built and supported for airports, cargo
              terminals, MRO facilities and defence operators — plus aircraft painting and
              surface treatment.
            </Typography>

            <Box sx={{ display: 'flex', gap: 1.25, mt: 3 }}>
              {SOCIALS.map((s) => (
                <Box
                  key={s.name}
                  component="a"
                  href="#"
                  aria-label={s.name}
                  onClick={(e) => e.preventDefault()}
                  sx={{
                    width: 38,
                    height: 38,
                    borderRadius: '11px',
                    display: 'grid',
                    placeItems: 'center',
                    color: 'rgba(255,255,255,0.8)',
                    bgcolor: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.14)',
                    transition: 'background-color 180ms ease, color 180ms ease, transform 180ms ease',
                    '&:hover': {
                      bgcolor: BRAND.accent,
                      color: '#22160a',
                      transform: 'translateY(-2px)',
                    },
                  }}
                >
                  <Box component="svg" viewBox="0 0 24 24" sx={{ width: 18, height: 18 }} aria-hidden="true">
                    <path d={s.d} fill="currentColor" />
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>

          {/* Products */}
          <Box>
            <ColHeading>Products</ColHeading>
            <Box component="nav" aria-label="Products">
              {PRODUCTS.map((p) => (
                <Link key={p} component="button" type="button" onClick={() => scrollToSection('products')} sx={{ ...linkSx, textAlign: 'left' }}>
                  {p}
                </Link>
              ))}
            </Box>
          </Box>

          {/* Quick links */}
          <Box>
            <ColHeading>Quick Links</ColHeading>
            <Box component="nav" aria-label="Footer">
              {QUICK_LINKS.map((l) => (
                <Link key={l.id} component="button" type="button" onClick={() => scrollToSection(l.id)} sx={{ ...linkSx, textAlign: 'left' }}>
                  {l.label}
                </Link>
              ))}
            </Box>
          </Box>

          {/* Contact */}
          <Box>
            <ColHeading>Contact</ColHeading>
            <Box sx={{ display: 'grid', gap: 2 }}>
              {CONTACT.map((c) => (
                <Box key={c.label} sx={{ display: 'flex', gap: 1.5 }}>
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 34,
                      height: 34,
                      flexShrink: 0,
                      borderRadius: '10px',
                      display: 'grid',
                      placeItems: 'center',
                      bgcolor: 'rgba(255,255,255,0.08)',
                      border: '1px solid rgba(255,255,255,0.13)',
                      color: BRAND.accent,
                    }}
                  >
                    <Box component="svg" viewBox="0 0 24 24" sx={{ width: 17, height: 17 }}>
                      <path d={c.icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      {(c.circles || []).map((ci, i) => (
                        <circle key={i} cx={ci[0]} cy={ci[1]} r={ci[2]} fill="none" stroke="currentColor" strokeWidth="1.8" />
                      ))}
                    </Box>
                  </Box>
                  <Box>
                    <Typography sx={{ fontSize: 11.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.44)', mb: 0.3 }}>
                      {c.label}
                    </Typography>
                    <Typography sx={{ fontSize: 14.5, color: 'rgba(255,255,255,0.86)', lineHeight: 1.6 }}>
                      {c.value}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>

        {/* Bottom bar */}
        <Box
          sx={{
            mt: { xs: 5, md: 7 },
            pt: 3,
            borderTop: '1px solid rgba(255,255,255,0.12)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1.5,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Typography sx={{ fontSize: 13.5, color: 'rgba(255,255,255,0.55)' }}>
            © {year} Kamdhenu Aviation. All rights reserved. Managed by Kamdhenu Paints.
          </Typography>
          {/* Real destinations on kamdhenupaints.com. These used to be two
              labels that scrolled to the contact section — a Privacy Policy
              link that shows you a phone number is worse than none, and the
              Play listing points at the same URLs. */}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
            {COMPANY_LINKS.map((l) => (
              <Link
                key={l.key}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ ...linkSx, fontSize: 13.5, py: 0, '&:hover': { color: BRAND.accent, transform: 'none' } }}
              >
                {l.label}
              </Link>
            ))}
          </Box>
        </Box>

        <Box sx={{ mt: 2 }}>
          <KamdhenuFooter />
        </Box>
      </Container>
    </Box>
  );
}
