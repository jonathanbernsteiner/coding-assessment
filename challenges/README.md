# Challenges

One folder per challenge; the folder name is its id.

```
challenges/
  index.ts           the registry, and the default challenge
  roles.json         the roles a fresh database starts with
  library-loans/
    challenge.json   title, role, clocks and walkthrough questions
    RUBRIC.md        notes for reviewers; not shown to candidates, not read by the app
    starter/         the repository a candidate gets
```

`library-loans` is an illustrative sample. Replace it with your own task before assessing anyone.

`challenge.json` is only a seed: the first time an id is read, a stored record is made from it, and from then
on the record counts. Edit a live challenge on its Configuration tab. `lib/challenges/schema.ts` holds the
fields and their limits.

## Add one

1. Copy a folder, set `id` to the new folder name, and list its `role` in `roles.json`.
2. Put the candidate's repository in `starter/`. It needs a `README.md`.
3. Import the JSON in `index.ts` and add it to `REGISTERED_CHALLENGES`. `pnpm test` fails until you do.

Or upload a zip under Assessments › New assessment; it is kept in the artifact store, not in this folder.
