#!/usr/bin/env node
/*
  Course list updater for the Government PhD Course Planner
  ---------------------------------------------------------
  GitHub runs this once a day. Most days it does nothing. It only contacts
  Cornell when one of these is true:
    - someone ran the workflow by hand with "Download now" checked (FORCE=true)
    - it has been `update.everyDays` days since the last download
    - a graduate registration date is `update.beforeRegistrationDays` days away
  Settings live in data/program.js under `update`.

  What it downloads (settings in data/program.js → update):
    - the newest fall and spring rosters for the main subject (GOVT), numbers minNumber–maxNumber
    - any extra subjects or specific outside courses listed there
    - once a semester, the past `historyYears` years of rosters, so courses that
      rotate (e.g. every other year) still show up with the season they usually run
  Each course keeps its catalog description, prerequisites and "when offered" note.

  What it changes:
    data/courses.js         the course list the site shows (only after a successful download)
    data/update-state.json  when it last downloaded, and the registration dates it found

  If Cornell's site can't be reached or returns nothing usable, it leaves
  the current course list alone and exits with an error, so GitHub emails
  the repository's owners and tries again the next day.

  Try it locally (needs Node 20 or newer):
    node scripts/update-courses.mjs --dry-run              decide and download, but write nothing
    node scripts/update-courses.mjs --dry-run --force      download even if not due
    node scripts/update-courses.mjs --now=2027-01-12       pretend today is another date
    node scripts/update-courses.mjs --fixtures=scripts/test/fixtures   use saved responses, no internet
*/
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://classes.cornell.edu/api/2.0";
const CALENDAR = "https://registrar.cornell.edu/calendars-exams/academic-calendar";
const USER_AGENT = "govt-phd-planner course updater (GitHub Actions; about one request per roster every two weeks)";
const DAY = 86400000;

/* ---------- Options ---------- */
const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v === undefined ? true : v];
}));
const DRY = !!args["dry-run"];
const FORCE = !!args.force || /^(1|true|yes)$/i.test(process.env.FORCE || "");
const NOW = args.now ? new Date(args.now + (String(args.now).length === 10 ? "T12:00:00Z" : "")) : new Date();
const FIXTURES = args.fixtures ? path.resolve(args.fixtures) : null;
const DATA_DIR = args.data ? path.resolve(args.data) : path.join(ROOT, "data");

/* ---------- Small helpers ---------- */
const log = (...a) => console.log(...a);
const summary = [];
const note = line => { summary.push(line); log(line); };
const iso = d => d.toISOString().slice(0, 10);
const atNoon = s => new Date(s + "T12:00:00Z");
const sleep = ms => (FIXTURES ? Promise.resolve() : new Promise(r => setTimeout(r, ms)));

function loadWindowFile(file, key) {
  const code = fs.readFileSync(file, "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox, { filename: file });
  if (!sandbox.window[key]) throw new Error(`${path.basename(file)} didn't set window.${key}`);
  return sandbox.window[key];
}
function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}

