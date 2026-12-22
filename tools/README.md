# Rebuilding the site from the design canvas

The pages are generated from the "Parents for Safe Schools website" Design canvas
(its `project/*.dc.html` artboards, Site page).

1. Download the artboards into a folder, and the images and videos into `assets/`
   (each named by its canvas asset id).
2. `node tools/build-from-canvas.js <artboards-folder> .` writes the pages (the canvas's Donate page is left out).
3. `node tools/add-directory-links.js .` adds the links to the school directory
   that the canvas does not have yet ("School directory" in every Menu, "I want
   to find a school" on the home page). Running it twice changes nothing.
   Then `node tools/site-edits.js .` removes the Donate links and puts "Run by
   My Safe Spaces and SWISS" (linked to mysafespaces.org and
   swisscertification.in) in the footer and on the About page.
4. Serve the folder (`python3 -m http.server 8765`) and run
   `node tools/prerender.js .` (needs Playwright) so each page ships with its
   first view already in the HTML.

`js/dc.js` is the small runtime that renders the templates and runs each page's
`Component` class in the browser.

## The school directory (schools.html, school.html)

These two pages are not on the canvas; they are kept here as HTML, in the same
template-and-logic pattern as the others. They read a snapshot of the My Safe
Spaces schools directory in `data/schools/`, not the API itself: the My Safe
Spaces backend answers browsers only on mysafespaces.org (its CORS allow list),
so a call from this site's pages would be refused.

To refresh the snapshot (no key needed; the API is a public read):

    node tools/fetch-schools.js .
    python3 -m http.server 8765 &   # then
    node tools/prerender.js .

and commit `data/schools/` with the two pages. If the API cannot be read, the
script stops and leaves the old snapshot in place. If the directory has not
changed, it leaves the files alone too, so the date the pages show is the day
the snapshot last changed.

`.github/workflows/refresh-schools.yml` does this every Monday at 03:17 UTC
and commits to `main` when the directory changed (`data/schools/` and the
prerendered `schools.html`, via `node tools/prerender.js . schools.html`). It
can also be run by hand from the Actions tab. A failed run means the API could
not be read; the site keeps the last snapshot.

A school's SWISS status is shown exactly as the directory reports it: SWISS
Certified, SWISS Affiliated, or Listed for information (not assessed by My Safe
Spaces), with the same wording as the My Safe Spaces site.
