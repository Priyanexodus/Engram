#!/usr/bin/env node

/**
 * Engram MCP Server
 *
 * Standalone MCP server that exposes the Engram knowledge graph
 * and project memory to any MCP-compatible AI tool.
 *
 * Usage in Claude Code config:
 *   "mcpServers": {
 *     "engram": {
 *       "command": "npx",
 *       "args": ["engram", "serve"]
 *     }
 *   }
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { resolve } from 'node:path';
import { EngramDatabase } from '../core/database.js';
import { KnowledgeGraph } from '../core/graph.js';
import { ProjectMemory } from '../core/memory.js';
import { ModuleCompressor } from '../core/compression.js';
import { toolSchemas, createToolHandlers, type ToolContext } from './tools.js';

/** Start the MCP server */
export async function startMcpServer(projectDir?: string): Promise<void> {
  const dir = resolve(projectDir ?? process.cwd());

  // Initialize core components
  const db = new EngramDatabase({ projectDir: dir });
  const graph = new KnowledgeGraph(db);
  const memory = new ProjectMemory(db, dir);
  const compressor = new ModuleCompressor(graph, dir);

  const ctx: ToolContext = { db, graph, memory, compressor };
  const handlers = createToolHandlers(ctx);

  // Create MCP server
  const server = new Server(
    {
      name: 'engram',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // Register tool list handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: Object.entries(toolSchemas).map(([name, schema]) => ({
        name,
        description: schema.description,
        inputSchema: schema.inputSchema,
      })),
    };
  });

  // Register tool call handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const handler = handlers[name as keyof typeof handlers];

    if (!handler) {
      return {
        content: [{ type: 'text', text: `Unknown tool: ${name}` }],
        isError: true,
      };
    }

    return handler(args as any);
  });

  // Connect via stdio
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Log to stderr (stdout is reserved for MCP protocol)
  console.error('[engram] MCP server started');
  console.error(`[engram] Project: ${dir}`);
  console.error(`[engram] Database: ${db.getPath()}`);

  const stats = db.getStats();
  console.error(`[engram] Index: ${stats.symbolCount} symbols, ${stats.fileCount} files, ${stats.moduleCount} modules`);

  // Cleanup on exit
  process.on('SIGINT', () => {
    db.close();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    db.close();
    process.exit(0);
  });
}

// Auto-start when run directly
const isDirectRun = process.argv[1]?.includes('mcp/server') || process.argv[1]?.includes('mcp\\server');
if (isDirectRun) {
  startMcpServer().catch((error) => {
    console.error('[engram] Fatal error:', error);
    process.exit(1);
  });
}
