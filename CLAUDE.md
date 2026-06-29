# @dotbep/mcp

MCP server that exposes the dotbep ecosystem to AI agents. Distributed as a CLI (`dotbep-mcp`) and runs as a subprocess of the MCP client via stdio.

## Running

```
DOTBEP_TOKEN=<token> dotbep-mcp
```

Missing `DOTBEP_TOKEN` causes immediate process exit. Platform URL is read from `DOTBEP_URL` (default: `https://app.dotbep.com/api`).

## Core modules

| File | Role |
|---|---|
| `index.ts` | Creates the `McpServer`, registers all tools, connects to the stdio transport |
| `session.ts` | Mutable global state: `{ bep, path, platformId, readOnly }`. One BEP loaded at a time |
| `platform.ts` | Global `BepClient` instance (@dotbep/sdk). Exports `platform`, `platformAuthor`, `platformUserId` |
| `viewer.ts` | HTTP + WebSocket server on port 9246 for viewing the BEP in a browser |

## Tool pattern

```typescript
// tools/xxx.ts
export function registerXxxTools(server: McpServer) {
  server.tool(
    'manage_xxx',
    'description',
    { /* Zod schema */ },
    { readOnlyHint: false, destructiveHint: false },
    async (params) => {
      const { bep } = getSession();
      const result = bep.xxx.add(params.create);
      if (result.succeeded.length > 0) await saveBep();
      return toon({ created: result });
    }
  );
}
```

- `getSession()` throws if no BEP is open ("No BEP open. Use open_bep first.")
- `saveBep()` writes the working copy to disk (`~/.dotbep/files/{platformId}/project.bep`). Does not sync to backend.
- `syncToBackend()` uploads to the backend; only called on commits.
- `toon(data)` encodes the response in TOON format. Always return this.

## Architecture Decision Records (ADRs)

ADRs document important design decisions. They live in `adrs/` and complement this file.

| File | Decision |
|------|----------|
| [`adrs/no-destructive-tools.md`](adrs/no-destructive-tools.md) | Destructive platform operations (delete BEP, delete template) are not exposed as MCP tools |
| [`adrs/local-deps-file-links.md`](adrs/local-deps-file-links.md) | `@dotbep/core` and `@dotbep/sdk` use `file:` references during development to avoid npm publish cycles |
| [`adrs/reports-immutable-after-save.md`](adrs/reports-immutable-after-save.md) | Published reports are immutable via MCP; no update tool exposed; deletion blocked during active local session |

When working on anything covered by an ADR, update its content to reflect the current state.

## Conventions

- **Tool names**: `manage_xxx` for CRUD, `get_xxx` for single reads, `open/close_bep` for lifecycle.
- **Error response**: `return toon({ error: message })` — never throw exceptions to the client.
- **Bulk CRUD**: `bep.xxx.add/update/remove()` returns `{ succeeded, failed }`. Propagate this in the response.
- **`.describe()` on Zod fields**: this is what the LLM reads. Use it for semantic instructions, not code documentation.
- **Descriptions are for what the schema cannot express.** Do not repeat in the tool description what the schema already makes obvious — required fields, their types, conditional requirements. Only describe intent, constraints, side effects, or when to use the tool. Token waste in descriptions degrades the model's context budget for actual work.
- **Annotations**: `destructiveHint: true` requires the tool to include `confirm: z.literal(true)` in its schema.
- Entity schemas come from `@dotbep/core` — use `.partial()`, `.omit()`, `.extend()` as needed per operation.

## Non-obvious

- A `.bep` file is a ZIP archive. `@dotbep/core` handles serialization; the MCP never touches raw bytes directly except in `viewer.ts`.
- Session is singular: one BEP at a time. `session.readOnly = true` if the user is not the owner.
- The viewer starts with `open_bep`/`create_bep`. If it fails, the BEP remains loaded but can't be previewed in the browser.
- The server's global instruction forces the LLM to call `get_instructions` first. Instructions are hardcoded in `src/tools/instructions.ts`.

## Dependencies

- **`@dotbep/core`**: provides the `Bep` class and all entity schemas. All BEP reads and mutations go through `bep.*` methods — the MCP never manipulates BEP data directly.
- **`@dotbep/sdk`**: provides the connection to the platform — authenticated user, BEP upload/download, and any other remote operations.

## Build and publishing

```bash
npm run build    # esbuild → dist/index.js (ESM bundle + shebang)
npm publish      # prepublishOnly runs the build automatically
```

The bundle is self-contained; no `node_modules` required at the destination.
