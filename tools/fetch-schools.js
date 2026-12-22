// Takes a snapshot of the My Safe Spaces schools directory for schools.html and
// school.html.
//
//   node tools/fetch-schools.js .
//
// The pages cannot call the API from the browser: the My Safe Spaces backend
// only answers browsers on mysafespaces.org (its CORS allow list), so this site
// reads a copy made here instead, the same way the My Safe Spaces site bakes its
// own directory at build time (scripts/prebuild-schools.mjs in
// mysafespaces-website). Run it again and commit data/schools/ to refresh.
//
// Both endpoints are public reads with no key:
//   GET {API}/directory   every school in the catalog, as a bare listing
//   GET {API}             the fuller profile of the schools flagged public
//
// Writes:
//   data/schools/index.json      { taken, count, rows }, one row per school:
//                                [id, name, place, status, country, board]
//                                status: 'c' SWISS Certified, 'a' SWISS Affiliated,
//                                '' listed for information
//   data/schools/d/NN.json       the details of each school, keyed by id, in 64
//                                files picked by shardOf(id) (school.html uses
//                                the same function), so a page loads one small file
//
// Only the fields named here are kept, as on the My Safe Spaces site. If a
// fetch fails or comes back empty, the files already here are left alone.

const fs = require('fs');
const path = require('path');

const OUT = path.resolve(process.argv[2] || '.');
const API = (process.env.SCHOOLS_API_URL ||
  'https://v9sw38dh6a.execute-api.ap-south-1.amazonaws.com/production/public/schools').replace(/\/+$/, '');
const SHARDS = 64;

function shardOf(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return String((h >>> 0) % SHARDS).padStart(2, '0');
}

