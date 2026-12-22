// Adds the links to the school directory (schools.html) that the design canvas
// does not have yet: "School directory" in the Menu of every page, after
// "School check", and "I want to find a school" in the home page's
// "What do you need today?" list. Safe to run again: a page that already has a
// link is left alone.
//
//   node tools/add-directory-links.js .
//
// Run it after tools/build-from-canvas.js and before tools/prerender.js.
const fs = require('fs');
const path = require('path');
const R = path.resolve(process.argv[2] || '.');

const MENU_LINK = /(<a href="check\.html" style="(color: #FFFFFF; text-decoration: none; font-size: 20px;[^"]*)">School check<\/a>)/;
const HOME_ROW = /(<a href="check\.html" style="([^"]*)"><span style="([^"]*)"><strong style="([^"]*)">I want to check my school<\/strong><\/span>(<svg[\s\S]*?<\/svg>)<\/a>)/;

for (const f of fs.readdirSync(R).filter((f) => /^[a-z]+\.html$/.test(f))) {
  const file = path.join(R, f);
  let s = fs.readFileSync(file, 'utf8');
  const before = s;
  const tpl = s.indexOf('<template id="dc-tpl">');
  if (tpl < 0) continue;
  let head = s.slice(0, tpl);
  let body = s.slice(tpl);
  const nav = (body.match(/<nav aria-label="All pages"[\s\S]*?<\/nav>/) || [])[0];
  if (nav && !nav.includes('href="schools.html"') && MENU_LINK.test(nav)) {
    body = body.replace(nav, () => nav.replace(MENU_LINK, (m, a, style) => `${a}<a href="schools.html" style="${style}">School directory</a>`));
  }
  if (f === 'index.html' && !body.includes('I want to find a school')) {
    body = body.replace(HOME_ROW, (m, a, st, sp, strong, svg) =>
      `${a}<a href="schools.html" style="${st}"><span style="${sp}"><strong style="${strong}">I want to find a school</strong></span>${svg}</a>`);
    // The prerendered copy too, so the link is there before JavaScript runs.
    head = head.replace(HOME_ROW, (m, a, st, sp, strong, svg) =>
      `${a}<a href="schools.html" style="${st}"><span style="${sp}"><strong style="${strong}">I want to find a school</strong></span>${svg}</a>`);
  }
  s = head + body;
  if (s !== before) { fs.writeFileSync(file, s); console.log('linked', f); }
}
