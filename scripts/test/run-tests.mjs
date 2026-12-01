/*
  Checks for the course updater. Uses saved sample responses in ./fixtures
  (made-up data shaped like Cornell's), so it never contacts Cornell.
  Run from the repository folder:  node scripts/test/run-tests.mjs
*/
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseCalendar, whyDownload, toCourse } from "../update-courses.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const FIX = path.join(HERE, "fixtures");
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!ok) failed++; };
const DAY = 86400000;

/* 1. Reading registration dates from calendar pages */
const cal = [...parseCalendar(fs.readFileSync(path.join(FIX, "calendar.html"), "utf8")), ...parseCalendar(fs.readFileSync(path.join(FIX, "calendar-2027-2028.html"), "utf8"))];
const dates = cal.map(d => d.date);
check("finds graduate enrollment date (Nov 10, 2026)", dates.includes("2026-11-10"));
check("finds graduate add/drop (Jan 19, 2027)", dates.includes("2027-01-19"));
check("finds next year's add/drop (Aug 16, 2027)", dates.includes("2027-08-16"));
check("ignores non-graduate entries", !cal.some(d => /Seniors|grading basis/i.test(d.label)));
check("keeps clean labels", cal.every(d => /^(Fall|Spring|Summer|Winter) \d{4}:/.test(d.label)), JSON.stringify(cal.map(d => d.label)));

/* 2. Turning class records into courses */
const fa = JSON.parse(fs.readFileSync(path.join(FIX, "classes-FA26-GOVT.json"), "utf8")).data.classes;
const cfg = { skipTitles: ["Independent Study"] };
const conv = fa.map(c => toCourse(c, cfg)).filter(Boolean);
const by = Object.fromEntries(conv.map(c => [c.c, c]));
check("skips undergraduate courses", !by["GOVT 1111"]);
check("skips independent study", !by["GOVT 7999"]);
check("formats meeting time", by["GOVT 6067"]?.when === "M 11:15 AM–1:45 PM", by["GOVT 6067"]?.when);
check("notes discussion sections", /plus discussion section/.test(by["GOVT 6019"]?.when || ""));
check("instructor initials", by["GOVT 6067"]?.who === "S. Kreps");
check("grading: student option → SU", by["GOVT 7937"]?.g === "SU");
check("grading: S/U only → SUO", by["GOVT 6302"]?.g === "SUO");
check("cross-listings", (by["GOVT 6543"]?.x || []).includes("SOC 6510"));
check("keeps the catalog description, without HTML", /^Sample description: a survey/.test(by["GOVT 6067"]?.desc || ""), by["GOVT 6067"]?.desc);
check("keeps prerequisites and when offered", by["GOVT 6067"]?.pre === "Graduate standing." && by["GOVT 6067"]?.wo === "Fall.");
check("5000-level skipped by default", !by["GOVT 5555"]);
check("5000-level included when minNumber is 5000", !!fa.map(c => toCourse(c, { ...cfg, minNumber: 5000 })).find(c => c && c.c === "GOVT 5555"));

/* 3. Download timing over a full year of daily checks */
const regDates = [
  { date: "2027-01-19", label: "Spring 2027 add/drop" },
  { date: "2027-04-06", label: "Fall 2027 enrollment (sample)" },
  { date: "2027-08-16", label: "Fall 2027 add/drop" },
  { date: "2027-11-09", label: "Spring 2028 enrollment (sample)" }
];
let lastPull = "2026-11-20T12:23:00Z";
const pulls = [];
for (let t = new Date("2026-11-21T12:23:00Z"); t < new Date("2027-12-01T00:00:00Z"); t = new Date(t.getTime() + DAY)) {
  const why = whyDownload({ now: t, lastPull, everyDays: 14, offsets: [7, 1], dates: regDates, force: false });
  if (why) { pulls.push({ at: t, why }); lastPull = t.toISOString(); }
}
let maxGap = 0;
pulls.reduce((prev, p) => { maxGap = Math.max(maxGap, (p.at - prev) / DAY); return p.at; }, new Date("2026-11-20T12:23:00Z"));
check("never more than 14 days between downloads", maxGap <= 14, `longest gap ${maxGap} days`);
for (const d of regDates) {
  const when = new Date(d.date + "T12:00:00Z");
  const week = pulls.some(p => (when - p.at) / DAY <= 7 && when - p.at >= 0);
  const dayBefore = pulls.some(p => (when - p.at) / DAY <= 1 && when - p.at >= 0);
  check(`downloads in the week before ${d.date}`, week);
  check(`downloads the day before ${d.date}`, dayBefore);
}
check("about 2–3 downloads a month, not daily", pulls.length >= 26 && pulls.length <= 40, `${pulls.length} downloads in ~12 months`);
check("forced runs always download", !!whyDownload({ now: new Date(), lastPull: new Date().toISOString(), everyDays: 14, offsets: [7, 1], dates: [], force: true }));

