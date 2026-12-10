# dsh-auto-archive

Rule-based automatic session archiving for DSH. Old, heavy conversations are moved into DSH's archive set on a schedule, keeping the sidebar clean. **Archive only — nothing is deleted**: session logs stay on disk and can be restored from the archive view at any time.

## What it solves

- The session list keeps growing until the sidebar is unusable;
- Accidentally opening a months-old heavy session means waiting seconds for history to load;
- You want periodic cleanup (by project / age / size) without clicking archive one by one.

## Safety design

1. **Never force-stops work**: archiving goes through the official `workspaceRegistry.archiveSession()`. Sessions with running turns, background jobs, subagents, or schedules are rejected by the official activity guard; the plugin records the skip and never calls `stopActivity`.
2. **Dry run by default**: `dryRun: true` on install — reports only, no writes. Turn it off once the reports look right.
3. **Layered protection**: workspace allow-list, title keywords, pinned sessions, and recently active sessions are checked before any rule.
4. **Per-run cap**: at most N archives per run (default 10).
5. **Undoable**: a toast offers undo right after archiving; restore via the sidebar filter "All conversations (show archived)" → unarchive.

## Rule fields

| Field | Meaning |
|---|---|
| Workspace glob | Match the session working directory; `*` and `?` supported, case-insensitive; empty = all |
| Title contains | Only archive sessions whose title contains this text; empty = any |
| Older than N days | Last write of the session log is older than N days |
| Min size (MB) | Log size floor — targets the sessions that feel slow to open |

Rules are evaluated top-down, **first match wins**.

## Presets

- **Conservative**: older than 90 days and ≥3 MB;
- **Standard**: older than 60 days and ≥6 MB, or older than 90 days and ≥2 MB;
- **Aggressive**: older than 30 days and ≥0.3 MB.

## Install

```bash
dsh plugin --profile <profile> add "github:a903067276-rgb/dsh-auto-archive#main"
```

After installing, keep dry run on for a few runs and review the report in Settings → Auto archive.

## Configuration

See `cordis.patch.yml` for the full shape; values edited in the settings page are stored in `~/.dsh/storages/auto-archive/settings.json` and take precedence over the profile defaults.

## FAQ

**Does archiving delete history?** No. It only hides the session from the sidebar list; logs, search index, and memory are untouched.

**Why was a session skipped?** Running sessions are rejected by the official activity guard; pinned, allow-listed, recently active, and subagent sessions are also skipped.

## Development

```bash
npm test        # pure rule-engine unit tests, no host required
```

## License

MIT