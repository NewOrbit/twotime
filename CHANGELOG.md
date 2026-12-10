# Changelog

Each entry describes what changed for someone using twotime. The heading has to
be the exact version from `package.json`: the release workflow copies the
matching section into the GitHub release. See README-DEV.md for how to write
an entry.

## 4.1.0

- twotime can be driven without a terminal, by a script or an AI agent.
  `start`, `finish` and `resume` take a flag for everything they used to ask,
  and `--no-input` stops them prompting at all. See "Scripts and agents" in
  the README.
- `twotime projects` lists the Harvest projects and tasks you can start a
  timer against.
- `list --json` and `projects --json` print JSON.
- Every command has a short alias, and the options that had no one-letter
  form have one now: `twotime s -t 12345 -p Acme` is
  `twotime start --tp 12345 --project Acme`. See "Short forms" in the README.
- A command that fails exits with code 1. Before, `start` could report
  "Timer started" after Harvest had refused the timer, and `pause`, `resume`
  and `finish` did not notice Harvest refusing a change.
- `finish` waits for Targetprocess to accept the time before it marks the
  Harvest timer as finished. It now stops, changing nothing, when
  Targetprocess rejects your token or no longer has the entity the timer was
  started for. Before, it marked the timer as finished with no time booked.
- Durations have to be a plain number of hours or `h:mm`. Input such as
  `100:30` or `1:65` is refused instead of being read as something else.
- Errors and warnings are written to stderr instead of stdout, and the
  `Getting config from` line is only printed when the config is used.

## 4.0.0

- twotime requires Node.js 24.22.1 or a later 24.x, or Node.js 26.12.1 or
  later: the first releases with the October 2026 security fixes.
- twotime is installed with pnpm from the GitHub release page instead of npm
  from the NewOrbit feed. Remove any npm-installed copy first, see the README.
- Installs as a single file instead of a dependency tree, so installation and
  start-up are much faster.
- The Targetprocess entity picker is a search prompt: start typing to filter
  the list.
