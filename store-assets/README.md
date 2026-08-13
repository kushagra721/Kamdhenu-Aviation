# Play Store graphic assets

Ready to upload: **`out/`** — 1 feature graphic (1024×500), 6 phone (1080×1920)
and 4 tablet (1600×2400) PNGs.

| File | Screen | Headline |
|---|---|---|
| `feature-graphic.png` | Feature graphic, 1024×500 | Job works tracked to the unit. Attendance verified by face. |
| `phone-01.png` | Dashboard | Your whole operation, on one screen |
| `phone-02.png` | Mark Attendance (camera FAB visible) | Attendance by face scan |
| `phone-03.png` | Job Work list | Every job work, tracked to the unit |
| `phone-04.png` | Equipment Progress | Progress counted, never estimated |
| `phone-05.png` | Daily Attendance | Attendance, day by day |
| `phone-06.png` | Material Stock | Material stock that keeps itself current |
| `tablet-01.png` | Dashboard (sidebar layout) | The same app, more room |
| `tablet-02.png` | Job Work list (full table) | Every column, nothing folded away |
| `tablet-03.png` | Equipment Progress (full table) | Full tables, no scrolling sideways |
| `tablet-04.png` | Material Stock | All 49 materials, one screen |

## How these were made

`raw/` holds **real screen captures pulled off the connected device** running the
installed `com.kamdhenuaviation.app` build — not mockups, not re-drawn UI. Nothing
in the app was changed to produce them.

- **Phone** shots: the device at its own 1080×2400 / 420dpi.
- **Tablet** shots: the same device driven to a tablet-sized viewport
  (`adb shell wm size 1600x2560; wm density 200` → a 1280 CSS-px viewport), which
  crosses the app's own 900px breakpoint, so these show the app's **real** wide
  layout — sidebar, side-by-side panels, full tables. Metrics were reset
  afterwards (`wm size reset`, `wm density reset`).

`build.mjs` writes one HTML composition per asset; `render.mjs` screenshots each
at its exact pixel size with headless Chrome. To change a headline or swap a
screen, edit the `PHONE_SHOTS` / `TABLET_SHOTS` arrays and re-run:

```
node build.mjs && node render.mjs
```

## The feature graphic

`out/feature-graphic.png`, 1024×500 PNG. The mark is the app's own logo, copied
verbatim from `public/kamdhenu-aviation-favicon.svg`; the two phones hold the
same real Dashboard and Mark Attendance captures as the screenshots.

All copy sits in the left half, clear of the centre. That is deliberate: if a
promo video is ever added to the listing, Play overlays a play button on the
middle of this graphic, and text under it becomes unreadable. Keep it that way
when editing.

## Rules the compositions follow

- The app UI is the untouched capture. No colours, type, icons, labels, layout or
  navigation were altered, and no screen was redrawn.
- The only crop is the **Android status bar** off the top and the **system
  navigation bar** off the bottom, so the frame holds app UI only. The app's own
  bottom navigation is fully visible.
- Every headline describes something visible in the shot beneath it. No invented
  statistics, no claimed features, no numbers that are not on screen — the counts
  quoted (122 job works, 49 materials) are the ones the app is showing.
- No browser chrome, no localhost, no dev tooling, no watermark.

## Two things to decide before you upload

1. **Real staff data is on screen.** These are your own workers' names, and on the
   attendance screens their photos: Anuj Sonkar, Banty, Deepak, Ghanshyam,
   Mohammad Kaif, Rizwan Ali, Sunil Kumar, Vijay Kumar, Vijay Singh Yadav,
   Kushagra kumar. A Play Store listing is public and permanent. Either confirm
   they are happy to appear, or re-capture with a demo workspace of placeholder
   members and re-run the two scripts — nothing else needs to change.
   Their **mobile numbers are not in any asset**: the two screens that show that
   column (`raw/06-monthly.png`, `raw/t7-monthly.png`) were left out for that
   reason. `build.mjs` keeps a `redact` option (a clipped blur over a region) if
   you ever want to use one of them.

2. **There are no landscape tablet assets, deliberately.** `AndroidManifest.xml`
   sets `android:screenOrientation="portrait"` on `MainActivity`, so the app
   never renders landscape on any device. A landscape mockup would be showing a
   layout the app cannot produce. If landscape tablet support is wanted, that is
   an app change first.

## Captures kept but not used

`raw/00-login.png` (sign-in), `raw/05-more.png` (More menu),
`raw/06-monthly.png` + `raw/t7-monthly.png` (monthly matrix — see above),
`raw/t6-mark.png` (Mark Attendance on tablet). The two tablet attendance screens
are real but leave two-thirds of a tablet blank, because this workspace has 10
members; they are worth framing against a fuller workspace.
