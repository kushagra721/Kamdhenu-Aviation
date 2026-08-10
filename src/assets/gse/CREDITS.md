# Photo credits — Kamdhenu Aviation landing page

Almost every image here is now **AI-generated and supplied by the project owner**
(originals kept in `src/assets/GSE Images/`). They carry **no airline liveries, no
company names and no third-party attribution obligation**, which is why they replaced
the Wikimedia Commons set that used to fill these slots.

> **What changed and why.** The previous set was Wikimedia photography, most of it
> **CC BY-SA** — a copyleft licence — and several frames showed real airline branding
> (Air France, Swissport, JAL liveries). Both were flagged as a risk for a commercial
> marketing site. Neither applies to the current images. The one exception is noted
> below and is public domain.

## Two batches, two jobs

The supplied photos fall into two kinds, and the page uses them accordingly:

- **In-service scenes** (`6n47506n4750…`) — equipment working an aircraft, crew,
  atmosphere. These fill the **hero** and the **CTA banner**, where the job is to show
  the work rather than the machine.
- **Clean product shots** (`1mxwje1mxwje…`) — one machine on an empty apron, no
  aircraft in frame. These fill the **Categories** and **Featured products** grids,
  which are a catalogue: the buyer is looking at the equipment itself.

Mixing the two up is the thing to avoid — a catalogue card cropped out of a busy
turnaround photo reads as a stock image, and a hero of an empty parked machine has no
sense of scale or purpose.

| Slot | Batch | Shows |
|---|---|---|
| hero-apron | scene | Full apron turnaround, several units working at once |
| cta-ramp | scene | *(same photo as hero-apron)* |
| hero-pushback | scene | Pushback tractor coupled to the nose gear at sunset |
| hero-belt-loader | scene | Belt loader at the forward hold with baggage carts |
| cat-tow-tractor | scene | Tow tractor manoeuvring a widebody |
| cat-utility-vehicles | scene | Apron utility/service truck |
| cat-passenger-stairs | product | Self-propelled boarding stairs, staircase raised |
| cat-belt-loader | product | Belt loader, conveyor raised |
| cat-cargo-equipment | product | Main-deck cargo loader, roller deck raised |
| cat-ground-power-unit | product | Towable GPU with cables stowed |
| product-pushback-tractor | product | Heavy pushback tractor, coupling at the front |
| product-baggage-tractor | product | Baggage tractor with a cart train |
| product-catering-truck | product | Catering truck, body raised to galley height |
| about-facility | product | The whole equipment range drawn up together |

## The one remaining third-party photo

| Slot | File | Licence | Author | Source |
|---|---|---|---|---|
| product-deicing-vehicle | `product-deicing-vehicle.jpg` | **Public domain** (US Air Force) | Delanie Stafford | [Out of the snow, into the sky 150203-F-KS317-005.jpg](https://commons.wikimedia.org/wiki/File:Out_of_the_snow%2C_into_the_sky_150203-F-KS317-005.jpg) |

Kept because no de-icing photo has been supplied in either batch. It is public domain —
no attribution or share-alike condition — and carries no airline branding, so it does
not have the problem the rest of the old set had. It is visibly a different style from
everything around it (military, winter, uniformed crew); dropping a
`product-deicing-vehicle.jpg` of your own into this folder replaces it with no code change.

## Supplied but not used

`Gemini_Generated_Image_1mxwje1mxwje1mxw (2).png` — a row of **baggage/cargo dollies**.
No slot fits it: it is not one of the six product families in the Categories grid, and a
seventh entry would leave an orphan card in that 3-column layout. Say the word and it
can become either a new product family or a Featured product.

## Replacing any image

`GseImage` resolves a slot by **filename** via `import.meta.glob` on this folder, so
overwriting a file here is the entire task — see `README.md` and the manifest in
`src/kamdhenuAviation/gseImages.js`.

**Update `alt` in the manifest when the subject changes.** Several slots used to read
"…at an aircraft door" / "…to a parked aircraft" from when they held scene photos; the
product shots have no aircraft in frame, so that text was corrected. Alt text follows
the photo, not the category name.

All images are resized and re-encoded to JPEG q82 for the web. The supplied PNGs are
~1.9 MB each (~36 MB across both batches), which the page could not carry; the shipped
set is well under 2 MB in total.
