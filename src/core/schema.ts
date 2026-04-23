/**
 * Engram Database Schema
 *
 * Defines the SQLite schema for the knowledge graph:
 * - symbols: parsed code symbols (functions, classes, etc.)
 * - edges: relationships between symbols
 * - project_memory: team decisions, conventions, context
 * - file_index: tracks scanned files for incremental updates
 */

export const SCHEMA_VERSION = 1;

export const CREATE_TABLES_SQL = `
-- Schema version tracking
CREATE TABLE IF NOT EXISTS schema_version (
  version     INTEGER PRIMARY KEY,
  applied_at  TEXT DEFAULT (datetime('now'))
);

-- Symbols: functions, classes, variables, imports, exports
CREATE TABLE IF NOT EXISTS symbols (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK(kind IN (
    'function', 'class', 'method', 'variable', 'import', 'export',
    'interface', 'type', 'enum', 'constant', 'property', 'decorator'
  )),
  file_path   TEXT NOT NULL,
  start_line  INTEGER NOT NULL,
  end_line    INTEGER NOT NULL,
  module      TEXT,
  signature   TEXT,
  doc_comment TEXT,
  exported    INTEGER DEFAULT 0,
  created_at  TEXT DEFAULT (datetime('now')),
  updated_at  TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_symbols_name ON symbols(name);
CREATE INDEX IF NOT EXISTS idx_symbols_file ON symbols(file_path);
CREATE INDEX IF NOT EXISTS idx_symbols_module ON symbols(module);
CREATE INDEX IF NOT EXISTS idx_symbols_kind ON symbols(kind);

-- Edges: relationships between symbols
CREATE TABLE IF NOT EXISTS edges (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id   INTEGER NOT NULL REFERENCES symbols(id) ON DELETE CASCADE,
  target_id   INTEGER NOT NULL REFERENCES symbols(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK(kind IN (
    'calls', 'imports', 'extends', 'implements', 'uses', 'decorates', 'returns'
  )),
  file_path   TEXT,
  line        INTEGER,
  created_at  TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_edges_source ON edges(source_id);
CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(target_id);
CREATE INDEX IF NOT EXISTS idx_edges_kind ON edges(kind);

-- Project memory: decisions, conventions, context
CREATE TABLE IF NOT EXISTS project_memory (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category    TEXT NOT NULL CHECK(category IN (
    'decision', 'convention', 'context', 'architecture', 'module', 'dependency', 'todo'
  )),
  key         TEXT NOT NULL,
  value       TEXT NOT NULL,
  author      TEXT,
  source      TEXT DEFAULT 'manual' CHECK(source IN ('cli', 'mcp', 'claude_md', 'manual')),
  created_at  TEXT DEFAULT (datetime('now')),
  updated_at  TEXT DEFAULT (datetime('now')),
  UNIQUE(category, key)
);

CREATE INDEX IF NOT EXISTS idx_memory_category ON project_memory(category);
CREATE INDEX IF NOT EXISTS idx_memory_key ON project_memory(key);

-- File index: track which files have been scanned
CREATE TABLE IF NOT EXISTS file_index (
  file_path   TEXT PRIMARY KEY,
  content_hash TEXT NOT NULL,
  module      TEXT,
  language    TEXT,
  size_bytes  INTEGER,
  symbol_count INTEGER DEFAULT 0,
  last_scan   TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_file_module ON file_index(module);
`;

export const DROP_TABLES_SQL = `
DROP TABLE IF EXISTS edges;
DROP TABLE IF EXISTS symbols;
DROP TABLE IF EXISTS project_memory;
DROP TABLE IF EXISTS file_index;
DROP TABLE IF EXISTS schema_version;
`;
