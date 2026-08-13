/**
 * Builds Google Play Store screenshot assets from REAL device captures.
 *
 * Nothing here redraws the app: each asset is the untouched capture placed
 * inside a device frame, with the OS status bar and the system navigation bar
 * cropped away (framing, not editing). Headlines describe only what is visible
 * in the shot they sit above.
 *
 * The one alteration is a blur over a real worker's mobile number on the
 * monthly-attendance shot — redaction of personal data, not a change to the UI.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, 'raw').replace(/\\/g, '/');
mkdirSync(join(HERE, 'html'), { recursive: true });

/* ---------------------------------------------------------------- geometry */
// Phone captures are 1080x2400. Crop the status bar off the top and Android's
// own navigation bar off the bottom so the frame holds app UI only.
const PHONE = { w: 1080, h: 2400, top: 100, bottom: 2280, screenW: 640, radius: 44, bezel: 13 };
// Tablet captures are 1600x2560 (device driven to a tablet-sized viewport).
const TABLET = { w: 1600, h: 2560, top: 108, bottom: 2492, screenW: 1108, radius: 26, bezel: 16 };

const frameGeom = (d) => {
  const scale = d.screenW / d.w;
  return {
    scale,
    imgW: Math.round(d.w * scale),
    imgH: Math.round(d.h * scale),
    offset: Math.round(d.top * scale),
    screenH: Math.round((d.bottom - d.top) * scale),
  };
};

