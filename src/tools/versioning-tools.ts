import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import fs from 'node:fs/promises';
import { session, sessionCallbacks, getSession, saveBep, syncToBackend, toon } from '../session.ts';
import { platform, platformAuthor } from '../platform.ts';
import { Bep, History, BEPVersionBase, MemberSchema } from '@dotbep/core';

const compareVersions = History.compareVersions.bind(History);

export function registerVersioningTools(server: McpServer) {
  // ─── Tool: commit_patch ───────────────────────────────────────────────────────

  server.tool(
    'commit_minor_version',
    'Only use it under explicit request from the user. Records an incremental checkpoint {major}.{minor+1} for in-progress work. Not a formal milestone — no approval required.',
    {
      description: BEPVersionBase.shape.description,
      force: z.boolean().optional().describe('Use only when explicitly requested. Creates the patch even if there are no differences from the previous commit.'),
      confirm: z.literal(true),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ description, force }) => {
      const { bep } = getSession();
      try {
        const version = await bep.history.commit({ type: 'patch', description, author: platformAuthor }, force);
        await saveBep();
        await syncToBackend();
        return toon({ version: version.version, date: version.date, author: version.author, description: version.description });
      } catch (e) {
        return toon({ error: (e as Error).message });
      }
    }
  );

  // ─── Tool: commit_version ─────────────────────────────────────────────────────

  server.tool(
    'commit_major_version',
    'Only use it under explicit request from the user. Seals the BEP as a formal milestone {major+1}.0, approved and ready to communicate. Requires at least one approver.',
    {
      description: BEPVersionBase.shape.description,
      approvedBy: z.array(MemberSchema.shape.email).min(1),
      confirm: z.literal(true),
    },
    { readOnlyHint: false, destructiveHint: false },
    async ({ description, approvedBy }) => {
      const { bep } = getSession();
      try {
        const version = await bep.history.commit({ type: 'version', description, author: platformAuthor, approvedBy });
        await saveBep();
        await syncToBackend();
        const members = bep.members.list();
        return toon({ version: version.version, date: version.date, author: version.author, description: version.description, approvedBy: approvedBy.map(email => ({ email, name: members.find(m => m.email === email)?.name ?? null })) });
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
    'Explicit request only. Discards all local uncommitted changes by downloading the last committed state from the platform. Irreversible.',
    {},
    { readOnlyHint: false, destructiveHint: true },
    async () => {
      const { platformId, path } = getSession();
      try {
        const downloaded = await platform.beps.download(platformId);
        const bep        = await Bep.open(downloaded);
        const bytes      = await bep.save();
        await fs.writeFile(path, bytes);
        session.bep = bep;
        sessionCallbacks.notifyBrowser();
        const version = await bep.history.current();
        return toon({ discarded: true, restoredTo: version });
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
