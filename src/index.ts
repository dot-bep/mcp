import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { shutdown, cleanupPort } from './viewer.ts';
import {
  registerBepTools,
  registerProjectTools,
  registerTeamsTools,
  registerMembersTools,
  registerRolesTools,
  registerSoftwareTools,
  registerObjectivesTools,
  registerBimUsesTools,
  registerActionsTools,
  registerEventsTools,
  registerEffectsTools,
  registerAutomationsTools,
  registerEnvTools,
  registerResolversTools,
  registerRemoteDataTools,
  registerWorkflowsTools,
  registerPhasesTools,
  registerMilestonesTools,
  registerLbsTools,
  registerDisciplinesTools,
  registerExtensionsTools,
  registerAssetTypesTools,
  registerGuidesTools,
  registerStandardsTools,
  registerAnnexesTools,
  registerLodsTools,
  registerLoisTools,
  registerLoinTools,
  registerDeliverablesTools,
  registerVersioningTools,
  registerNotesTools,
  registerFlagsTools,
  registerMemoryTools,
  registerSkillsTools,
  registerNamingConventionTools,
  registerListTool,
  registerTemplatesTools,
  registerInstructionsTools,
  registerWorkflowInstancesTools,
  registerReportTools,
} from './tools/index.ts';

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

await cleanupPort();


// ─── Servidor MCP ─────────────────────────────────────────────────────────────


const server = new McpServer({ name: 'dotbep-mcp', version: '1.0.0' }, {
  instructions: "You MUST use get_instructions before anything else."
});

registerBepTools(server);
registerProjectTools(server);
registerTeamsTools(server);
registerMembersTools(server);
registerRolesTools(server);
registerSoftwareTools(server);
registerObjectivesTools(server);
registerBimUsesTools(server);
registerActionsTools(server);
registerEventsTools(server);
registerEffectsTools(server);
registerAutomationsTools(server);
registerEnvTools(server);
registerResolversTools(server);
registerRemoteDataTools(server);
registerWorkflowsTools(server);
registerPhasesTools(server);
registerMilestonesTools(server);
registerLbsTools(server);
registerDisciplinesTools(server);
registerExtensionsTools(server);
registerAssetTypesTools(server);
registerGuidesTools(server);
registerStandardsTools(server);
registerAnnexesTools(server);
registerLodsTools(server);
registerLoisTools(server);
registerLoinTools(server);
registerDeliverablesTools(server);
registerVersioningTools(server);
registerNotesTools(server);
registerFlagsTools(server);
registerMemoryTools(server);
registerSkillsTools(server);
registerNamingConventionTools(server);
registerListTool(server);
registerTemplatesTools(server);
registerInstructionsTools(server);
registerWorkflowInstancesTools(server);
registerReportTools(server);

// ─── Arranque del transporte ──────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
