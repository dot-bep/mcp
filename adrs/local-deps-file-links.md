# ADR: Local file: references for @dotbep/core and @dotbep/sdk

## Context

The MCP server depends on `@dotbep/core` and `@dotbep/sdk`, both of which live in the same monorepo. During development, changes to core or sdk need to be reflected in the MCP immediately without going through an npm publish cycle.

The MCP uses esbuild with `bundle: true` and no `external` entries, so all dependencies — including core and sdk — are compiled into `dist/index.js` at build time.

## Problem

Using versioned npm references (`^0.2.0`) requires publishing core and sdk to npm before any change is visible in the MCP build. This creates friction: every experimental change to core or sdk demands a publish step, which pollutes the npm registry with intermediate versions and slows down iteration.

## Decision

**`@dotbep/core` and `@dotbep/sdk` are declared as `devDependencies` with `file:` paths:**

```json
"devDependencies": {
  "@dotbep/core": "file:../core/core",
  "@dotbep/sdk": "file:../sdk"
}
```

esbuild resolves these to the local `dist/` of each package at build time. Placing them in `devDependencies` (not `dependencies`) ensures npm does not try to resolve the `file:` paths when a consumer installs the published package.

## Rationale

- **No publish overhead**: changes to core or sdk are available to the MCP after building those packages locally, with no npm publish required.
- **Single source of truth**: the monorepo is the source — npm is only involved at release time.
- **No runtime impact**: because esbuild bundles everything into `dist/index.js`, the `file:` links have no effect on the published artifact. The published MCP bundle is self-contained regardless of how dependencies were resolved during build.

## Consequences

- After changing core or sdk, their `build` script must run before building the MCP — otherwise the MCP picks up stale compiled output.
- `file:` entries in `dependencies` would break installation for external consumers because npm tries to resolve those local paths. Declaring them in `devDependencies` makes npm skip them when installing the published package.
- The bundle remains fully self-contained — core and sdk are compiled into `dist/index.js` at build time regardless of where they're declared in `package.json`.
- This pattern applies only to MCP development. The SDK and core themselves continue to publish to npm for use by external consumers.
