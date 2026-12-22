// Site changes made after the design canvas, applied to every page:
// - no Donate page: its Menu and footer links are removed
// - the footer and the About page say who runs the site, with links to
//   My Safe Spaces (mysafespaces.org) and SWISS (swisscertification.in)
// Safe to run again. Edits both the template and the prerendered copy.
//
//   node tools/site-edits.js .
//
// Run it after tools/build-from-canvas.js and before tools/prerender.js.
const fs = require('fs');
const path = require('path');
const R = path.resolve(process.argv[2] || '.');

const MSS = 'https://mysafespaces.org';
const SWISS = 'https://swisscertification.in';
const link = (href, text) => `<a href="${href}" style="color: #FFFFFF">${text}</a>`;
const runBy = `<span>Run by ${link(MSS, 'My Safe Spaces')} and ${link(SWISS, 'SWISS')}</span>`;
const aboutRunBy = `<a href="${MSS}">My Safe Spaces</a> and <a href="${SWISS}">SWISS</a>`;

for (const f of fs.readdirSync(R).filter((f) => /^[a-z]+\.html$/.test(f))) {
  if (f === 'parents-for-safe-schools.html') continue;
  const file = path.join(R, f);
  const before = fs.readFileSync(file, 'utf8');
  if (!before.includes('id="dc-tpl"')) continue;
  let s = before
    .replace(/<a href="donate\.html"[^>]*>Donate<\/a>/g, '')
    .replace(/<span>Run by \[LEGAL ENTITY\]<\/span>/g, runBy);
  if (f === 'about.html') s = s.replace(/\[LEGAL ENTITY\], \[CITY\]/g, aboutRunBy);
  if (s !== before) { fs.writeFileSync(file, s); console.log('edited', f); }
}
