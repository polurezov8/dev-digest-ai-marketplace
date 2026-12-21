---
name: onion-architecture
description: "Use when deciding where backend code goes or checking whether it follows an onion (ports and adapters) layering: a new route, service, repository or background-job step, an external integration (HTTP API, queue, LLM, secrets, git host), a new port or adapter, dependency-container wiring, or a library package that needs an effect such as a network call. Also use when reviewing a backend diff where a route queries the database directly, calls an adapter or a repository, a service imports from the adapters folder, a platform layer imports a feature module, or a pure core imports infrastructure code. Checker for route, service and domain rings, adapters at the edge and inward-pointing dependencies."
metadata:
  version: "1.0.0"
---

# Onion architecture

A checker for a backend's rings and the direction of its dependencies. Each rule has its reason and the smell that breaks it. The rules are stack-neutral; the examples use TypeScript with a Fastify-style HTTP layer.

- **Inputs.** Before judging code, find the host repository's own layering description (`CLAUDE.md`, `README`, `docs/architecture*`, `docs/adr/`) and map its folders onto the rings below. If it documents none, infer the mapping from the folder structure, state the mapping you used, and ask when two readings are plausible. Where the repository's own rules differ from this skill, the repository wins.
- **If the code already follows the rules, say so and propose no change.** Report only a breach of a rule stated here or in the repository's own docs. A preference no rule states (merge two services, split a file, add a repository port) is not a finding, not even an optional one.
- **Untouched code stays as it is.** Name a smell in an existing file only when the diff copies it.

## The rings

Outer to inner, with dependencies pointing inward only:

| Ring | What lives there | Typical location |
|---|---|---|
| Inbound edge | Transport: input schema, request context, one service call, status codes | `modules/<name>/routes`, controllers, CLI entry points |
| Application | Use cases: orchestrate, thread the tenant or owner id, throw taxonomy errors | services, job executors |
| Domain (center) | Contracts and port interfaces; pure rules; the engine | `contracts/`, `ports`, pure `helpers`/`constants` |
| Outbound edge | Everything that touches the outside world | adapters implementing the ports, repositories (ORM), SDK wrappers |

Call order is route, service, repository, schema. For dependency direction, persistence is outbound infrastructure. A repository can be a concrete class with no port, called directly by its service: that is a legitimate pattern, not a smell.

## Inbound edge: routes

1. **A schema declares input.** A route attaches a validation schema for params, query and body, so bad input is rejected with a validation status before any logic runs.
2. **Build the request context first, then make one service call**, passing the tenant or owner identifier first. The route only maps results to status codes. Why: the context builder is the one chokepoint for tenancy and authorisation.
3. **Missing things become a not-found error, never a hand-built response.** A plain lookup returns `T | undefined` from the service and the route throws the taxonomy error.
4. **A route never touches the database handle, an ORM, a repository or an adapter.** It talks to its service only.

## Application: services

5. **Tenant or owner id first** in every public service method; persistence goes through the module's repository; rows are mapped by helpers; a plain lookup returns `T | undefined`.
6. **The outside is reached only through container ports** (LLM, git host, queue, secrets, search) and the module's own repository. Never `new` a client or call `process.env` or `fetch` in a service.
7. **Taxonomy errors:** a small closed set (not-found 404, validation 422, external-service 502, configuration 500) defined in one platform file; never a bare `Error` for a case the set covers.
8. **Wiring:** a service builds its repository from the container's database handle in its constructor, or takes a container getter; it does not import adapters.
9. **Background runs** take effects only from the container and the injected repository, and catch every per-item failure so it is persisted as status, error and the measures that are known.

## Domain: the center

10. **Contracts are schemas** (for example Zod) with a same-named inferred type, importing only the schema library and sibling contracts.
11. **Ports are interfaces** in one shared place (an `adapters`/`ports` file), named for the capability, not the vendor.
12. **`helpers` are pure:** row-to-DTO mappers and pure rules, no I/O, no container. Dates become ISO strings there. They may import repository row types with `import type` only.
13. **The engine is pure:** every effect arrives through its input (a provider interface, an event callback, a cancellation check); the engine never imports infrastructure.

## Outbound edge: adapters, repositories, wiring

14. **A library package's one adapter** is the only place that builds a vendor client; it implements a domain port.
15. **A server adapter** lives in its own folder, implements a port, wraps calls in retry and timeout, throws the external-service error, and reads no secrets itself.
16. **A port used by one module** may sit beside its adapter: interface and implementation in one folder, with a mock.
17. **Wiring only in the composition root** (the container file): a lazy getter returns the test override first, reads secrets through the secrets port, and throws the configuration error when one is missing.
18. **Every port has a mock**, injected through container overrides in the app factory, so tests never reach the network.
19. **Repositories** are concrete classes built with the database handle; they hold every query for their aggregate, and every new query names the tenant or owner id in its `where`.

## Direction of dependencies

20. **The platform layer never imports feature modules**, and the composition root does not import module services.
21. **A pure library package never imports server code;** the server imports it only through its public entry point.
22. **Adapters never import from feature modules.**

## Smells (report them when the diff copies them)

| Smell | Fix |
|---|---|
| A route or service imports the ORM directly for a query | Move the query into the module repository |
| A service imports an adapter file | Go through a container port |
| `import` (value) of the schema barrel just for a type | `import type` the row type |
| A hand-built error response in a route | Throw the taxonomy error |
| `Record<string, ...>` lookups over a closed set in an adapter | Key on the union |

## Review checklist

- [ ] A route schema declares input; the route makes one service call and maps status codes.
- [ ] No route touches the database handle, a repository or an adapter.
- [ ] Every new query names the tenant or owner id in its `where`.
- [ ] A new integration is a port, an adapter in its own folder, a mock, and a wiring line in the composition root.
- [ ] A pure library gets new effects injected and imports no server code.
- [ ] No inward-pointing rule is reversed (platform to modules, adapters to modules, library to server).
- [ ] If nothing above is broken: report no finding and propose no restructuring.

## A separate package with the same rings

A small separate package (a local tool server, a CLI) can use the same rings in miniature: `core/` is the domain (ids, status, resolvers, port types), one application file orchestrates, `<transport>/` and `http/` are the edges, and `main` is the composition root. A tool handler never calls `fetch`: it goes through a port, and the parse of an API answer sits in the outbound adapter. The package imports no code from the server it talks to; it shares contracts only through a published package.