function fixtureName(url) {
  if (url.includes("/config/rosters.json")) return "rosters.json";
  const m = url.match(/roster=([A-Z]{2}\d{2}).*subject=([A-Z]+)/);
  if (m) return `classes-${m[1]}-${m[2]}.json`;
  if (url.startsWith(CALENDAR)) return "calendar" + (url.slice(CALENDAR.length).replace(/\//g, "-") || "") + ".html";
  return encodeURIComponent(url);
}
async function get(url, type = "json") {
  if (FIXTURES) {
    const f = path.join(FIXTURES, fixtureName(url));
    if (!fs.existsSync(f)) throw new Error(`HTTP 404 (no fixture ${path.basename(f)})`);
    const body = fs.readFileSync(f, "utf8");
    return type === "json" ? JSON.parse(body) : body;
  }
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: type === "json" ? "application/json" : "text/html" }, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return type === "json" ? res.json() : res.text();
}

/* ---------- Registration dates from the Registrar's academic calendar ---------- */
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const REG_EVENT = /\b(Enrollment|Pre-?enrollment|Add\/Drop|Registration)\b.*\bbegins?\b.*\bGraduate/i;

export function htmlToLines(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(br|\/?(p|div|li|ul|ol|h[1-6]|tr|td|th|section|article|header|dt|dd))\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&ndash;|&#8211;/g, "–")
    .replace(/&rsquo;|&#8217;|&#0?39;/g, "'").replace(/&[a-z]+;|&#\d+;/g, " ")
    .split("\n").map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}
function yearFromLabel(label, month) {
  const m = label.match(/\b(Fall|Spring|Summer|Winter)\s+(\d{4})\b/i);
  if (!m) return null;
  const y = +m[2], term = m[1].toLowerCase();
  if (term === "spring" || term === "winter") return month >= 8 ? y - 1 : y; // Spring enrollment opens the previous November
  return y;
}
export function parseCalendar(html) {
  const out = [];
  let year = null, date = null;
  for (const line of htmlToLines(html)) {
    const heading = line.match(/^(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})$/i);
    if (heading) { year = +heading[2]; date = null; continue; }
    const d = line.match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})\b/i);
    if (d) date = { month: MONTHS.findIndex(m => m.startsWith(d[1].toLowerCase().slice(0, 3))) + 1, day: +d[2] };
    if (date && REG_EVENT.test(line)) {
      let label = line.replace(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(\s*[–-]\s*(\w+\.?\s+)?\d{1,2})?\s*/i, "").trim();
      const named = label.match(/\b(Fall|Spring|Summer|Winter)\s+\d{4}:.*$/i);
      if (named) label = named[0];
      const y = yearFromLabel(label, date.month) || year;
      if (y) out.push({ date: `${y}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`, label });
    }
  }
  return out;
}
async function readCalendar() {
  const y = NOW.getUTCMonth() + 1 >= 8 ? NOW.getUTCFullYear() : NOW.getUTCFullYear() - 1;
  const urls = [CALENDAR, `${CALENDAR}/${y}-${y + 1}`, `${CALENDAR}/${y + 1}-${y + 2}`];
  const found = []; let pagesRead = 0;
  for (const url of urls) {
    try { const html = await get(url, "text"); pagesRead++; found.push(...parseCalendar(html)); }
    catch (e) { log(`  calendar page not read (${url}): ${e.message}`); }
    await sleep(1000);
  }
  return { found, pagesRead };
}
function mergeDates(...lists) {
  const seen = new Map();
  for (const list of lists) for (const d of list || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) continue;
    const key = d.date + "|" + (d.label || "").toLowerCase().replace(/\s+/g, " ");
    if (!seen.has(key)) seen.set(key, { date: d.date, label: d.label || "Registration", source: d.source || "calendar" });
  }
  return [...seen.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/* ---------- Deciding whether to download ---------- */
export function whyDownload({ now, lastPull, everyDays, offsets, dates, force }) {
  if (force) return "requested by hand";
  if (!lastPull) return "first download";
  const last = new Date(lastPull);
  const since = (now - last) / DAY;
  if (since >= everyDays) return `${Math.floor(since)} days since the last download`;
  for (const d of dates) {
    const when = atNoon(d.date), until = (when - now) / DAY;
    if (until < -0.5) continue;
    for (const o of [...offsets].sort((a, b) => b - a)) {
      if (until <= o && last < new Date(when - o * DAY)) return `${o} day${o === 1 ? "" : "s"} before "${d.label}" (${d.date})`;
    }
  }
  return null;
}

/* ---------- Choosing rosters ---------- */
const termOrder = slug => 2000 * 3 + (+slug.slice(2)) * 3 + (slug.startsWith("FA") ? 2 : 0);
function rosterLabel(slug) { return `${slug.startsWith("FA") ? "Fall" : "Spring"} 20${slug.slice(2)}`; }
function pastSlugs(newestOrder, years) {
  const out = [];
  const lastYY = Math.floor((newestOrder - 6000) / 3) + 1;
  for (let yy = lastYY; yy >= lastYY - years - 1; yy--) for (const p of ["FA", "SP"]) {
    const s = p + String(yy).padStart(2, "0");
    if (termOrder(s) < newestOrder && termOrder(s) >= newestOrder - years * 3) out.push(s);
  }
  return out;
}
function guessRosters() {
  const y = NOW.getUTCFullYear() % 100, m = NOW.getUTCMonth() + 1;
  // Newest first: next year's fall/spring may already be published
  const c = m >= 8 ? [`SP${y + 1}`, `FA${y}`, `SP${y}`] : [`FA${y}`, `SP${y}`, `FA${y - 1}`];
  return c;
}
async function chooseRosters() {
  let slugs = null;
  try {
    const r = await get(`${API}/config/rosters.json`);
    slugs = (r?.data?.rosters || []).map(x => x.slug).filter(s => /^(FA|SP)\d{2}$/.test(s));
    if (!slugs.length) slugs = null;
  } catch (e) { log(`  roster list not available (${e.message}); guessing from today's date`); }
  let guessed = false;
  if (!slugs) { slugs = guessRosters(); guessed = true; }
  const newest = season => slugs.filter(s => s.startsWith(season)).sort((a, b) => termOrder(b) - termOrder(a));
  return { FA: newest("FA"), SP: newest("SP"), all: slugs, guessed };
}

/* ---------- Turning Cornell's class records into planner courses ---------- */
function fmtTime(t) {
  const m = String(t || "").match(/^0?(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  return m ? { t: `${m[1]}:${m[2]}`, ap: m[3].toUpperCase() } : null;
}
function meetingText(mt) {
  if (!mt) return "";
  const a = fmtTime(mt.timeStart), b = fmtTime(mt.timeEnd);
  const days = mt.pattern && mt.pattern !== "TBA" ? mt.pattern : "";
  if (!a || !b) return days;
  return `${days} ${a.t}${a.ap !== b.ap ? " " + a.ap : ""}–${b.t} ${b.ap}`.trim();
}
const GRADING = { GRD: "L", OPT: "SU", OPI: "SU", SUS: "SUO", SUN: "SUO" };
const EXTRA_PART = { DIS: "discussion section", LAB: "lab" };

const clean = s => String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
export function toCourse(cl, cfg, only) {
  const code = `${cl.subject} ${cl.catalogNbr}`;
  const nbr = parseInt(cl.catalogNbr, 10);
  if (only) { if (!only.has(code)) return null; }
  else if (!(nbr >= (cfg.minNumber || 6000) && nbr <= (cfg.maxNumber || 7999))) return null;
  const title = (cl.titleLong || cl.titleShort || "").trim();
  if ((cfg.skipTitles || []).some(s => title.toLowerCase().includes(s.toLowerCase()))) return null;
  const eg = (cl.enrollGroups || [])[0] || {};
  const sections = eg.classSections || [];
  if (sections.length && sections.every(s => ["IND", "RSC"].includes(s.ssrComponent))) return null;
  const main = sections.find(s => ["SEM", "LEC"].includes(s.ssrComponent)) || sections[0] || {};
  const meetings = main.meetings || [];
  const people = [];
  for (const mt of meetings) for (const p of mt.instructors || []) {
    const name = `${(p.firstName || "").trim().charAt(0)}${p.firstName ? ". " : ""}${(p.lastName || "").trim()}`.trim();
    if (name && !people.includes(name)) people.push(name);
  }
  const extras = [...new Set(sections.map(s => EXTRA_PART[s.ssrComponent]).filter(Boolean))];
  let when = meetingText(meetings[0]);
  if (when && extras.length) when += `, plus ${extras.join(" and ")}`;
  const cr = eg.unitsMaximum ?? eg.unitsMinimum;
  const combos = cl.simpleCombinations || eg.simpleCombinations || [];
  const c = { c: `${cl.subject} ${cl.catalogNbr}`, t: title };
  if (cr != null && cr !== "") c.cr = +cr;
  if (GRADING[eg.gradingBasis]) c.g = GRADING[eg.gradingBasis];
  if (people.length) c.who = people.slice(0, 3).join(", ") + (people.length > 3 ? " and others" : "");
  if (when) c.when = when;
  const x = combos.map(k => `${k.subject} ${k.catalogNbr}`).filter(k => k !== c.c);
  if (x.length) c.x = [...new Set(x)];
  const desc = clean(cl.description);
  if (desc) c.desc = desc.length > 1500 ? desc.slice(0, 1497).trimEnd() + "…" : desc;
  const pre = clean(cl.catalogPrereqCoreq);
  if (pre) c.pre = pre;
  const wo = clean(cl.catalogWhenOffered);
  if (wo) c.wo = wo;
  return c;
}
async function downloadRoster(slug, cfg, subject = cfg.subject || "GOVT", only = null) {
  const r = await get(`${API}/search/classes.json?roster=${slug}&subject=${subject}`);
  if (r?.status !== "success") {
    const msg = JSON.stringify(r?.message || r?.status || "");
    if (/no classes/i.test(msg)) return [];
    throw new Error(`Cornell's API said: ${msg}`);
  }
  const seen = new Map();
  for (const cl of r.data?.classes || []) {
    const c = toCourse(cl, cfg, only);
    if (c && !seen.has(c.c)) seen.set(c.c, c);
  }
  return [...seen.values()].sort((a, b) => a.c.localeCompare(b.c));
}

/* ---------- Main ---------- */
async function main() {
  const program = loadWindowFile(path.join(DATA_DIR, "program.js"), "PLANNER_PROGRAM");
  const cfg = { subject: "GOVT", everyDays: 14, beforeRegistrationDays: [7, 1], registrationDates: [], skipTitles: [], ...(program.update || {}) };
  const coursesFile = path.join(DATA_DIR, "courses.js");
  const stateFile = path.join(DATA_DIR, "update-state.json");
  const current = fs.existsSync(coursesFile) ? loadWindowFile(coursesFile, "PLANNER_COURSES") : { rosters: [] };
  const state = readJSON(stateFile, {});
  state.log = state.log || [];
  let stateChanged = false;

  note(`Course list check, ${iso(NOW)}`);

  // 1. Refresh registration dates from the Registrar (about every two weeks)
  const calAge = state.lastCalendarCheck ? (NOW - new Date(state.lastCalendarCheck)) / DAY : Infinity;
  if (FORCE || calAge >= cfg.everyDays) {
    const { found, pagesRead } = await readCalendar();
    if (pagesRead && found.length) {
      const keep = (state.registrationDates || []).filter(d => d.source === "calendar" && !found.some(f => f.date === d.date));
      state.registrationDates = mergeDates(found.map(f => ({ ...f, source: "calendar" })), keep)
        .filter(d => (atNoon(d.date) - NOW) / DAY > -60);
      note(`- Read ${found.length} graduate registration date${found.length === 1 ? "" : "s"} from the academic calendar.`);
    } else {
      note(`- Couldn't read registration dates from the academic calendar; using the saved and backup dates in program.js.`);
    }
    state.lastCalendarCheck = NOW.toISOString(); stateChanged = true;
  }
  const dates = mergeDates(state.registrationDates, (cfg.registrationDates || []).map(d => ({ ...d, source: "program.js" })));
  const upcoming = dates.filter(d => atNoon(d.date) >= new Date(NOW - DAY / 2));
  if (upcoming[0]) note(`- Next graduate registration date: ${upcoming[0].date}, ${upcoming[0].label}.`);

  // 2. Decide whether to download
  const reason = whyDownload({ now: NOW, lastPull: state.lastPull, everyDays: cfg.everyDays, offsets: cfg.beforeRegistrationDays, dates, force: FORCE });
  if (!reason) {
    const next = new Date(new Date(state.lastPull).getTime() + cfg.everyDays * DAY);
    note(`- No download needed today. Next regular download: ${iso(next)}.`);
    finish(stateChanged ? state : null, null, stateFile, coursesFile);
    return;
  }
  note(`- Downloading the course list: ${reason}.`);

  // 3. Download the newest fall and spring rosters (main subject, then extra subjects and outside courses)
  const choices = await chooseRosters();
  const main = cfg.subject || "GOVT";
  const extraSubjects = (cfg.extraSubjects || []).map(s => String(s).trim().toUpperCase()).filter(s => s && s !== main);
  const byOutsideSubject = new Map();
  for (const code of cfg.extraCourses || []) {
    const m = String(code).trim().toUpperCase().match(/^([A-Z&]+)\s*(\d{4})$/);
    if (!m || m[1] === main || extraSubjects.includes(m[1])) continue;
    if (!byOutsideSubject.has(m[1])) byOutsideSubject.set(m[1], new Set());
    byOutsideSubject.get(m[1]).add(`${m[1]} ${m[2]}`);
  }
  const extraFetches = [...extraSubjects.map(s => ({ subject: s, only: null })), ...[...byOutsideSubject].map(([subject, only]) => ({ subject, only }))];
  const order = c => (c.c.startsWith(main + " ") ? "0" : "1") + c.c;
  const rosters = [];
  const errors = [];
  for (const season of ["FA", "SP"]) {
    const prev = (current.rosters || []).find(r => r.season === (season === "FA" ? "F" : "S"));
    let got = null;
    for (const slug of choices[season].slice(0, 2)) {
      try {
        const courses = await downloadRoster(slug, cfg);
        await sleep(1500);
        if (!courses.length) { log(`  ${slug}: no graduate courses listed yet`); continue; }
        let outside = 0;
        for (const f of extraFetches) {
          try {
            const more = await downloadRoster(slug, cfg, f.subject, f.only);
            for (const c of more) if (!courses.some(k => k.c === c.c)) { courses.push(c); outside++; }
          } catch (e) { log(`  ${slug} ${f.subject}: ${e.message}`); }
          await sleep(1500);
        }
        courses.sort((a, b) => order(a).localeCompare(order(b)));
        got = { code: slug, season: season === "FA" ? "F" : "S", label: rosterLabel(slug), partial: false, courses, outside };
        break;
      } catch (e) { errors.push(`${slug}: ${e.message}`); log(`  ${slug}: ${e.message}`); }
    }
    if (got) { rosters.push(got); note(`- ${got.label}: ${got.courses.length - got.outside} ${main} graduate courses${got.outside ? ` and ${got.outside} from other departments` : ""}.`); delete got.outside; }
    else if (prev) { rosters.push(prev); note(`- ${prev.label}: kept the previous list (nothing new could be downloaded).`); }
  }

  const downloadedAny = rosters.some(r => !(current.rosters || []).includes(r));
  if (!downloadedAny) {
    note(`- Nothing could be downloaded from Cornell. The current course list was left as it is.`);
    if (errors.length) note(`- Errors: ${errors.join("; ")}`);
    finish(stateChanged ? state : null, null, stateFile, coursesFile);
    process.exitCode = 1;
    return;
  }

  // 4. Once a semester: the past few years of rosters, for courses that rotate
  let history = current.history || [], historyUpdated = current.historyUpdated || null, historyRosters = current.historyRosters || [];
  const years = cfg.historyYears ?? 3;
  const newRosters = rosters.map(r => r.code).join() !== (current.rosters || []).map(r => r.code).join();
  const histAge = historyUpdated ? (NOW - atNoon(historyUpdated)) / DAY : Infinity;
  if (years > 0 && (FORCE || newRosters || histAge >= (cfg.historyEveryDays || 120))) {
    const currentCodes = rosters.map(r => r.code);
    const newest = Math.max(...currentCodes.map(termOrder));
    const candidates = (choices.guessed ? pastSlugs(newest, years) : choices.all)
      .filter(s => !currentCodes.includes(s) && termOrder(s) < newest && termOrder(s) >= newest - years * 3)
      .sort((a, b) => termOrder(b) - termOrder(a));
    const seen = new Map(); const read = [];
    for (const slug of candidates) {
      try {
        const list = await downloadRoster(slug, cfg);
        read.push(slug);
        for (const c of list) {
          if (!seen.has(c.c)) seen.set(c.c, { ...c, offered: [] });
          seen.get(c.c).offered.push(slug);
        }
      } catch (e) { log(`  past roster ${slug}: ${e.message}`); }
      await sleep(1500);
    }
    if (read.length) {
      for (const h of seen.values()) { delete h.who; delete h.when; }
      history = [...seen.values()].sort((a, b) => a.c.localeCompare(b.c));
      historyUpdated = iso(NOW); historyRosters = read;
      note(`- Past rosters (${read.map(rosterLabel).join(", ")}): ${history.length} graduate courses.`);
    } else if (candidates.length) {
      note(`- Couldn't read past rosters this time; kept the previous list of recent courses.`);
    }
  }

  const out = { updated: iso(NOW), source: "Cornell Class Roster API", rosters, history, historyUpdated, historyRosters };
  state.lastPull = NOW.toISOString();
  state.lastResult = { reason, rosters: rosters.map(r => ({ code: r.code, courses: r.courses.length })) };
  state.log.unshift(`${iso(NOW)}: downloaded (${reason}); ${rosters.map(r => `${r.code} ${r.courses.length}`).join(", ")}`);
  state.log = state.log.slice(0, 30);
  finish(state, out, stateFile, coursesFile);
}

function finish(state, courses, stateFile, coursesFile) {
  if (DRY) { note(`- Dry run: no files written.`); }
  else {
    if (courses) {
      const head = `/*\n  COURSE LIST — written automatically by scripts/update-courses.mjs.\n  Don't edit this file by hand: the next update replaces it.\n  To change how a course counts, edit data/program.js instead.\n*/\n`;
      fs.writeFileSync(coursesFile, head + "window.PLANNER_COURSES = " + JSON.stringify(courses, null, 1) + ";\n");
    }
    if (state) fs.writeFileSync(stateFile, JSON.stringify(state, null, 2) + "\n");
  }
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.map(l => l.startsWith("-") ? l : `### ${l}`).join("\n") + "\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch(e => { console.error(`Update failed: ${e.stack || e.message}`); process.exitCode = 1; });
}
