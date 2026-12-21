---
name: frontend-architecture
description: "Use when deciding where client code goes or checking whether it follows a feature-folder frontend architecture (Next.js App Router, React, a data-fetching library, i18n): a new route or page file, a page component under a private components folder, a component shared by two routes, a data hook, i18n strings, styles, naming of folders, files, hooks and keys, or where a client test lives and how it mocks data. Also use when reviewing a client diff that fetches inside a component, uses inline styles or a string-keyed Record map, hardcodes user-visible text or grows a fat page."
metadata:
  version: "1.0.0"
---

# Frontend architecture

A checker for where client code goes and how it is put together. Each rule has its reason. The examples assume Next.js App Router, React, TanStack Query and an i18n library; adapt the names to the host stack.

- **Inputs.** Before judging code, read the host repository's own client conventions (`CLAUDE.md`, `README`, `docs/`, a client package's own guide). Where they differ from this skill, the repository wins. If the repository documents none, apply this skill, say so, and name the folder names you assumed (`_components`, `src/components`, `src/lib/hooks`). If the stack has no i18n library, rule 10 becomes "user-visible strings live in one constants or messages module".
- **Untouched code stays as it is.** Name a smell in an existing file only when the diff copies it.
- **If the code already follows the rules, say so and propose no change.** Report only a breach of a rule stated here or in the repository's docs. A preference no rule states (rename test titles, reword a comment, an equivalent export shape) is not a finding, not even an optional one.

## Routing

1. **`page.tsx` is a thin entry.** A header comment and one default export that renders a single `*View` from `./_components/<Name>View`; no hooks, no data transforms, no inline styles. Why: routing stays separate from feature logic, which stays colocated and testable.
2. **URL state lives in the URL.** Tab, filter, sort and drawer state are read with `useSearchParams` and written with `router.replace` on a copy of the params (`new URLSearchParams(search.toString())`), deleting a key to clear it; never mirrored in `useState`. Tab values are an `as const` tuple with a union type. Why: deep links and reloads keep the tab, filter and drawer.
3. **No derivations in a page or view.** Filtering, sorting and counting go to a pure `helpers.ts` function; cache invalidation stays in the hook's `onSuccess` with the existing keys.
4. **Loading, error and empty branches** use the design system's skeleton, error state (with a retry callback) and empty state, with translated text.

## Page components

5. **A component is a folder** `_components/<Name>/`: `<Name>.tsx` (header comment, then `"use client"` when needed), an `index.ts` barrel and `styles.ts` always; `constants.ts`, a pure `helpers.ts` and `<Name>.test.tsx` when needed. Import a sibling component only through its barrel. Why: every folder reads the same way.
6. **Styles:** `styles.ts` exports `const s = { ... } as const`, each static entry `satisfies CSSProperties`, colours from design tokens (`var(--...)`); no inline style objects, no new palette. If the host repository styles with another system (Tailwind, CSS modules), follow that and keep the rule's intent: styles are colocated and token-based.
7. **Maps are keyed on the contract union** (`Record<Verdict, ...>`), in `constants.ts`, never `Record<string, ...>` with a `??` fallback and never inline in the component. Why: a missing case becomes a compile error.
8. **`helpers.ts` is pure:** functions over plain data with narrow inputs (`Pick<...>`), returning new values, no React.
9. **Data only through hooks:** one query hook per endpoint in `src/lib/hooks/<domain>.ts`, imported through the path alias; no `fetch` in components. Errors are surfaced once by the global query and mutation cache handlers; no per-call error toast around `mutateAsync`, no per-hook `onError`.
10. **Every user-visible string** (labels, titles, `aria-label`, confirm text, tab labels) comes from the i18n library with keys in the messages file for its namespace, with ICU params for counts. No hand-built plurals.

## Shared components

11. **Used by two routes: `src/components/<kebab-case>/`**, with a PascalCase component file, an `index.ts` barrel and `styles.ts` when styled, imported through the path alias. Check there before building one. A component one route uses stays in that route's `_components/`.
12. **Atoms come from the design-system barrel**, never a deep path into the package.
13. **A formatter two component folders use moves to `src/lib/<kebab>.ts`**, with a table-driven `lib/<kebab>.test.ts`. Never import helpers across sibling `_components` folders.

## Naming

14. **One PascalCase name** for a component folder, file and named export; views end in `View`; shared folders and `lib` files are kebab-case. Equivalent barrel shapes in existing code are not a finding.
15. **Hooks:** `use<Noun>` for a query, `use<Verb><Noun>` for a mutation; query keys are arrays starting with a kebab-case string plus the id (`["pr-runs", prId]`), reused exactly. Wire types come from the shared contracts package, not hand-written interfaces.
16. **i18n:** the namespace is the messages file name in camelCase; keys are camelCase, grouped by component (`verdict.requestChanges`).
17. **Fixed names:** the styles export is `s`; constants are `SCREAMING_SNAKE` with a doc comment; helpers are camelCase verbs or nouns for what they return (`visibleItems`, `lineLabel`).

## Tests

18. **Each test at its seam:** a component test is `_components/<Name>/<Name>.test.tsx`; a pure helper gets a table-driven `it.each` test in `helpers.test.ts` or `lib/<x>.test.ts`. Import `describe`, `it`, `expect` explicitly; `it` titles are present-tense rules.
19. **Mock the hooks module, not `fetch`:** `vi.mock` of the hooks module declared before importing the component, stubbing only the hooks used. No real query client unless the repository's tests already use one. See `engineering-paved-path:react-testing-library` for query and event patterns.
20. **Render with real messages:** wrap in the i18n provider with the real messages file, through one shared render helper (add a namespace to it when needed); no new per-file copy.
21. **Query by role** with the accessible name from the messages file.
22. **Typed fixtures:** a builder `x(o: Partial<T>): T` over the contract type, overriding only the field under test; a new required contract field then fails typecheck, a valid red step.

## Review checklist

- [ ] New `page.tsx` renders one `*View`; URL state uses `useSearchParams` and `router.replace`, typed as a union.
- [ ] Each new component is a full folder in the right place: `_components/` for one route, `src/components/<kebab>/` for two.
- [ ] No `fetch` in components; data and mutations through the hooks module; no per-call error toasts.
- [ ] No inline style objects, no hex colours, no `Record<string, ...>` with a fallback.
- [ ] Every visible string is an i18n key.
- [ ] Shared formatters live in `src/lib/`; imports use the path alias.
- [ ] Tests sit at their seam, mock the hooks module and render with real messages.
- [ ] Nothing above is broken: report no finding and propose no restructuring.
