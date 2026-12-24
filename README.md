# Chainmail Builder

Design European 4-in-1 chainmail right in your browser! Enter in your ring AWG/SWG and AR, accounts for ring thickness tilt, gives estimated size. Supports multiple colors and image exports.

![Chainmail Builder with rows of rings in eight colors](docs/screenshot.png)

## Features

- Place, erase and box-select rings
- Use eight ring colors, with a count of each
- Set the wire gauge (AWG or SWG) and inner diameter, and see if the rings will work for this weave
- Set the grid size in rings, centimeters or inches
- See real-size rulers, a ring count and an estimated size
- Save your design as a PNG

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/vpanguin/chainmail-builder.git
cd chainmail-builder
npm install
npm run dev
```

Then open the link it prints, usually http://localhost:5173.

## How to use it

1. **Pick your rings.** Click **Advanced**, choose a gauge and inner diameter, then click **Apply**. Fractions like `5/32` work too.
2. **Set the size.** Type a width and height, choose rings, cm or inches, then click **Resize**. The app uses the closest whole number of rings, up to 500 × 500. You can also click the **+** buttons on the right and bottom edges to add a column or row.
3. **Draw.** Pick a color, then click or drag on the grid to place rings. Draw over a ring to change its color.
4. **Save.** Click **Save PNG** to download a picture of your design.

> **Your design saves itself** in your browser as you work, so it's still there after a refresh. It stays on that one browser and computer, and clearing your browsing data deletes it. Undo steps aren't kept, and a PNG can't be loaded back in.

### Controls

| Action | How |
|---|---|
| Place rings | Left-click or drag in **Place** mode |
| Erase rings | Right-click or drag, or use **Erase** mode |
| Fill an area with the picked color | Drag a box in **Select** mode |
| Clear an area | Right-drag a box in **Select** mode |
| Delete the area you just filled | `Delete` or `Backspace` |
| Deselect | `Esc` |
| Add 10 rows or columns | `Shift` + click a **+** button |
| Zoom | Scroll, or use **−** and **+** |
| Move around | `Space` + drag, or middle-click and drag |
| See the whole grid | **Fit** |

## Choosing rings

Aspect ratio is the inner diameter divided by the wire thickness. The app works it out for you:

| Aspect ratio | Result |
|---|---|
| Under 2.9 | Too tight to weave |
| 2.9 to 3.3 | Works, but stiff |
| 3.3 to 4.5 | Good |
| 4.5 to 6 | Works, but loose |
| Over 6 | Too loose to hold the pattern |

## How accurate are the sizes?

They're estimates. The app calculates how far the rings tilt and overlap when the piece is spread open sideways, but the numbers haven't been checked against real chainmail. Make a small test piece before buying rings for a big project.

If you measure a test piece, you can adjust `RULER_CORRECTION` in `src/rings.js` to match it.

## Code

Built with React and Vite. The rings are drawn on an HTML canvas.

| File | What it does |
|---|---|
| `src/App.jsx` | Main screen, tools, zoom and rulers |
| `src/weave.js` | Ring layout and drawing |
| `src/chrome.js` | Chrome look of the rings |
| `src/rings.js` | Ring colors, wire gauges, aspect ratio and tilt |
| `src/AdvancedMenu.jsx` | Ring settings |
| `src/Popup.jsx` | Popup messages |
