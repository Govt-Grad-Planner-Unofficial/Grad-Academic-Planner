# Government PhD Course Planner

An unofficial planning tool for Cornell Government PhD students. Students pick courses from the current fall and spring rosters, and the planner counts each one toward the program's requirements. Students can then lay out their whole PhD on a timeline: which semester each course falls in, teaching and other duties, and milestones like Q exams and the dissertation defense.

**Not an official Cornell or Department of Government site.** The [Graduate Student Handbook](https://government.cornell.edu/graduate-student-handbook), your advisor and the Director of Graduate Studies have the final word on requirements.

---

## How it stays up to date

- **Course list:** downloaded automatically from Cornell's public Class Roster every 14 days. It also downloads 7 days and 1 day before each graduate registration date, so students always see the newest list when they register.
- **Courses that rotate:** once a semester it also reads the past 3 years of rosters. Seminars offered every other year still appear under "Not on current rosters," showing when they last ran and the season they usually run in.
- **Course descriptions:** each course keeps its catalog description, prerequisites and "when offered" note from the Class Roster. Students click **Course description** on any course to read it.
- **Outside courses:** courses from other departments that count (for example, methods courses) are downloaded too, once someone lists them in `data/program.js`.
- **Registration dates:** read automatically from the [Registrar's academic calendar](https://registrar.cornell.edu/calendars-exams/academic-calendar). If that page ever changes format, the backup dates in `data/program.js` are used instead.
- **"This semester" and "next semester":** worked out from today's date in each visitor's browser.
- **Requirements:** don't update themselves. When the handbook changes, someone edits `data/program.js` (see below).
- **Student plans:** live only in each student's own browser. Nothing about any student is sent anywhere or stored on the site. There are no accounts, cookies or analytics. Students move a plan between devices with "Copy backup code."

Most days the updater just checks the date and stops. When a download is due, it asks Cornell for the list of rosters plus one request per roster per subject, with pauses between them. Past rosters add about five more requests once a semester. All of this uses Cornell's public Class Roster API, the same official source the Class Roster website offers to developers.

---

## Setting it up (about 15 minutes, no coding)

You need a free GitHub account. Create one at [github.com](https://github.com) if you don't have one.

1. **Create an organization** so the tool isn't tied to one person's account.
   Click your profile picture → **Your organizations** → **New organization** → **Free**. Name it something like `govt-phd-planner`. Then add at least one other person as an owner: **People** → **Invite member** → role **Owner**.

2. **Create a repository** inside the organization.
   **Repositories** → **New repository**. Name it `planner` and make it **Public**. Don't add a README; this folder already has one.
   Your site will be at `https://<organization-name>.github.io/planner/`.

3. **Upload the files.**
   On the new repository's page, click **uploading an existing file**. Drag in `index.html`, `README.md`, `LICENSE`, and the `data` and `scripts` folders. Click **Commit changes**.

4. **Add the automatic updater.** On a Mac, the `.github` folder is hidden and usually doesn't upload by dragging, so add it by hand:
   **Add file** → **Create new file**. For the name, type `.github/workflows/site.yml` (typing each `/` creates a folder). Paste in the contents of `.github/workflows/site.yml` from this folder, then click **Commit changes**.

5. **Turn on the website.**
   **Settings** → **Pages** → under **Build and deployment**, set **Source** to **GitHub Actions**.

6. **Let the updater save its downloads.**
   **Settings** → **Actions** → **General** → **Workflow permissions** → choose **Read and write permissions** → **Save**.
   If that option is grayed out, the organization blocks it. In the organization's **Settings** → **Actions** → **General**, allow read and write there first.

7. **Run it for the first time.**
   **Actions** tab → **Update courses and publish** → **Run workflow** → check **Download now** → **Run workflow**. Within a minute or two you should see a green check.
   Click the run to see a summary of what it downloaded. The **Publish the site** step shows the site's address.

8. **Check the site.** The footer should say the courses were "downloaded automatically," with today's date.

If step 7 shows a red ✗, open the run and read the summary. The usual causes are step 6 being skipped, or Cornell's site being briefly unavailable. Either way, the site keeps working with the course list it already has.

---

## Once a semester (about 10 minutes)

- **Look at the Actions tab.** Green checks mean all is well. A red ✗ means a download failed; it retries the next day on its own. Several red ✗s in a row mean something needs attention: read the run's summary.
- **Fix field labels.** Fields come from the course number: the last digit usually marks the field (1 American, 3 Comparative, 5 Theory, 7 IR, 9 Methods). New courses that break the pattern show "Check field with your advisor." Add them to `courseRules` in `data/program.js`.
- **Outside courses.** Ask the Director of Graduate Studies which courses in other departments count (especially for methods). List them under `extraCourses` (or a whole subject under `extraSubjects`) in `data/program.js`, and say how each counts in `courseRules`.
- **Glance at registration dates.** `data/update-state.json` lists the dates the updater found. If it found none, add the coming dates to `registrationDates` in `data/program.js`.

## Editing the program rules

All rules live in **`data/program.js`**, with notes explaining each part. To edit: open the file on GitHub → pencil icon → change it → **Commit changes**. The site republishes in a minute or two.

Common edits:

```js
// A course counts for a different field, or for two:
"GOVT 6584": { f: ["CP", "IR"] },

// A new methods course:
"GOVT 6449": { f: [], m: 1 },

// Leave a course out of the list:
"GOVT 6000": { hide: 1 },

// An outside course that counts as methods (two edits: download it, then say how it counts)
extraCourses: ["SOC 1234"],                  // under update
"SOC 1234": { m: 1 },                         // under courseRules
// (use the real number from the Class Roster)

// Let 5000-level courses appear (under update):
minNumber: 5000,

// A registration date the updater missed:
{ date: "2027-04-06", label: "Fall 2027: Enrollment begins for Graduate/Professional/Cornell Tech" },
```

Keep the quotation marks, commas and brackets exactly as they are. If the site shows "couldn't load its program rules" after an edit, open the file's **History**, compare it with the previous version, and fix the typo (usually a missing comma).

Don't edit `data/courses.js` by hand: the next download replaces it.

---

## Handing it off

1. In the organization, add the new maintainer as an **Owner** (**People** → **Invite member**).
2. Ask them to open `.github/workflows/site.yml`, change the minute in the `cron` line (for example `23` → `24`), and commit. GitHub sends failure emails for scheduled runs to whoever last changed that line, so this makes sure the alerts reach them.
3. Once they're set, you can leave the organization. Don't delete it: the site and its history live there.

If the department wants to host it on its own website, copy `index.html` and the `data` folder to any web server. The page works anywhere, even opened straight from a computer. Only the automatic updates need GitHub.

### Will GitHub pause the updater?
GitHub pauses scheduled jobs in public repositories after 60 days without changes. The updater saves something at least every 14 days, so this shouldn't happen. If it ever does, the Actions tab shows a banner with an **Enable workflow** button.

---

## Files

| File | What it is | Who changes it |
|---|---|---|
| `index.html` | The planner itself | Developers |
| `data/program.js` | Requirements, field rules, special cases, update settings | People, when the handbook changes |
| `data/courses.js` | The current fall and spring course lists | The updater |
| `data/update-state.json` | When the updater last downloaded; registration dates it found | The updater |
| `scripts/update-courses.mjs` | The updater | Developers |
| `scripts/test/` | Automated checks with made-up sample data | Developers |
| `.github/workflows/site.yml` | Runs the updater daily and publishes the site | Developers |

### For developers
Requires Node 20 or newer; there are no packages to install.

```sh
node scripts/test/run-tests.mjs                     # run the checks (no internet needed)
node scripts/update-courses.mjs --dry-run --force   # download now, write nothing
node scripts/update-courses.mjs --now=2027-01-12    # pretend it's another date
```

The updater uses Cornell's Class Roster API (`classes.cornell.edu/api/2.0`): one request for the roster list and one per roster, with pauses between them.

## License

MIT. See `LICENSE`.
