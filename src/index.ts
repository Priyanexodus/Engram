/**
 * Engram — Public API
 *
 * Persistent, shared, AI-readable context layer for your codebase.
 */

// Core modules
export { EngramDatabase } from './core/database.js';
export type {
  SymbolRow,
  EdgeRow,
  MemoryRow,
  FileIndexRow,
  DatabaseStats,
  ModuleInfo,
  DatabaseOptions,
} from './core/database.js';

export { SymbolParser } from './core/parser.js';
export type {
  ParsedSymbol,
  SymbolKind,
  SupportedLanguage,
} from './core/parser.js';

export { KnowledgeGraph } from './core/graph.js';
export type {
  ModuleMap,
  FileOverview,
  SymbolOverview,
  SymbolSearchResult,
} from './core/graph.js';

export { ProjectMemory } from './core/memory.js';
export type { MemoryEntry } from './core/memory.js';

export { ModuleCompressor } from './core/compression.js';

export { Scanner } from './core/scanner.js';
export type { ScanOptions, ScanResult } from './core/scanner.js';

export { loadConfig, saveConfig } from './core/config.js';
export type { EngramConfig, ModuleConfig } from './core/config.js';

// MCP
export { startMcpServer } from './mcp/server.js';

// Templates
export { getTemplate, listTemplates } from './templates/index.js';
export type { ProjectTemplate } from './templates/index.js';

// CLI
export { createCli } from './cli/index.js';
