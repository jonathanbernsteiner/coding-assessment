# Library Loans: notes for reviewers

An illustrative rubric for the sample challenge. It is not shown to candidates and the app does not
score with it; a reviewer reads the submission and decides.

| Area | Falls short | Meets the task | Goes further |
|---|---|---|---|
| Hold queue | Readers are skipped or served out of order | First come, first served, with the pickup rule enforced | Also handles cancelled holds or repeated requests sensibly |
| Renewal bug | Still present, or only the one example is patched | Cause found and fixed | A test fails without the fix |
| Tests | None, or they only repeat the happy path | Cover the new rules | Cover edges such as an empty queue and the due day itself |
| Explanation | Cannot follow their own code | Walks through it clearly | Names limits and trade-offs unprompted |

The seeded bug: `LoanDesk.renew` counts the new period from today instead of from the old due date, so an
early renewal shortens the loan.
