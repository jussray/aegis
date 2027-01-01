## 2027-01-01
- Change: Check the public Worker files in the checkout and bound homepage motion to one 4.5-second entrance.
- Why: Catch missing entry points before packaging and preserve the static view when reduced motion is enabled.
- Evidence: Base 222984b22c6ef4e03bb23da122cc04a9aca20f79. Local preview returned HTTP 200. The motion assertion failed before the change. Desktop and mobile Chromium passed after it. Worker and candidate tests passed 10/10. Wrangler 4.110.0 dry run passed.
- Rollback: On the unchanged candidate branch run `git revert --no-edit HEAD`.
- Founder feedback + reason: Preserve the approved artwork and accessible fallback.
- Approvals needed: Founder review before merge. No deployment authorized.
