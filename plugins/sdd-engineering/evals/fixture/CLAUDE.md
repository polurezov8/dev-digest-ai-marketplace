# Fixture project

A tiny Node library of string helpers. It has no dependencies.

## Commands
- Test: `npm test` (runs `node --test` on `test/*.test.js`).
- There is no typecheck and no linter.

## Layout
- `src/` holds the library, one function per file, exported from `src/index.js`.
- `test/` holds one test file per source file, named `<name>.test.js`.

## Conventions
- ES modules only. Plain JavaScript, no build step.
- Every exported function has a test.
