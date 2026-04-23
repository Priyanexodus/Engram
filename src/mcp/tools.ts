/**
 * Engram MCP Tools
 *
 * Four tools exposed to any MCP-compatible AI agent:
 * 1. get_module_map — compressed structural overview
 * 2. find_symbol — locate definitions and call sites
 * 3. get_project_memory — read team decisions/conventions
 * 4. add_project_memory — append a decision with attribution
 */

import { z } from 'zod';
import { EngramDatabase } from '../core/database.js';
import { KnowledgeGraph } from '../core/graph.js';
import { ProjectMemory } from '../core/memory.js';
import { ModuleCompressor } from '../core/compression.js';

export interface ToolContext {
  db: EngramDatabase;
  graph: KnowledgeGraph;
  memory: ProjectMemory;
  compressor: ModuleCompressor;
}

/** Input schemas for each tool */
export const toolSchemas = {
  get_module_map: {
    description: 'Get a compressed structural overview of a module or the entire project. Shows file tree, exported symbols, class hierarchies, and key function signatures. Use this to understand the architecture before making changes.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        module: {
          type: 'string',
          description: 'Module name to inspect. Omit for full project overview.',
        },
        compressed: {
          type: 'boolean',
          description: 'If true, use repomix-style compression for deeper detail. Defaults to false (graph-based).',
        },
      },
    },
  },

  find_symbol: {
    description: 'Find any symbol (function, class, type, variable) by name. Returns file location, signature, documentation, and call sites. Supports fuzzy matching. Use this to locate definitions before editing code.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        name: {
          type: 'string',
          description: 'Symbol name to search for (supports partial matching).',
        },
        kind: {
          type: 'string',
          description: 'Filter by symbol kind: function, class, method, interface, type, enum, constant, variable.',
        },
        module: {
          type: 'string',
          description: 'Filter by module name.',
        },
      },
      required: ['name'],
    },
  },

  get_project_memory: {
    description: 'Read all project memory — architectural decisions, coding conventions, module ownership, and team context. This is the team\'s shared knowledge base. Always check this before starting work on a new area.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        category: {
          type: 'string',
          description: 'Filter by category: architecture, decision, convention, module, context, dependency, todo.',
        },
        key: {
          type: 'string',
          description: 'Search for a specific key (partial match).',
        },
      },
    },
  },

  add_project_memory: {
    description: 'Add a new decision, convention, or context entry to the project memory. This will be persisted and shared with all team members\' AI sessions. Always attribute entries.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        category: {
          type: 'string',
          description: 'Category: architecture, decision, convention, module, context, dependency, todo.',
          enum: ['architecture', 'decision', 'convention', 'module', 'context', 'dependency', 'todo'],
        },
        key: {
          type: 'string',
          description: 'Short key/title for the entry (e.g., "auth-strategy", "naming-convention").',
        },
        value: {
          type: 'string',
          description: 'The actual content — what was decided, what convention to follow, etc.',
        },
        author: {
          type: 'string',
          description: 'Who is adding this entry (person or AI session).',
        },
      },
      required: ['category', 'key', 'value'],
    },
  },
};

/** Tool handler implementations */
export function createToolHandlers(ctx: ToolContext) {
  return {
    get_module_map: async (args: { module?: string; compressed?: boolean }) => {
      try {
        let content: string;
        if (args.compressed) {
          content = await ctx.compressor.compress(args.module);
        } else {
          content = ctx.graph.getModuleMap(args.module);
        }
        return { content: [{ type: 'text' as const, text: content }] };
      } catch (error) {
        return { content: [{ type: 'text' as const, text: `Error: ${error}` }], isError: true };
      }
    },

    find_symbol: async (args: { name: string; kind?: string; module?: string }) => {
      try {
        const results = ctx.graph.findSymbol(args.name, {
          kind: args.kind,
          module: args.module,
        });
        const formatted = ctx.graph.formatSymbolResults(results);
        return { content: [{ type: 'text' as const, text: formatted }] };
      } catch (error) {
        return { content: [{ type: 'text' as const, text: `Error: ${error}` }], isError: true };
      }
    },

    get_project_memory: async (args: { category?: string; key?: string }) => {
      try {
        if (args.category || args.key) {
          const entries = ctx.memory.getMemory(args);
          if (entries.length === 0) {
            return { content: [{ type: 'text' as const, text: 'No matching memory entries found.' }] };
          }
          const lines = entries.map(e => `[${e.category}] **${e.key}**: ${e.value}${e.author ? ` _(${e.author})_` : ''}`);
          return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
        }
        const text = ctx.memory.getAllMemoryText();
        return { content: [{ type: 'text' as const, text }] };
      } catch (error) {
        return { content: [{ type: 'text' as const, text: `Error: ${error}` }], isError: true };
      }
    },

    add_project_memory: async (args: { category: string; key: string; value: string; author?: string }) => {
      try {
        ctx.memory.addMemory({
          category: args.category,
          key: args.key,
          value: args.value,
          author: args.author,
          source: 'mcp',
        });

        // Auto-sync to CLAUDE.md
        ctx.memory.saveToClaudeMd();

        return {
          content: [{
            type: 'text' as const,
            text: `✓ Added to project memory:\n[${args.category}] ${args.key}: ${args.value}${args.author ? ` (by ${args.author})` : ''}\n\nCLAUDE.md has been updated.`,
          }],
        };
      } catch (error) {
        return { content: [{ type: 'text' as const, text: `Error: ${error}` }], isError: true };
      }
    },
  };
}
