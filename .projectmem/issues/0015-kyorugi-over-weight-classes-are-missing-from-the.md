# #0015 Kyorugi over-weight (+) classes are missing from the system; trace ruleset, import, schedule, and display handling.

- 2026-12-10T14:21:26Z `issue`: Kyorugi over-weight (+) classes are missing from the system; trace ruleset, import, schedule, and display handling. [fixtures/rulesets/class_under.json]
- 2026-12-10T14:24:47Z `attempt`: Matched legacy unsigned schedule weights against configured over classes, then reused the match in generation, session views, export, and corrections. All 28 DB tests passed; typecheck exposed a nullable closure capture. [packages/intake/src/sps-workbook.ts] (partial)
- 2026-12-10T14:26:41Z `fix`: Resolve unsigned Kyorugi schedule thresholds to the scoped, configured over code while preserving explicit under classes. Verified generation, session and export with both signs in one arena, 28 DB tests and two unit cases; latest stored data matches seven over codes. [packages/intake/src/sps-workbook.ts]
