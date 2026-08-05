# Landing page photos — drop them here

Put your Ground Support Equipment photos in **this folder**. Nothing else to do:
no imports, no code changes. The landing page picks them up automatically and
the on-screen placeholder disappears.

## Naming

Use the exact name from the list below, with any of these extensions:
`.jpg` `.jpeg` `.png` `.webp` `.avif`

```
src/assets/gse/hero-apron.jpg          <- fills the hero
src/assets/gse/cat-tow-tractor.webp    <- fills the Tow Tractors card
```

The name before the extension is what matters. `.webp` is worth preferring —
usually 25–35% smaller than `.jpg` at the same quality.

## The full list

| File name | Used for | Suggested size |
|---|---|---|
| `hero-apron` | Hero — main apron scene | 1600 × 1100 |
| `hero-pushback` | Hero — floating card | 640 × 460 |
| `hero-belt-loader` | Hero — floating card | 640 × 460 |
| `cat-tow-tractor` | Category: Tow Tractors | 800 × 560 |
| `cat-passenger-stairs` | Category: Passenger Stairs | 800 × 560 |
| `cat-belt-loader` | Category: Belt Loaders | 800 × 560 |
| `cat-cargo-equipment` | Category: Cargo Equipment | 800 × 560 |
| `cat-ground-power-unit` | Category: Ground Power Units | 800 × 560 |
| `cat-utility-vehicles` | Category: Airport Utility Vehicles | 800 × 560 |
| `product-pushback-tractor` | Featured product | 900 × 620 |
| `product-baggage-tractor` | Featured product | 900 × 620 |
| `product-catering-truck` | Featured product | 900 × 620 |
| `product-deicing-vehicle` | Featured product | 900 × 620 |
| `about-facility` | About section | 1000 × 760 |
| `cta-ramp` | CTA banner background | 1600 × 700 |

The sizes are **proportions, not crops**. Each frame reserves its aspect ratio
before the image loads so the page never jumps as photos arrive; a photo of a
different shape will letterbox rather than break the layout. Match the rough
proportions and it will look right.

## Alt text

Every slot ships with sensible alt text in `../../kamdhenuAviation/gseImages.js`.
Once you supply real photos, edit the `alt` strings there to describe the actual
photograph — screen readers read them aloud, and "Tow Tractors" is a category,
not a description.

## Hosting elsewhere instead

To serve from a CDN rather than bundling, add a `url` to the slot in
`gseImages.js`:

```js
heroApron: { ..., url: 'https://cdn.example.com/apron.jpg' },
```

A `url` always wins over a local file.

## Licensing

Only use photography you own or that is licensed for commercial use. Free
commercial sources include Unsplash, Pexels and Pixabay — check each photo's
licence, since a few carry restrictions. Photos of your own equipment are
better than stock: they show what you actually sell.
