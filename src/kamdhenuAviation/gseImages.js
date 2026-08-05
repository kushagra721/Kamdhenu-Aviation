/**
 * ============================================================================
 *  KAMDHENU AVIATION — LANDING PAGE IMAGE MANIFEST
 * ============================================================================
 *
 *  HOW TO ADD A PHOTO
 *  ------------------
 *  Drop a file into  src/assets/gse/  using the exact `file` name below.
 *  That is the whole job — no code change, no import, no rebuild config.
 *  Vite picks it up (see `GseImage.jsx`), and the placeholder is replaced by
 *  the real photo automatically.
 *
 *      src/assets/gse/hero-apron.jpg      ->  fills the hero
 *      src/assets/gse/cat-tow-tractor.jpg ->  fills the Tow Tractors card
 *
 *  Accepted extensions: .jpg .jpeg .png .webp .avif — the name before the
 *  extension is what matters, so `hero-apron.webp` works just as well.
 *
 *  Prefer hosting elsewhere (CDN, S3)? Put an absolute URL on the slot instead:
 *      heroApron: { ..., url: 'https://cdn.example.com/apron.jpg' }
 *  A `url` always wins over a local file.
 *
 *  WHY THE SIZES MATTER
 *  --------------------
 *  `w`/`h` are not a crop instruction — they set the CSS aspect ratio of the
 *  frame, which is reserved *before* the image loads. That is what stops the
 *  page jumping around as photos arrive (cumulative layout shift), so a photo
 *  of a different ratio will letterbox rather than break the layout. Supply
 *  roughly these proportions and it will look right.
 *
 *  `alt` is real alt text, read aloud by screen readers — edit it to describe
 *  the actual photo you supply, not the category.
 * ============================================================================
 */

/** Where photos live, quoted in the on-screen placeholder so it is obvious. */
export const GSE_IMAGE_DIR = 'src/assets/gse';

export const GSE_IMAGES = {
  // ---- Hero -------------------------------------------------------------
  heroApron: {
    file: 'hero-apron',
    w: 1600,
    h: 1100,
    alt: 'Aircraft on the apron surrounded by ground support equipment during turnaround',
    label: 'Apron turnaround — hero',
  },
  heroPushback: {
    file: 'hero-pushback',
    w: 640,
    h: 460,
    alt: 'Pushback tractor connected to the nose gear of an airliner',
    label: 'Pushback tractor',
  },
  heroBeltLoader: {
    file: 'hero-belt-loader',
    w: 640,
    h: 460,
    alt: 'Belt loader positioned at the forward cargo hold of an aircraft',
    label: 'Belt loader',
  },

  // ---- Product categories ----------------------------------------------
  catTowTractor: { file: 'cat-tow-tractor', w: 800, h: 560, alt: 'Aircraft tow tractor on the ramp', label: 'Tow Tractors' },
  catStairs: { file: 'cat-passenger-stairs', w: 800, h: 560, alt: 'Mobile passenger boarding stairs at an aircraft door', label: 'Passenger Stairs' },
  catBeltLoader: { file: 'cat-belt-loader', w: 800, h: 560, alt: 'Belt loader conveyor raised to an aircraft hold', label: 'Belt Loaders' },
  catCargo: { file: 'cat-cargo-equipment', w: 800, h: 560, alt: 'Main deck cargo loader lifting a container to a freighter', label: 'Cargo Equipment' },
  catGpu: { file: 'cat-ground-power-unit', w: 800, h: 560, alt: 'Ground power unit supplying electrical power to a parked aircraft', label: 'Ground Power Units' },
  catUtility: { file: 'cat-utility-vehicles', w: 800, h: 560, alt: 'Airport utility vehicles operating airside', label: 'Airport Utility Vehicles' },

  // ---- Featured products -----------------------------------------------
  prodPushback: { file: 'product-pushback-tractor', w: 900, h: 620, alt: 'Conventional pushback tractor', label: 'Pushback Tractor' },
  prodBaggage: { file: 'product-baggage-tractor', w: 900, h: 620, alt: 'Baggage tractor towing a train of baggage carts', label: 'Baggage Tractor' },
  prodCatering: { file: 'product-catering-truck', w: 900, h: 620, alt: 'Catering truck with its body raised to an aircraft galley door', label: 'Catering Truck' },
  prodDeicer: { file: 'product-deicing-vehicle', w: 900, h: 620, alt: 'De-icing vehicle spraying an aircraft wing', label: 'De-Icing Vehicle' },

  // ---- About ------------------------------------------------------------
  aboutFacility: {
    file: 'about-facility',
    w: 1000,
    h: 760,
    alt: 'Kamdhenu engineering and assembly facility',
    label: 'Engineering facility',
  },

  // ---- CTA banner --------------------------------------------------------
  ctaRamp: {
    file: 'cta-ramp',
    w: 1600,
    h: 700,
    alt: 'Ground crew operating support equipment on an airport ramp at dusk',
    label: 'Ramp operations — CTA banner',
  },
};
