/*
  ============================================================================
  PROGRAM RULES — the file people edit
  ============================================================================
  This file describes the Government PhD requirements and how courses count.
  The automatic course updater never changes this file; only people do.

  How to edit on GitHub: open this file, click the pencil icon, make your
  change, then click "Commit changes". The site updates within a few minutes.

  Tips for safe editing:
  - Keep the quotation marks, commas and brackets exactly as they are.
  - Lines starting with // are notes for humans and are ignored.
  - If the site stops loading after an edit, open the repository's "History"
    for this file and compare with the previous version; a missing comma
    is the usual cause.
  ============================================================================
*/
window.PLANNER_PROGRAM = {

  // ---- Fields -----------------------------------------------------------
  // Short code : full name. Students pick one major and one minor field.
  fields: {
    IR: "International Relations",
    CP: "Comparative Politics",
    AP: "American Politics",
    PT: "Political Thought"
  },

  // ---- Major and minor requirements, by field ----------------------------
  // Each entry is one course slot:
  //   { k: "core", code: "GOVT 6067" }            a specific required course
  //   { k: "choice", codes: ["...", "..."] }      any one of a list
  //   { k: "field" }                              any course in that field
  //   note: "..."                                 optional hint shown to students
  requirements: {
    IR: {
      major: [{ k: "core", code: "GOVT 6067" }, { k: "core", code: "GOVT 6857" }, { k: "core", code: "GOVT 6897" }, { k: "field" }, { k: "field" }],
      minor: [{ k: "choice", codes: ["GOVT 6067", "GOVT 6857", "GOVT 6897"] }, { k: "choice", codes: ["GOVT 6067", "GOVT 6857", "GOVT 6897"] }, { k: "field", note: "Chosen with an IR faculty member" }]
    },
    CP: {
      major: [{ k: "core", code: "GOVT 6353" }, { k: "core", code: "GOVT 6053" }, { k: "field" }, { k: "field" }, { k: "field" }],
      minor: [{ k: "core", code: "GOVT 6353" }, { k: "core", code: "GOVT 6053" }, { k: "field" }]
    },
    AP: {
      major: [{ k: "core", code: "GOVT 6031" }, { k: "field" }, { k: "field" }, { k: "field" }, { k: "field" }],
      minor: [{ k: "core", code: "GOVT 6031" }, { k: "field" }, { k: "field" }]
    },
    PT: {
      major: [{ k: "core", code: "GOVT 6075" }, { k: "field" }, { k: "field" }, { k: "field" }, { k: "field" }],
      minor: [{ k: "core", code: "GOVT 6075" }, { k: "field" }, { k: "field" }]
    }
  },
  totalCourses: 12,          // required graduate courses in all
  methodsRequired: 2,        // methods courses within the 12
  methodsMinorTotal: 5,      // methods courses needed for the optional Methods minor
  maxAdditionalElectives: 10,

  // ---- How courses are sorted into fields --------------------------------
  // For GOVT courses, the last digit of the course number usually tells the
  // field. Courses whose last digit isn't listed get "check field with your
  // advisor" until someone adds them to courseRules below.
  numberRule: { "1": "AP", "3": "CP", "5": "PT", "7": "IR", "9": "methods" },

  // ---- Corrections and special cases, one line per course ----------------
  // f: fields it counts for, e.g. ["IR"] or ["CP", "IR"]; [] for none
  // m: 1 if it's a methods course
  // mc: 1 if it's methods but not on the handbook's list (students see "confirm with the DGS")
  // fc: 1 to show "check field with your advisor"
  // dbl: 1 if it meets a field core AND a methods requirement but is still one class
  // hide: 1 to leave it out of the catalog (e.g. a research or reading course)
  courseRules: {
    "GOVT 6032": { f: ["AP"], fc: 1 },
    "GOVT 6053": { f: ["CP"], m: 1, dbl: 1 },
    "GOVT 6129": { f: [], m: 1, mc: 1 },
    "GOVT 6252": { f: ["AP"] },
    "GOVT 6354": { f: ["CP"] },
    "GOVT 6384": { f: ["CP"] },
    "GOVT 6517": { f: ["PT"] },
    "GOVT 6543": { f: ["CP"], fc: 1 },
    "GOVT 6865": { f: ["PT"], fc: 1 },
    "GOVT 6998": { f: [] },
    "GOVT 7073": { f: [], m: 1 },
    "GOVT 7074": { f: [], m: 1 }
  },

  // ---- Courses that count only when taken in both fall and spring --------
  // Each semester alone is too few credits; the pair counts as one course.
  twoSemesterCourses: {
    "GOVT 7937": { f: ["IR"], note: "Two semesters together count as one IR elective" }
  },

  // ---- Handbook courses to list even when they're not on the roster ------
  // Shown under "Not on current rosters" so students can still plan for them.
  knownCourses: [
    { c: "GOVT 6067", t: "Field Seminar in International Relations" },
    { c: "GOVT 6857", t: "International Political Economy" },
    { c: "GOVT 6897", t: "International Security" },
    { c: "GOVT 6353", t: "Field Seminar in Comparative Politics" },
    { c: "GOVT 6053", t: "Comparative Method in International and Comparative Politics" },
    { c: "GOVT 6031", t: "Field Seminar in American Politics" },
    { c: "GOVT 6075", t: "Field Seminar in Political Thought" },
    { c: "GOVT 6019", t: "Introduction to Probability and Applied Statistics" },
    { c: "GOVT 6029", t: "Advanced Regression Analysis" },
    { c: "GOVT 6039", t: "Statistical and Computational Models" },
    { c: "GOVT 7073", t: "Game Theory I" },
    { c: "GOVT 7074", t: "Game Theory II" },
    { c: "GOVT 6433", t: "Quantitative Text Analysis", f: [], m: 1 },
    { c: "GOVT 6242", t: "Experiment and Survey Design", f: [], m: 1 },
    { c: "GOVT 6089", t: "Time Series Analysis", f: [], m: 1 },
    { c: "GOVT 6122", t: "Foundations of the Social Sciences", f: [], m: 1 }
  ],

  // ---- Notes shown at the bottom of the page -----------------------------
  notes: [
    "GOVT 7937, Proseminar in Peace Studies, is 2 credits a semester, so one semester doesn't count toward the 12. Taken in both fall and spring, the two semesters together count as one IR elective. Add it with the \"fall + spring\" option.",
    "GOVT 6053, Comparative Method, fills both a Comparative core requirement and a Methods requirement, but it is still one class. When you count it twice, the planner adds a free elective so you still take 12 courses.",
    "The Methods minor is in addition to your subfield minor and needs 5 methods courses in all."
  ],

  // ---- Student timeline options -------------------------------------------
  dutyTypes: ["Teaching Assistant", "Grader", "Instructor of record", "Research Assistant", "Fellowship (no teaching)", "Fieldwork or research travel", "Language study", "Conference presentation", "Other milestone", "Leave of absence", "Other"],
  teachingTypes: ["Teaching Assistant", "Grader", "Instructor of record"],
  milestones: [
    { k: "fp", name: "Field Paper", hint: "The month you plan to submit it." },
    { k: "q", name: "Q Exams", hint: "Exam periods differ by field (IR, CP, AP, PT). Enter your field's date." },
    { k: "pd", name: "Prospectus Defense", hint: "" },
    { k: "dd", name: "Dissertation Defense", hint: "Cornell's final (B) exam." }
  ],

  // ---- Automatic course updates -------------------------------------------
  // The updater checks once a day but only contacts Cornell when one of these is true:
  //   - it has been `everyDays` days since the last download, or
  //   - a graduate registration date is `beforeRegistrationDays` days away
  //     (one download for each number in the list).
  // It reads registration dates from the Registrar's academic calendar
  // automatically. The dates below are a backup in case that page changes;
  // add new ones here if the automatic reading ever stops finding them.
  update: {
    subject: "GOVT",

    // Course numbers to include. 6000–7999 are graduate courses. Change
    // minNumber to 5000 (or 4000) if lower-numbered courses can count.
    minNumber: 6000,
    maxNumber: 7999,

    // Courses from other departments to include on the course list, for
    // example methods courses that count. Two ways to list them:
    //   extraSubjects: every graduate course in a subject, written as the
    //                  subject code: ["SOC", "ECON"]
    //   extraCourses:  specific courses, written "SUBJECT NUMBER" exactly as
    //                  on the Class Roster: ["SOC 1234", "ECON 5678"]
    //   (These numbers show the format only; use real ones from the roster.)
    // Then use courseRules above to say how each one counts, e.g.
    //   "SOC 1234": { m: 1 }   (counts as a methods course)
    // Ask the Director of Graduate Studies which outside courses count.
    extraSubjects: [],
    extraCourses: [],

    // Past rosters to read once a semester, so courses that rotate (every
    // other year, say) still appear with the season they usually run in.
    historyYears: 3,
    historyEveryDays: 120,

    everyDays: 14,
    beforeRegistrationDays: [7, 1],
    registrationDates: [
      { date: "2026-11-10", label: "Spring 2027: Enrollment begins for Graduate/Professional/Cornell Tech" },
      { date: "2027-01-19", label: "Spring 2027: Add/Drop begins for Graduate/Professional/Cornell Tech" },
      { date: "2027-08-16", label: "Fall 2027: Add/Drop begins for Graduate/Professional/Cornell Tech" },
      { date: "2028-01-18", label: "Spring 2028: Add/Drop begins for Graduate/Professional/Cornell Tech" }
    ],
    // Course titles containing any of these are left out (independent study and similar)
    skipTitles: ["Independent Study", "Independent Research", "Thesis", "Dissertation Research", "Doctoral Research", "Directed Reading", "Supervised Reading", "Reading Course"]
  }
};
