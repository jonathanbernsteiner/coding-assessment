# coding-assessment

A web app for running take-home coding assessments. A candidate gets a personal link, works in a hosted
workspace against a clock, submits, and then records a video walkthrough of the code. Reviewers see the
code, the commits, the AI prompts and the recording in one place and decide. Nothing is graded automatically.

The candidate flow, and parts of the reviewer pages, were modelled on existing commercial assessment tools.

## What it does

**Candidates** (`/c/<token>`) check camera, microphone and screen sharing, agree to what is recorded, and boot a
workspace. They work in browser VS Code, or connect VS Code, Cursor or a terminal over SSH with the small client
in `cli/`. After submitting they answer questions one by one while screen, camera and microphone are recorded.

**Reviewers** (`/r`) manage roles, assessments, invites and reminders, and review each submission: summary,
AI prompts, code, video with transcript, timeline and notes. Team logins support two-factor codes.

## Architecture

| Path | Content |
|---|---|
| `app/` | Next.js App Router pages, server actions, API and cron routes |
| `components/` | React components |
| `lib/` | Domain logic: invites, walkthrough, review, team, mail, storage |
| `workspace/` | Creates, reads and stops the Vercel Sandbox a candidate works in |
| `cli/` | The SSH client candidates run with `npx` |
| `challenges/` | The sample challenge and the registry |
| `supabase/migrations/` | Tables, policies and the private bucket |
| `test/`, `e2e/` | Vitest unit tests, Playwright browser tests |

Storage has two backends behind one interface: JSON files in `.data/` (default) and Supabase (Postgres plus a
private bucket). Walkthrough answers are cut with ffmpeg and transcribed with OpenAI. Email goes through Resend, or
to a local outbox when it is not set up. `vercel.json` schedules the cron routes.

## Setup

Needs Node.js 24 and pnpm.

```sh
pnpm install
cp .env.example .env.local
pnpm dev
```

Log in at `http://localhost:3000/r` with `REVIEWER_PASSWORD`. The pages work with local storage alone. Booting a
workspace needs Vercel Sandbox access, transcripts need an OpenAI key and ffmpeg, and hosting needs a Supabase
project with the migrations applied.

Before you host it, set your own address in `lib/editor-commands.ts` and `cli/src/constants.ts`, the origins in
`cli/src/api.ts`, and the default contact in `lib/assessment.ts`. They hold `example` placeholders.

## Tests

```sh
pnpm typecheck
pnpm test            # unit tests; no accounts needed, some need ffmpeg
pnpm build
pnpm test:e2e        # browser tests; the walkthrough test boots a real Vercel Sandbox
pnpm test:supabase   # needs a Supabase project
```

There is no lint script yet.

## Sample challenge

`challenges/library-loans` is illustrative. It shows the format and is not a validated hiring exercise.

## Before real use

The app records candidates' screens, cameras and voices and stores their AI prompts. Check consent, retention and
employment rules where you use it.

## About the history

The commit history was cleaned before publishing: company names, personal data, keys and internal notes were removed from older versions. Dates are the original ones.
