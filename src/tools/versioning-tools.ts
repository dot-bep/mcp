import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import fs from 'node:fs/promises';
import { session, sessionCallbacks, getSession, saveBep, syncToBackend, toon } from '../session.ts';
import { platform, platformAuthor } from '../platform.ts';
import { Bep, History, BEPVersionBase, MemberSchema } from '@dotbep/core';

const compareVersions = History.compareVersions.bind(History);

export function registerVersioningTools(server: McpServer) {
  // ─── Tool: commit ─────────────────────────────────────────────────────────────

  server.tool(
    'commit',
    'Only use it under explicit request from the user. Commits the target to its baseline. target "plan" creates a new version entry; target "reports" or "memories" consolidates the collection baseline without bumping the plan version.',
    {
      target: z.enum(['plan', 'reports', 'memories']),
      type: z.enum(['patch', 'version']).optional().describe('Required when target is "plan". patch = {major}.{minor+1}; version = {major+1}.0 (formal milestone).'),
      description: BEPVersionBase.shape.description.optional().describe('Required when target is "plan".'),
      approvedBy: z.array(MemberSchema.shape.email).optional().describe('Required when target is "plan" and type is "version".'),
      force: z.boolean().optional().describe('Only for target "plan". Commits even without pending plan changes.'),
      confirm: z.literal(true),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ target, type, description, approvedBy, force }) => {
      const { bep } = getSession();
      try {
        if (target === 'reports' || target === 'memories') {
          await bep.history.commit({ target });
          await saveBep();
          await syncToBackend();
          const status = await bep.history.status();
          return toon({ consolidated: target, pending: status.pendingCollections[target] ?? { added: [], removed: [] } });
        }

        if (!type)        return toon({ error: 'type is required when target is "plan"' });
        if (!description) return toon({ error: 'description is required when target is "plan"' });
        if (type === 'version' && (!approvedBy || approvedBy.length === 0))
          return toon({ error: 'approvedBy is required when type is "version"' });

        const params = type === 'patch'
          ? { target: 'plan' as const, type: 'patch' as const, description, author: platformAuthor }
          : { target: 'plan' as const, type: 'version' as const, description, author: platformAuthor, approvedBy: approvedBy! };

        const version = await bep.history.commit(params, force);
        await saveBep();
        await syncToBackend();

        const members = bep.members.list();
        return toon({
          version: version.version,
          date: version.date,
          author: version.author,
          description: version.description,
          ...(type === 'version' ? { approvedBy: approvedBy!.map(email => ({ email, name: members.find(m => m.email === email)?.name ?? null })) } : {}),
        });
      } catch (e) {
        return toon({ error: (e as Error).message });
      }
    }
  );

  // ─── Tool: list_versions ──────────────────────────────────────────────────────

  server.tool(
    'list_versions',
    'Returns the version history with metadata.',
    {},
    { readOnlyHint: true },
    async () => {
      const { bep } = getSession();
      const [current, versions] = await Promise.all([bep.history.current(), bep.history.listResolved()]);
      return toon({ current, versions });
    }
  );

  // ─── Tool: get_version ────────────────────────────────────────────────────────

  server.tool(
    'get_version',
    'Returns the BEP state reconstructed at a specific version. Read-only.',
    {
      version: BEPVersionBase.shape.version,
    },
    { readOnlyHint: true },
    async ({ version }) => {
      const { bep } = getSession();
      const versions = await bep.history.list();
      const exists = versions.find(v => v.version === version);
      if (!exists) {
        return toon({ error: `Version "${version}" does not exist.`, availableVersions: versions.map(v => v.version) });
      }
      const state = await bep.history.get(version);
      return toon({ version, bep: state });
    }
  );

  // ─── Tool: compare_versions ───────────────────────────────────────────────────

  server.tool(
    'compare_versions',
    'Returns the RFC 6902 diff between two BEP versions.',
    {
      from: BEPVersionBase.shape.version,
      to: BEPVersionBase.shape.version,
    },
    { readOnlyHint: true },
    async ({ from, to }) => {
      const { bep } = getSession();
      const versions = await bep.history.list();
      const missingVersions = [from, to].filter(v => !versions.find(cv => cv.version === v));
      if (missingVersions.length > 0) {
        return toon({ error: `Versions not found: ${missingVersions.join(', ')}`, availableVersions: versions.map(v => v.version) });
      }
      const { diff, standards } = await bep.history.compare(from, to);
      return toon({ from, to, jsonOperations: diff.length, diff, standards });
    }
  );

  // ─── Tool: revert_to_version ──────────────────────────────────────────────────

  server.tool(
    'revert_to_version',
    'Only use it under explicit request from the user. Reverts the BEP to a previous version by creating a new history entry. Non-destructive.',
    {
      version: BEPVersionBase.shape.version,
      description: BEPVersionBase.shape.description.optional(),
      confirm: z.literal(true),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ version, description }) => {
      const { bep } = getSession();
      const versions = await bep.history.list();
      const current = await bep.history.current();
      const exists = versions.find(v => v.version === version);
      if (!exists) {
        return toon({ error: `Version "${version}" does not exist.`, availableVersions: versions.map(v => v.version) });
      }
      if (version === current) {
        return toon({ error: `Already on version "${version}". Nothing to revert.` });
      }

      const newVersion = await bep.history.revert(version, {
        type: 'patch',
        description: description ?? `Reverted to v${version}`,
        author: platformAuthor,
      });
      await saveBep();
      await syncToBackend();

      return toon({
        revertedTo: version,
        newVersion: newVersion.version,
        date: newVersion.date,
        description: newVersion.description,
        note: 'History preserved. All previous versions remain reconstructible.',
      });
    }
  );

  // ─── Tool: reset_to_version ───────────────────────────────────────────────────

  server.tool(
    'reset_to_version',
    'Only use it under explicit request from the user. ⚠️ DESTRUCTIVE AND IRREVERSIBLE — Resets the BEP to a previous version and permanently deletes all subsequent history.',
    {
      version: BEPVersionBase.shape.version,
      confirm: z.literal(true),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ version }) => {
      const { bep } = getSession();
      const versions = await bep.history.list();
      const current = await bep.history.current();
      const exists = versions.find(v => v.version === version);
      if (!exists) {
        return toon({ error: `Version "${version}" does not exist.`, availableVersions: versions.map(v => v.version) });
      }
      if (version === current) {
        return toon({ error: `Already on version "${version}". Nothing to reset.` });
      }

      const toRemove = versions.filter(v => compareVersions(v.version, version) > 0);
      await bep.history.reset(version);
      await saveBep();
      await syncToBackend();

      return toon({
        resetTo: version,
        deletedVersions: toRemove.map(v => v.version),
        warning: `${toRemove.length} version(s) permanently deleted.`,
      });
    }
  );

  // ─── Tool: get_bep_status ─────────────────────────────────────────────────────

  server.tool(
    'get_bep_status',
    'Returns uncommitted changes broken down by section since the last commit.',
    {},
    { readOnlyHint: true },
    async () => {
      const { bep } = getSession();
      const current = await bep.history.current();
      const pendingChanges = await bep.history.status();
      return toon({ currentVersion: current, ...pendingChanges });
    }
  );

  // ─── Tool: discard_changes ────────────────────────────────────────────────────

  server.tool(
    'discard_changes',
    'Explicit request only. Reverts uncommitted changes for the given target to the last committed baseline. Irreversible.',
    {
      target: z.enum(['plan', 'reports']).describe('"plan" resets bep.json and standard .md files. "reports" resets reports/index.json and removes pending .md files.'),
      confirm: z.literal(true),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ target }) => {
      const { bep } = getSession();
      try {
        await bep.history.discard({ target });
        await saveBep();
        sessionCallbacks.notifyBrowser();
        return toon({ discarded: true, target });
      } catch (e) {
        return toon({ error: (e as Error).message });
      }
    }
  );

  // ─── Tool: squash_history ─────────────────────────────────────────────────────

  server.tool(
    'squash_history',
    'Only use it under explicit request from the user. ⚠️ DESTRUCTIVE AND IRREVERSIBLE — Collapses the entire history into a new major terminus, deleting all intermediate diffs and snapshots. Use only when the history has no operational value. New version must be in X.0 format and greater than the current version.',
    {
      new_base: BEPVersionBase.shape.version.describe('Resulting terminus version (e.g. "1.0"). Must be greater than the current version.'),
      description: BEPVersionBase.shape.description,
      approvedBy: z.array(MemberSchema.shape.email).min(1),
      confirm: z.literal(true),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ new_base, description, approvedBy }) => {
      const { bep } = getSession();
      const versions = await bep.history.list();
      const squashedVersions = versions.map(v => v.version);
      try {
        const newEntry = await bep.history.squash({ newBase: new_base, author: platformAuthor, description, approvedBy });
        await saveBep();
        await syncToBackend();
        return toon({ newBase: new_base, date: newEntry.date, squashedVersions, note: `${squashedVersions.length} version(s) collapsed into terminus ${new_base}. Intermediate history permanently deleted.` });
      } catch (e) {
        return toon({ error: (e as Error).message });
      }
    }
  );
}
