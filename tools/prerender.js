const { chromium } = require('playwright'); const fs=require('fs');
const R=require('path').resolve(process.argv[2]||'.')+'/'; // site folder, served at localhost:8765
const ONLY=process.argv.slice(3); // optional: prerender only these pages, e.g. schools.html
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport:{width:390,height:844}, timezoneId:'UTC'});
  for (const f of fs.readdirSync(R).filter(f=>/^[a-z]+\.html$/.test(f) && f!=='parents-for-safe-schools.html' && (!ONLY.length || ONLY.includes(f)))) {
    const pg = await ctx.newPage(); await pg.goto('http://localhost:8765/'+f);
    await pg.waitForTimeout(200);
    const inner = await pg.evaluate(()=>{
      document.querySelectorAll('#app select').forEach(s=>[...s.options].forEach(o=>{ if(o.selected) o.setAttribute('selected',''); else o.removeAttribute('selected'); }));
      return document.getElementById('app').innerHTML;
    });
    let s = fs.readFileSync(R+f,'utf8');
    s = s.replace(/<div id="app" data-prerendered>[\s\S]*?<\/div>\n<template id="dc-tpl">/, ()=> '<div id="app" data-prerendered>'+inner+'</div>\n<template id="dc-tpl">');
    fs.writeFileSync(R+f, s); console.log(f, inner.length); await pg.close();
  }
  await b.close();
})();
