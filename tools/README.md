# Rebuilding the site from the design canvas

The pages are generated from the "Parents for Safe Schools website" Design canvas
(its `project/*.dc.html` artboards, Site page).

1. Download the artboards into a folder, and the images and videos into `assets/`
   (each named by its canvas asset id).
2. `node tools/build-from-canvas.js <artboards-folder> .` writes the 15 pages.
3. Serve the folder (`python3 -m http.server 8765`) and run
   `node tools/prerender.js .` (needs Playwright) so each page ships with its
   first view already in the HTML.

`js/dc.js` is the small runtime that renders the templates and runs each page's
`Component` class in the browser.
