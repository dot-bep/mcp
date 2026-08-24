import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getSession, toon } from '../session.ts';

const ENTITY_NAMES = [
  'teams', 'members', 'roles', 'phases', 'milestones',
  'disciplines', 'extensions', 'assetTypes', 'softwares',
  'lods', 'lois', 'objectives', 'actions', 'events', 'effects', 'automations', 'bimUses', 'workflows',
  'guides', 'annexes', 'standards', 'lbsNodes', 'loin',
  'deliverables', 'notes', 'flags', 'env',
  'resolvers', 'remoteData',
  'informationDomains', 'referenceData',
  'namingConvention',
  'reports', 'memories',
] as const;

export function registerListTool(server: McpServer) {
  server.tool(
    'read',
    'Returns raw data for one or more entities. References are returned as IDs — if you need to resolve one, call again with that entity. Only request what you actually need.',
    {
      entities: z.array(z.enum(ENTITY_NAMES)).min(1),
    },
    { readOnlyHint: true },
    async ({ entities }) => {
      const { bep } = getSession();
      const result: Record<string, unknown> = {};

      for (const entity of entities) {
        switch (entity) {
          case 'teams':              result.teams              = bep.teams.list();              break;
          case 'members':            result.members            = bep.members.list();            break;
          case 'roles':              result.roles              = bep.roles.list();              break;
          case 'phases':             result.phases             = bep.phases.list();             break;
          case 'milestones':         result.milestones         = bep.milestones.list();         break;
          case 'disciplines':        result.disciplines        = bep.disciplines.list();        break;
          case 'extensions':         result.extensions         = bep.extensions.list();         break;
          case 'assetTypes':         result.assetTypes         = bep.assetTypes.list();         break;
          case 'softwares':          result.softwares          = bep.softwares.list();          break;
          case 'lods':               result.lods               = bep.lods.list();               break;
          case 'lois':               result.lois               = bep.lois.list();               break;
          case 'objectives':         result.objectives         = bep.objectives.list();         break;
          case 'actions':            result.actions            = bep.actions.list();            break;
          case 'events':             result.events             = bep.events.list();             break;
          case 'effects':            result.effects            = bep.effects.list();            break;
          case 'automations':        result.automations         = bep.automations.list();        break;
          case 'bimUses':            result.bimUses            = bep.bimUses.list();            break;
          case 'workflows':          result.workflows          = bep.workflows.list();          break;
          case 'guides':             result.guides             = bep.guides.list();             break;
          case 'annexes':            result.annexes            = bep.annexes.list();            break;
          case 'standards':          result.standards          = bep.standards.list();          break;
          case 'lbsNodes':           result.lbsNodes           = bep.lbsNodes.list();           break;
          case 'loin':               result.loin               = bep.loin.list();               break;
          case 'deliverables':       result.deliverables       = bep.deliverables.list();       break;
          case 'notes':              result.notes              = bep.notes.list();              break;
          case 'flags':              result.flags              = bep.flags.list();              break;
          case 'env':                result.env                = bep.env.list();                break;
          case 'resolvers':          result.resolvers          = bep.resolvers.list();          break;
          case 'remoteData':         result.remoteData         = bep.remoteData.list();         break;
          case 'informationDomains': result.informationDomains = bep.informationDomains.list(); break;
          case 'referenceData':      result.referenceData      = bep.referenceData.list();      break;
          case 'namingConvention':   result.namingConvention   = bep.getNamingConvention() ?? null; break;
          case 'reports':            result.reports            = bep.reports.list();            break;
          case 'memories':           result.memories           = bep.memories.list();           break;
        }
      }

      return toon(result);
    }
  );
}