/* ------------------------------------------------------------------- style */
const CSS = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:100%;height:100%}
body{
  font-family:'Segoe UI',Roboto,-apple-system,'Helvetica Neue',Arial,sans-serif;
  -webkit-font-smoothing:antialiased;
  background:#EEF1F8;
  overflow:hidden;
}
.canvas{position:relative;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;overflow:hidden}
.canvas::before{
  content:'';position:absolute;inset:0;
  background:
    radial-gradient(120% 70% at 50% -12%, #EAEBFF 0%, rgba(234,235,255,0) 62%),
    radial-gradient(90% 55% at 108% 8%, #E2F0FF 0%, rgba(226,240,255,0) 60%),
    linear-gradient(180deg,#F7F8FC 0%,#EAEDF6 100%);
}
/* a faint grid, the same 1px hairline the app uses for table rules */
.canvas::after{
  content:'';position:absolute;inset:0;opacity:.5;
  background-image:linear-gradient(rgba(99,102,241,.055) 1px,transparent 1px),
                   linear-gradient(90deg,rgba(99,102,241,.055) 1px,transparent 1px);
}
.inner{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;width:100%;height:100%}
/* The copy block is a FIXED height so the device sits at the same y in every
   asset — a one-line headline must not push the phone down the canvas, or the
   set jumps about as the store carousel is swiped. */
.head{display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%}

.brand{display:flex;align-items:center;gap:var(--brand-gap);color:#5B5F73;letter-spacing:.14em;text-transform:uppercase;font-weight:700}
.brand span{display:block;width:var(--dot);height:var(--dot);border-radius:50%;background:linear-gradient(135deg,#6366F1,#8B5CF6)}

/* 700, not 800 — Windows maps 800 to Segoe UI Black, which reads as a poster
   face rather than the enterprise tone the app itself uses. */
h1{color:#101527;font-weight:700;letter-spacing:-.022em;text-align:center;line-height:1.14}
h1 em{font-style:normal;color:#5B54E8}
p.sub{color:#5A6076;text-align:center;line-height:1.42;font-weight:500}

.device{position:relative;background:linear-gradient(160deg,#20263A 0%,#0C1120 52%,#161C2E 100%);
  box-shadow:0 2px 0 rgba(255,255,255,.16) inset,0 40px 80px -28px rgba(15,23,42,.55),0 8px 24px -8px rgba(15,23,42,.35)}
.screen{position:relative;overflow:hidden;background:#F4F6FB}
.screen img{display:block;position:absolute;left:0;top:0}
/* Redaction: a blurred copy of the same pixels, clipped to the region. Reads as
   a deliberate privacy blur rather than a rendering fault. */
.redact{position:absolute;overflow:hidden}
.redact img{filter:blur(11px) saturate(.6);transform:scale(1.18);transform-origin:center}
`;

/* -------------------------------------------------------------------- html */
const page = (d, o) => {
  const g = frameGeom(d);
  const redact = (o.redact || [])
    .map((r) => {
      const x = Math.round(r.x * g.scale);
      const y = Math.round(r.y * g.scale) - g.offset;
      const w = Math.round(r.w * g.scale);
      const h = Math.round(r.h * g.scale);
      return `<div class="redact" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">
        <img src="${RAW}/${o.shot}" style="width:${g.imgW}px;height:${g.imgH}px;left:${-x}px;top:${-(y + g.offset)}px">
      </div>`;
    })
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"><style>
${CSS}
body{width:${o.canvasW}px;height:${o.canvasH}px}
.inner{padding:${o.padTop}px 0 0}
.brand{--brand-gap:${o.k(11)}px;--dot:${o.k(11)}px;font-size:${o.k(19)}px;margin-bottom:${o.k(26)}px}
h1{font-size:${o.k(62)}px;max-width:${o.k(880)}px}
p.sub{font-size:${o.k(29)}px;max-width:${o.k(760)}px;margin-top:${o.k(20)}px}
.head{height:${o.headH}px}
.device{margin-top:${o.gap}px;padding:${d.bezel}px;border-radius:${d.radius + d.bezel}px}
.screen{width:${d.screenW}px;height:${g.screenH}px;border-radius:${d.radius}px}
.screen img{width:${g.imgW}px;height:${g.imgH}px;top:${-g.offset}px}
</style></head><body><div class="canvas"><div class="inner">
  <div class="head">
    <div class="brand"><span></span>Kamdhenu Aviation</div>
    <h1>${o.title}</h1>
    ${o.sub ? `<p class="sub">${o.sub}</p>` : ''}
  </div>
  <div class="device"><div class="screen">
    <img src="${RAW}/${o.shot}">
    ${redact}
  </div></div>
</div></div></body></html>`;
};

/* ------------------------------------------------------------------ assets */
// Headlines state only what the screenshot underneath actually shows.
const PHONE_SHOTS = [
  {
    shot: '01-dashboard.png',
    title: 'Your whole operation,<br><em>on one screen</em>',
    sub: 'Sites, work orders, equipment, materials, members and job works — counted live.',
  },
  {
    shot: '04-attendance.png',
    title: 'Attendance by <em>face scan</em>',
    sub: 'Tap the camera, scan a face, and IN or OUT is marked against the right person.',
  },
  {
    shot: '02-jobwork.png',
    title: 'Every job work,<br><em>tracked to the unit</em>',
    sub: 'Date, site, equipment and status for all 122 job works — exportable to Excel or PDF.',
  },
  {
    shot: '03-equipment.png',
    title: 'Progress counted,<br><em>never estimated</em>',
    sub: 'Pending, in progress and done are derived from the job works themselves.',
  },
  // Daily rather than Monthly on the phone: the monthly matrix is cut off at
  // the ROLE column on a 1080px screen, so it shows a table without showing the
  // thing it is for — and its MOBILE column is real workers' phone numbers.
  {
    shot: '07-daily.png',
    title: 'Attendance,<br><em>day by day</em>',
    sub: 'In time, out time, the photo taken at each punch, and hours worked.',
  },
  {
    shot: '08-stock.png',
    title: 'Material stock that<br><em>keeps itself current</em>',
    sub: 'Stock is IN minus OUT across every voucher — nothing to reconcile by hand.',
  },
];

const TABLET_SHOTS = [
  {
    shot: 't1-dashboard.png',
    title: 'The same app, <em>more room</em>',
    sub: 'On a tablet the navigation opens out and the panels sit side by side.',
  },
  {
    shot: 't2-jobwork.png',
    title: 'Every column, <em>nothing folded away</em>',
    sub: 'Start, done and pending quantity, units, dates and status — all 122 job works.',
  },
  {
    shot: 't3-equipment.png',
    title: 'Full tables, <em>no scrolling sideways</em>',
    sub: 'Every equipment unit with its serial, dates worked and status in one view.',
  },
  // Mark Attendance and the monthly matrix were captured on the tablet too, but
  // this workspace has 10 members, so both screens leave two thirds of a tablet
  // blank — a real screen that markets badly. The attendance story is carried by
  // the phone assets, which is also where it is used. Their raw captures are
  // kept (raw/t6-mark.png, raw/t7-monthly.png) if a fuller workspace makes them
  // worth framing; t7 needs the `redact` box below for its MOBILE column.
  {
    shot: 't5-stock.png',
    title: 'All 49 materials, <em>one screen</em>',
    sub: 'Code, quantity in, quantity out and the stock left standing.',
  },
];

/* --------------------------------------------------- 1024x500 feature graphic */
// The mark is the app's own logo, copied verbatim from
// public/kamdhenu-aviation-favicon.svg — not a redrawn lookalike.
const LOGO = `<svg viewBox="0 0 64 64" fill="none" width="46" height="46">
  <defs><linearGradient id="kavBlue" x1="8" y1="56" x2="56" y2="8" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#0a4da3"/><stop offset="1" stop-color="#2196f3"/></linearGradient></defs>
  <rect x="12" y="10" width="9" height="44" rx="3.5" fill="url(#kavBlue)"/>
  <path d="M25 34 L40 54 H51 L33 30 Z" fill="url(#kavBlue)"/>
  <path d="M25 30 L52 8 C55 6 58 8 55.5 11.5 L34 36 L25 36 Z" fill="url(#kavBlue)"/>
  <path d="M33 27 L48 14.5 C49.4 13.4 50.8 14.6 49.7 16 L38 30 L33 30 Z" fill="#ffffff" opacity="0.85"/>
</svg>`;

// Two real captures, cropped exactly as the screenshots are (status bar and
// system nav bar removed) and set in the same bezel.
const featurePhone = (shot, w) => {
  const scale = w / PHONE.w;
  return `<div class="fdev" style="width:${w + 16}px;padding:8px;border-radius:${Math.round(w * 0.09) + 8}px">
    <div class="fscreen" style="width:${w}px;height:${Math.round((PHONE.bottom - PHONE.top) * scale)}px;border-radius:${Math.round(w * 0.09)}px">
      <img src="${RAW}/${shot}" style="width:${w}px;height:${Math.round(PHONE.h * scale)}px;top:${-Math.round(PHONE.top * scale)}px">
    </div></div>`;
};

const FEATURE = `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1024px;height:500px;overflow:hidden}
body{font-family:'Segoe UI',Roboto,-apple-system,Arial,sans-serif;-webkit-font-smoothing:antialiased;background:#0A0F1E}
.fg{position:relative;width:1024px;height:500px;overflow:hidden;
  background:
    radial-gradient(58% 120% at 82% 42%, rgba(56,120,255,.34) 0%, rgba(56,120,255,0) 62%),
    radial-gradient(52% 100% at 6% 0%, rgba(139,92,246,.30) 0%, rgba(139,92,246,0) 60%),
    linear-gradient(118deg,#080D1B 0%,#101A33 52%,#16204A 100%)}
.fg::after{content:'';position:absolute;inset:0;opacity:.55;
  background-image:linear-gradient(rgba(148,180,255,.055) 1px,transparent 1px),
                   linear-gradient(90deg,rgba(148,180,255,.055) 1px,transparent 1px);
  background-size:34px 34px}
.copy{position:absolute;left:66px;top:0;height:100%;width:560px;display:flex;flex-direction:column;justify-content:center;z-index:3}
.lockup{display:flex;align-items:center;gap:16px;margin-bottom:26px}
.tile{width:70px;height:70px;border-radius:19px;background:#fff;display:flex;align-items:center;justify-content:center;
  box-shadow:0 10px 26px -10px rgba(33,150,243,.7)}
.name{color:#fff;font-size:38px;font-weight:700;letter-spacing:-.02em;line-height:1.1}
.kicker{color:#8DA6D8;font-size:13px;font-weight:700;letter-spacing:.19em;text-transform:uppercase;margin-top:6px}
.tag{color:#DCE5F7;font-size:26px;font-weight:600;line-height:1.38;max-width:428px}
.tag b{color:#fff;font-weight:700}
.pills{display:flex;gap:10px;margin-top:30px;max-width:470px}
.pill{color:#C6D6F5;font-size:14px;font-weight:600;letter-spacing:.02em;padding:8px 15px;border-radius:999px;
  background:rgba(148,180,255,.10);border:1px solid rgba(148,180,255,.22)}
.stage{position:absolute;right:-8px;top:0;width:430px;height:100%;z-index:2}
.fdev{position:absolute;background:linear-gradient(160deg,#28304A 0%,#0B1020 55%,#1A2138 100%);
  box-shadow:0 2px 0 rgba(255,255,255,.14) inset,0 34px 64px -22px rgba(0,0,0,.72)}
.fscreen{position:relative;overflow:hidden;background:#F4F6FB}
.fscreen img{display:block;position:absolute;left:0}
</style></head><body><div class="fg">
  <div class="copy">
    <div class="lockup">
      <div class="tile">${LOGO}</div>
      <div><div class="name">Kamdhenu Aviation</div><div class="kicker">Ground support equipment</div></div>
    </div>
    <div class="tag">Job works tracked <b>to the unit.</b><br>Attendance verified by <b>face.</b></div>
    <div class="pills">
      <div class="pill">Job works</div><div class="pill">Material stock</div><div class="pill">Face attendance</div>
    </div>
  </div>
  <div class="stage">
    <div style="position:absolute;left:6px;top:78px;transform:rotate(-7deg)">${featurePhone('04-attendance.png', 172)}</div>
    <div style="position:absolute;left:196px;top:36px;transform:rotate(-7deg)">${featurePhone('01-dashboard.png', 206)}</div>
  </div>
</div></body></html>`;

const files = [];
writeFileSync(join(HERE, 'html', 'feature-graphic.html'), FEATURE);
files.push({ name: 'feature-graphic.html', w: 1024, h: 500 });

PHONE_SHOTS.forEach((s, i) => {
  const name = `phone-${String(i + 1).padStart(2, '0')}.html`;
  writeFileSync(
    join(HERE, 'html', name),
    page(PHONE, { ...s, canvasW: 1080, canvasH: 1920, padTop: 92, headH: 312, gap: 56, k: (n) => n }),
  );
  files.push({ name, w: 1080, h: 1920 });
});
TABLET_SHOTS.forEach((s, i) => {
  const name = `tablet-${String(i + 1).padStart(2, '0')}.html`;
  writeFileSync(
    join(HERE, 'html', name),
    page(TABLET, { ...s, canvasW: 1600, canvasH: 2400, padTop: 104, headH: 348, gap: 62, k: (n) => Math.round(n * 1.12) }),
  );
  files.push({ name, w: 1600, h: 2400 });
});

writeFileSync(join(HERE, 'html', 'manifest.json'), JSON.stringify(files, null, 2));
console.log(`${files.length} compositions written to store-assets/html`);
