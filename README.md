# Cutgrove

**An offline sheet cut-list optimizer for plywood, MDF, and other rectangular stock.** Turn a parts list into full straight cuts, see exactly where the blade kerf goes, and take a numbered cut sequence to the shop. Built for DIY furniture projects and small shops that need to check a layout before cutting.

![Cutgrove showing 11 cabinet parts placed across two sheets. The first straight cut is highlighted at 270 mm.](assets/demo.webp)

## Quick start

1. Open [Cutgrove.html](Cutgrove.html) on GitHub and click **Download raw file**.
2. Open the downloaded file in your browser. No installation, sign-in, or internet is needed.
3. Enter sheet width, height, kerf, and uniform edge margin in millimetres. Paste a list of parts and choose **Plan cuts**. Select a sheet or a numbered cut to inspect it, then download **Sheet SVG**, **Cut sequence CSV**, **Part list CSV**, or **Print cut packet**.

## Try the workshop demo

The preloaded [bench-cabinet list](examples/bench-cabinet.csv) puts **11 pieces on two 1,200 × 600 mm sheets**. An 8 mm margin on each edge leaves a 1,184 × 584 mm usable frame. With a 3.2 mm kerf, the pieces cover **77.3% of the usable area** across the two sheets; the plan calls for **21 cuts** inside those frames. Select cut **01** on Sheet 1 to see the 270 mm vertical cut. Section `S1A` is the left piece; `S1B` begins after the 3.2 mm of material removed by the cut.

The cut CSV includes sheet, step, parent-section dimensions, offset and child section IDs. The part CSV matches each piece to its final section and lists any unplaced pieces. The SVG is a reference drawing for the selected sheet, not a CNC toolpath.

## Take the plan to the workshop

Choose **Print cut packet** to print or save a single PDF containing **every sheet**, not just the open diagram. Each sheet begins on a new page with its drawing, numbered cuts, parent sections and finished part sizes; longer tables flow onto continuation pages. The workshop demo gives two sheet pages with all 21 cuts. Unplaced parts get a separate checklist with no cut instructions, even when nothing fits. If you change an input, choose **Plan cuts** again before printing. The printable diagrams are schematic, not cutting templates. Read the millimetre measurements rather than measuring the paper.

## Enter your own parts

Paste one part type per row with comma or tab delimiters. The optional header is `part,width,height,quantity,rotation`. Names should be unique and cannot contain the delimiter. The inputs support two decimal places.

```text
Side panel, 510, 280, 2, fixed
Shelf, 474, 275, 3, rotate
```

- **fixed** keeps the width and height in the entered orientation; use it when the panel must follow the stock grain.
- **rotate** allows a 90° rotation. A rotation is marked on both the map and the part list.
- Edge margin is excluded from the plan. Measurements for the first cut on a sheet start at the top-left of that **usable frame**, not the edge of the untrimmed stock. Later cuts measure from the indicated parent section.
- Each cut spans its entire current section. Exact fits need no cut along that axis. An edge sliver narrower than the chosen kerf is not assumed cuttable. Parts that do not fit are reported, not scaled or dropped silently.

Twelve deterministic packing passes compare fill and leftover geometry. The plan minimizes sheets **among those passes**, not across every possible arrangement. It uses one sheet size per plan and up to 150 pieces. It does not account for defects, machine-specific clearance, clamping, or CNC paths. Confirm the resulting dimensions and cut order against your actual stock and equipment before cutting.

<details>
<summary>Mobile capture</summary>

![Cutgrove on a 390 px viewport with a stacked form, sheet map and cut sequence.](assets/mobile.webp)

</details>

## Developer checks

```sh
node scripts/build.mjs
node --test test/core.test.mjs
```

The build uses no npm dependencies and produces a single HTML file. Integer hundredths of a millimetre preserve exact placement and kerf calculations. The application uses a hashed inline script and makes no network requests or persistent storage writes.

For the optional browser suite, install Python Playwright and Chromium, then run `python test/browser.py`. Set `CHROMIUM` to an existing Chromium executable if needed and set `AXE_JS` to a local axe-core script for the accessibility checks. The suite opens a fresh copy of the shipped artifact from an empty directory with network access disabled.

With Python Playwright, Chromium and pypdf available, run the print-specific suite with `python test/print.py`. It checks A4 and Letter PDF text, split tables, no-fit and exact-fit cases, and stale inputs from a local copy of the standalone HTML.

**Share blurb:** Cutgrove turns a plywood cutting list into an offline, kerf-aware sheet diagram and numbered straight-cut sequence. Download a single HTML file and test the cabinet demo.
