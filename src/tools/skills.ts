import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, saveBep, toon } from '../session.ts';

export function registerSkillsTools(server: McpServer) {
  // ─── Tool: manage_skills ─────────────────────────────────────────────────────

  server.tool(
    'manage_skills',
    `Call only on explicit user request. Reads, writes or removes skill files (SKILL.md) within the BEP archive.

Each skill lives at skills/{name}/SKILL.md. Removing a skill also deletes all its resources.`,
    {
      get:    z.array(z.string().min(1)).min(1).optional()
        .describe('Names of skills to read.'),
      set:    z.array(z.object({
        name:    z.string().min(1),
        content: z.string(),
      })).min(1).optional()
        .describe('Skills to create or replace.'),
      remove: z.array(z.string().min(1)).min(1).optional()
        .describe('Names of skills to delete (SKILL.md + all resources).'),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ get, set, remove }) => {
      const { bep } = getSession();
      const result: Record<string, unknown> = {};

      if (get) {
        const contents: Record<string, string | null> = {};
        for (const name of get) contents[name] = await bep.getSkill(name);
        result.got = contents;
      }

      if (remove) {
        remove.forEach(name => bep.removeSkill(name));
        result.removed = remove;
      }

      if (set) {
        for (const { name, content } of set) await bep.setSkill(name, content);
        result.set = set.map(s => s.name);
      }

      if (remove || set) await saveBep();

      return toon(result);
    }
  );

  // ─── Tool: manage_skill_resources ────────────────────────────────────────────

  server.tool(
    'manage_skill_resources',
    `Call only on explicit user request. Reads, writes or removes resource files within a skill (skills/{name}/resources/{filename}).`,
    {
      get:    z.array(z.object({
        skill:    z.string().min(1),
        filename: z.string().min(1),
      })).min(1).optional()
        .describe('Resources to read.'),
      set:    z.array(z.object({
        skill:    z.string().min(1),
        filename: z.string().min(1),
        content:  z.string(),
      })).min(1).optional()
        .describe('Resources to create or replace.'),
      remove: z.array(z.object({
        skill:    z.string().min(1),
        filename: z.string().min(1),
      })).min(1).optional()
        .describe('Resources to delete.'),
    },
    { readOnlyHint: false, destructiveHint: true },
    async ({ get, set, remove }) => {
      const { bep } = getSession();
      const result: Record<string, unknown> = {};

      if (get) {
        const contents: Record<string, string | null> = {};
        for (const { skill, filename } of get) {
          contents[`${skill}/${filename}`] = await bep.getSkillResource(skill, filename);
        }
        result.got = contents;
      }

      if (remove) {
        remove.forEach(({ skill, filename }) => bep.removeSkillResource(skill, filename));
        result.removed = remove;
      }

      if (set) {
        for (const { skill, filename, content } of set) {
          await bep.setSkillResource(skill, filename, content);
        }
        result.set = set.map(s => `${s.skill}/${s.filename}`);
      }

      if (remove || set) await saveBep();

      return toon(result);
    }
  );
}
