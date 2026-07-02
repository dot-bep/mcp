import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import type { InstanceQuery } from '@dotbep/core'
import { pendingForActorQuery } from '@dotbep/core'
import { platform } from '../platform.ts'
import { getSession, toon } from '../session.ts'

export function registerWorkflowInstancesTools(server: McpServer) {
  server.tool(
    'list_workflow_instances',
    'Returns workflow instances for the open BEP. Use filters to narrow results by workflow, status, tracked asset, or pending actor.',
    {
      workflowId:       z.string().optional().describe('Filter by workflow ID.'),
      status:           z.enum(['active', 'completed', 'cancelled']).optional().describe('Filter by instance status.'),
      trackedAssetId:   z.string().optional().describe('Filter by the ID of the tracked asset. Only matches instances tracking an internal (BEP) asset.'),
      pendingActionFor: z.string().email().optional().describe('Filter instances where this member email has a pending action (responsible, or accountable if no one is responsible) at the current node.'),
    },
    { readOnlyHint: true },
    async ({ workflowId, status, trackedAssetId, pendingActionFor }) => {
      try {
        const { bep, platformId } = getSession()

        const where: InstanceQuery[] = []
        if (workflowId)       where.push({ field: 'workflowId', operator: 'eq', value: workflowId })
        if (status)           where.push({ field: 'status', operator: 'eq', value: status })
        if (trackedAssetId)   where.push({ field: 'trackedAsset.id', operator: 'eq', value: trackedAssetId })
        if (pendingActionFor) where.push(...pendingForActorQuery(bep.data, pendingActionFor))

        const instances = await platform.runtime.listInstances(platformId, where.length ? { where } : undefined)
        return toon({ instances })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )

  server.tool(
    'get_workflow_instance',
    'Returns the full details of a single workflow instance.',
    {
      instanceId: z.string().min(1).describe('ID of the workflow instance to retrieve.'),
    },
    { readOnlyHint: true },
    async ({ instanceId }) => {
      try {
        const { platformId } = getSession()
        const instance = await platform.runtime.getInstance(platformId, instanceId)
        return toon({ instance })
      } catch (e) {
        return toon({ error: (e as Error).message })
      }
    }
  )
}
