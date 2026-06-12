---
name: better-sqlite3 native rebuild
description: How to rebuild the better-sqlite3 native addon in Replit's NixOS environment when the .node binary is missing
---

# better-sqlite3 Rebuild in Replit NixOS

## The Rule
`npm install --ignore-scripts` leaves `better-sqlite3` without its native `.node` binary. The binary also disappears if you delete `node_modules/better-sqlite3` and reinstall without Python in PATH.

## How to Apply
1. `installProgrammingLanguage({ language: "python-3.11" })` via code_execution — puts `python3` in PATH
2. `npm install better-sqlite3` (or `npm rebuild better-sqlite3`) — now succeeds
3. Verify: `find node_modules/better-sqlite3/build/Release -name "*.node"` should return the file

**Why:** `node-gyp` (which compiles the C++ SQLite binding) requires Python to configure. Without it, `node-gyp configure` silently fails and the binary is never produced, causing `ERR_MODULE_NOT_FOUND` or "Could not locate bindings file" at runtime.

**How to apply:** Any time `npm install` is run with `--ignore-scripts`, or `better-sqlite3` is removed and reinstalled in a fresh shell, run this sequence before restarting the workflow.
