// Converts the Design canvas artboards (.dc.html) into the site's static pages.
const fs = require('fs');
const path = require('path');
const SRC = process.argv[2];
const OUT = process.argv[3];
const PAGES = ['Main', 'Topics', 'Check', 'Guides', 'Join', 'Help', 'Bullying', 'Abuse', 'Campus', 'Online', 'Events', 'Stories', 'Letter', 'Donate', 'About'];
const fileOf = (n) => (n === 'Main' ? 'index.html' : n.toLowerCase() + '.html');
const assets = fs.readdirSync(path.join(OUT, 'assets'));
const blob = (id) => {
  const f = assets.find((a) => a.startsWith(id + '.'));
  if (!f) throw new Error('missing asset ' + id);
  return 'assets/' + f;
};
const DESC = 'Parents for Safe Schools helps parents learn what to ask, find other parents, and ask their school together.';

for (const name of PAGES) {
  let s = fs.readFileSync(path.join(SRC, name + '.dc.html'), 'utf8');
  s = s.replace(/([A-Za-z]+)\.dc\.html/g, (_, n) => fileOf(n));
  s = s.replace(/\/_blob\/([a-f0-9]+)/g, (_, id) => blob(id));
  const title = /<title>([\s\S]*?)<\/title>/.exec(s)[1];
  const helmet = /<helmet>([\s\S]*?)<\/helmet>/.exec(s)[1].trim();
  let body = /<x-dc>([\s\S]*?)<\/x-dc>/.exec(s)[1].replace(/<helmet>[\s\S]*?<\/helmet>/, '').trim();
  body = body
    .replace(/<sc-if\b/g, '<template data-if').replace(/<\/sc-if>/g, '</template>')
    .replace(/<sc-for\b/g, '<template data-for').replace(/<\/sc-for>/g, '</template>')
    .replace(/\s+hint-[a-z-]+="[^"]*"/g, '');
  if (/<sc-|<dc-import/.test(body)) throw new Error(name + ': unsupported tag');
  const logic = /<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/.exec(s)[1].trim();
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${DESC}">
<meta name="theme-color" content="#1A2A4F">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${helmet}
</head>
<body>
<div id="app" data-prerendered></div>
<template id="dc-tpl">
${body}
</template>
<script type="text/x-dc" id="dc-logic">
${logic}
</script>
<script src="js/dc.js"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT, fileOf(name)), html);
  console.log('wrote', fileOf(name));
}
