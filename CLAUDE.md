@PROJECT_CONTEXT.md

## Working on this repo

- **Workflow:** branch → commit → push → pull request (CI posts a preview link) → the owner
  merges. Never push to `main`. Commit messages end with the co-author line from the session.
- **Before a PR:** run `pnpm typecheck` and `pnpm --filter @poetool/web build`. Run `pnpm parity`
  when anything under `packages/engine/` changes.
- **Formatting:** Prettier with `--print-width 140`.
- **CSS and regex escapes:** edit them with the file-edit tool, not shell heredocs, which mangle
  backslashes.
- **Dev server:** port 5180. Port 5173 is taken on the owner's machine.
- **Decisions:** don't reopen anything in `docs/decisions.md` without the owner. Record new
  decisions there.
