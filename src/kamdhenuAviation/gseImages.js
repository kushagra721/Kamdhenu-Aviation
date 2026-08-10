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
  // NOTE ON ALT TEXT: these five now hold clean PRODUCT shots — the machine on
  // an empty apron, no aircraft in frame. The alt text says so. Describing an
  // aircraft that is not in the picture is exactly the mismatch a screen-reader
  // user cannot see past, so it has to follow the photo, not the category name.
  catTowTractor: { file: 'cat-tow-tractor', w: 800, h: 560, alt: 'Tow tractor manoeuvring a widebody aircraft on the apron', label: 'Tow Tractors' },
  catStairs: { file: 'cat-passenger-stairs', w: 800, h: 560, alt: 'Self-propelled passenger boarding stairs with the staircase raised', label: 'Passenger Stairs' },
  catBeltLoader: { file: 'cat-belt-loader', w: 800, h: 560, alt: 'Belt loader with its conveyor raised, parked on the apron', label: 'Belt Loaders' },
  catCargo: { file: 'cat-cargo-equipment', w: 800, h: 560, alt: 'Main deck cargo loader with its scissor-lift roller deck raised', label: 'Cargo Equipment' },
  catGpu: { file: 'cat-ground-power-unit', w: 800, h: 560, alt: 'Towable ground power unit with its output cables stowed', label: 'Ground Power Units' },
  catUtility: { file: 'cat-utility-vehicles', w: 800, h: 560, alt: 'Airport utility vehicles operating airside', label: 'Airport Utility Vehicles' },

  // ---- Featured products -----------------------------------------------
  prodPushback: { file: 'product-pushback-tractor', w: 900, h: 620, alt: 'Heavy pushback tractor with its towing coupling at the front', label: 'Pushback Tractor' },
  prodBaggage: { file: 'product-baggage-tractor', w: 900, h: 620, alt: 'Baggage tractor towing a train of baggage carts', label: 'Baggage Tractor' },
  prodCatering: { file: 'product-catering-truck', w: 900, h: 620, alt: 'Catering truck with its scissor-lift body raised to galley height', label: 'Catering Truck' },
  prodDeicer: { file: 'product-deicing-vehicle', w: 900, h: 620, alt: 'De-icing vehicle spraying an aircraft wing', label: 'De-Icing Vehicle' },

  // ---- About ------------------------------------------------------------
  aboutFacility: {
    file: 'about-facility',
    w: 1000,
    h: 760,
    // Describes the photo actually in the slot. No factory-interior shot was
    // supplied, and alt text has to match what is on screen — a screen reader
    // announcing "assembly facility" over an apron photo is simply wrong. The
    // product-range line-up is the closest thing to "who we are" in the set.
    alt: 'The Kamdhenu ground support equipment range drawn up together on the apron',
    label: 'The product range',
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