/* 4. A full run on a copy of the data folder */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "planner-test-"));
for (const f of ["program.js", "courses.js"]) fs.copyFileSync(path.join(ROOT, "data", f), path.join(tmp, f));
// Ask for one outside course, as a department might
const prog = path.join(tmp, "program.js");
fs.writeFileSync(prog, fs.readFileSync(prog, "utf8").replace("extraCourses: [],", 'extraCourses: ["SOC 6990"],'));
fs.writeFileSync(path.join(tmp, "update-state.json"), JSON.stringify({ lastPull: "2026-11-01T12:00:00Z" }));
const run = (extra) => execFileSync(process.execPath, [path.join(ROOT, "scripts/update-courses.mjs"), `--data=${tmp}`, `--fixtures=${FIX}`, ...extra], { encoding: "utf8" });
const out1 = run(["--now=2026-11-20"]);
check("full run downloads when 19 days have passed", /Downloading the course list: 19 days/.test(out1));
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(tmp, "courses.js"), "utf8"), sandbox);
const data = sandbox.window.PLANNER_COURSES;
check("writes newest fall and spring rosters", data.rosters.map(r => r.code).join(",") === "FA26,SP27", data.rosters.map(r => r.code).join(","));
check("course list marked as automatic", data.source === "Cornell Class Roster API" && data.updated === "2026-11-20");
const fall = data.rosters.find(r => r.code === "FA26").courses.map(c => c.c);
check("includes the requested outside course", fall.includes("SOC 6990"));
check("leaves out outside courses nobody asked for", !fall.includes("SOC 6995") && !fall.includes("SOC 2000"));
check("lists GOVT courses before other departments", fall.indexOf("SOC 6990") > fall.lastIndexOf(fall.filter(c => c.startsWith("GOVT")).pop()));
const hist = Object.fromEntries((data.history || []).map(h => [h.c, h]));
check("reads past rosters", (data.historyRosters || []).join() === "SP26,FA25,FA24", (data.historyRosters || []).join());
check("records when a rotating course ran", (hist["GOVT 6857"]?.offered || []).join() === "FA25,FA24", (hist["GOVT 6857"]?.offered || []).join());
check("keeps the newest description of a past course", /2025 version/.test(hist["GOVT 6857"]?.desc || ""));
check("past rosters stop at three years back", !hist["GOVT 6999"]);
check("past courses don't keep old instructors or times", !hist["GOVT 6857"]?.who && !hist["GOVT 6857"]?.when);
const st = JSON.parse(fs.readFileSync(path.join(tmp, "update-state.json"), "utf8"));
check("saves registration dates from the calendar", (st.registrationDates || []).some(d => d.date === "2027-01-19"));
const out2 = run(["--now=2026-11-23"]);
check("next day's check does nothing", /No download needed today/.test(out2));
const out3 = run(["--now=2026-12-05"]);
check("two weeks later: downloads again", /Downloading the course list/.test(out3));
check("...but doesn't re-read past rosters (once a semester)", !/Past rosters/.test(out3));

/* 5. Failure keeps the old list */
const before = fs.readFileSync(path.join(tmp, "courses.js"), "utf8");
let failedRun = false;
try { execFileSync(process.execPath, [path.join(ROOT, "scripts/update-courses.mjs"), `--data=${tmp}`, `--fixtures=${path.join(HERE, "no-such-folder")}`, "--now=2027-03-01", "--force"], { encoding: "utf8", stdio: "pipe" }); }
catch { failedRun = true; }
check("reports an error when Cornell can't be reached", failedRun);
check("keeps the old course list after a failure", fs.readFileSync(path.join(tmp, "courses.js"), "utf8") === before);

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exitCode = failed ? 1 : 0;