const text = (v) => (typeof v === 'string' && /[\p{L}\p{N}]/u.test(v) ? v.trim() : null);
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,119}$/;
const STATUSES = ['certified', 'affiliated'];
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;
function web(v) {
  const s = text(v);
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null;
  } catch (e) { return null; }
}
const swissPage = (v) => { const u = web(v); return u && /^https:\/\/swiss\.mysafespaces\.org\//.test(u) ? u : null; };

// Place names, tidied the way the My Safe Spaces directory tidies them
// (src/lib/schoolsDirectory.js there).
const STATE_NAMES = { tamilnadu: 'Tamil Nadu', chattisgarh: 'Chhattisgarh' };
const NOT_A_STATE = new Set(['overseas', 'foreign schools']);
function tidy(s) {
  const out = { ...s, area: text(s.area), city: text(s.city), state: text(s.state), country: text(s.country) };
  const raw = String(out.state || '').toLowerCase();
  if (NOT_A_STATE.has(raw)) {
    if (NOT_A_STATE.has(String(out.area || '').toLowerCase())) out.area = null;
    out.state = null;
    if (out.country === 'IN') out.country = null;
  } else if (STATE_NAMES[raw]) out.state = STATE_NAMES[raw];
  return out;
}
const same = (a, b) => String(a || '').toLowerCase().replace(/[^a-z0-9]/g, '') === String(b || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function placeOf(s) {
  const parts = [];
  for (const part of [s.area, s.city, s.state]) {
    if (!part) continue;
    const last = parts[parts.length - 1];
    if (last && (same(last, part) || last.toLowerCase().includes(part.toLowerCase()))) continue;
    parts.push(part);
  }
  return parts.join(', ');
}

const COUNTRY_NAMES = { IN: 'India', AE: 'United Arab Emirates', QA: 'Qatar', BH: 'Bahrain', OM: 'Oman', SA: 'Saudi Arabia', KW: 'Kuwait', SG: 'Singapore', HK: 'Hong Kong', NP: 'Nepal' };
const regions = new Intl.DisplayNames(['en'], { type: 'region' });
const countryName = (c) => { if (!c) return ''; if (COUNTRY_NAMES[c]) return COUNTRY_NAMES[c]; try { return regions.of(c) || c; } catch (e) { return c; } };

const num = (v) => (Number.isFinite(v) && v > 0 ? v.toLocaleString('en-IN') : null);
const STUDENT_BODY = { 'co-ed': 'Co-ed', boys: 'Boys', girls: 'Girls' };
const BOARDING = { day: 'Day', boarding: 'Boarding', day_boarding: 'Day and boarding' };
const CURRENCY = { IN: '₹', AE: 'AED', QA: 'QAR', BH: 'BHD', OM: 'OMR', SA: 'SAR', KW: 'KWD', SG: 'S$', HK: 'HK$', NP: 'NPR' };

// The details school.html shows: what a parent would look up, each as the
// portal holds it.
function detail(s, full) {
  const r = s.records && typeof s.records === 'object' ? s.records : {};
  const p = (full && full.profile) || {};
  const list = (v) => (Array.isArray(v) ? v.map(text).filter(Boolean) : []);
  const boards = list(p.curriculum).length ? list(p.curriculum) : (text(s.board) ? s.board.split(',').map((b) => b.trim()).filter(Boolean) : []);
  const fmin = num(p.fee_min), fmax = num(p.fee_max);
  const cur = CURRENCY[s.country] || '';
  const fees = fmin && fmax && p.fee_max > p.fee_min ? `${cur} ${fmin} to ${fmax}`.trim() : (fmin || fmax) ? `${cur} ${fmin || fmax}`.trim() : null;
  const founded = Number.isFinite(p.year_founded) ? p.year_founded : Number.isFinite(r.founded) ? r.founded : null;
  const network = s.network && text(s.network.name) ? s.network : null;
  const isCbse = /cbse/i.test(s.board || '');
  const facts = [
    ['Founded', founded && founded >= 1700 && founded <= new Date().getUTCFullYear() ? String(founded) : null],
    [boards.length > 1 ? 'Curricula' : 'Curriculum', boards.join(', ')],
    ['Classes', text(p.grades_offered)],
    ['Level', text(r.level)],
    ['Students', num(p.student_strength)],
    ['Teachers', num(p.teacher_count)],
    ['Counsellors', num(p.counsellor_count)],
    ['Special educators', num(p.special_educator_count)],
    ['School type', [STUDENT_BODY[p.student_body || r.student_body], BOARDING[p.boarding || r.boarding]].filter(Boolean).join(', ')],
    ['Language of instruction', list(p.languages).join(', ')],
    ['Annual fees', fees],
    [isCbse ? 'CBSE affiliation no.' : 'Affiliation no.', text(p.affiliation_number) || text(r.affiliation_id)],
    [network && network.group ? 'Listed under' : 'School network', network ? text(network.name) : null],
    ['Trust or society', text(r.trust) || text(r.society)],
  ].filter(([, v]) => v);

  // The head of school: the name the school gave, or the one in public records.
  const people = (Array.isArray(r.people) ? r.people : []).map((x) => ({ name: text(x && x.name), role: text(x && x.role) }))
    .filter((x) => x.name && !/[@/]/.test(x.name));
  const recordHead = people.find((x) => x.role === 'Principal');
  const head = text(p.principal_name) || (recordHead ? recordHead.name : null);

  const street = text(p.address) || (!s.area && text(r.address)) || null;
  const pin = text(p.pin_code) || text(r.pin);
  const has = (line, part) => !!line && !!part && line.toLowerCase().includes(part.toLowerCase());
  const area = s.area && !has(street, s.area) ? s.area : null;
  const told = (part) => has(street, part) || has(area, part);
  const address = [street, area, [told(s.city) ? null : s.city, has(street, pin) ? null : pin].filter(Boolean).join(' '),
    [told(s.state) ? null : s.state, countryName(s.country)].filter(Boolean).join(', ')].filter(Boolean);

  const swiss = full && full.swiss && STATUSES.includes(full.swiss.status) ? full.swiss : null;
  const out = { n: s.name, p: placeOf(s), c: s.country || '', st: s._status, f: facts, a: address };
  if (head) out.h = head;
  if (web(s.website)) out.w = web(s.website);
  if (text(p.contact_phone)) out.ph = text(p.contact_phone);
  if (text(p.admissions_email) && EMAIL_RE.test(p.admissions_email.trim())) out.em = p.admissions_email.trim().toLowerCase();
  if (swiss && s._status === 'c') {
    const cert = [text(swiss.certificate_number) && `Certificate ${text(swiss.certificate_number)}`, text(swiss.year) && `Academic year ${text(swiss.year)}`].filter(Boolean).join(', ');
    if (cert) out.cert = cert;
  }
  if (swiss && swissPage(swiss.public_page)) out.sp = swissPage(swiss.public_page);
  return out;
}

async function get(url, ms) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  const body = await res.json();
  const list = (body && body.schools) || (body && body.data && body.data.schools);
  if (!Array.isArray(list)) throw new Error('no schools array in ' + url);
  return list;
}

(async () => {
  let directory, profiles;
  try {
    directory = await get(`${API}/directory`, 60000);
    profiles = await get(API, 30000);
  } catch (err) {
    console.error('fetch-schools: ' + err.message + '; data/schools left as it was');
    process.exit(1);
  }
  const full = new Map(profiles.filter((s) => s && s.school_id).map((s) => [s.school_id, s]));
  const seen = new Set();
  const schools = directory.map((s) => {
    const id = text(s && s.school_id);
    const name = text(s && s.name);
    if (!id || !SAFE_ID.test(id) || !name || seen.has(id)) return null;
    seen.add(id);
    const t = tidy({ ...s, school_id: id, name });
    // The status the directory reports: SWISS Certified, SWISS Affiliated, or
    // listed for information (not assessed by My Safe Spaces).
    t._status = s.swiss === 'certified' ? 'c' : s.swiss === 'affiliated' ? 'a' : '';
    return t;
  }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  if (!schools.length) {
    console.error('fetch-schools: the directory came back empty; data/schools left as it was');
    process.exit(1);
  }

  const dir = path.join(OUT, 'data', 'schools');
  const rows = schools.map((s) => [s.school_id, s.name, placeOf(s), s._status, s.country || '', text(s.board) || '']);
  const shards = {};
  for (const s of schools) (shards[shardOf(s.school_id)] = shards[shardOf(s.school_id)] || {})[s.school_id] = detail(s, full.get(s.school_id));
  const swiss = schools.filter((s) => s._status).length;

  // When the directory has not changed, the files are left as they are, date
  // included: the date the pages show is the day the snapshot last changed.
  const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } };
  const old = read('index.json');
  const oldShards = old ? fs.readdirSync(path.join(dir, 'd')).filter((f) => /^\d\d\.json$/.test(f)) : [];
  const unchanged = old && JSON.stringify(old.rows) === JSON.stringify(rows) &&
    oldShards.length === Object.keys(shards).length &&
    Object.entries(shards).every(([k, v]) => { const o = read('d/' + k + '.json'); return o && JSON.stringify(o.schools) === JSON.stringify(v); });
  if (unchanged) {
    console.log(`fetch-schools: ${rows.length} schools (${swiss} SWISS), unchanged since ${old.taken}`);
    return;
  }

  fs.rmSync(path.join(dir, 'd'), { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'd'), { recursive: true });
  const taken = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ taken, count: rows.length, rows }));
  for (const [k, v] of Object.entries(shards)) fs.writeFileSync(path.join(dir, 'd', k + '.json'), JSON.stringify({ taken, schools: v }));
  console.log(`fetch-schools: ${rows.length} schools (${swiss} SWISS), snapshot of ${taken}`);
})();
