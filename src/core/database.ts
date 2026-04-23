/**
 * Engram Database
 *
 * SQLite database wrapper using better-sqlite3.
 * Manages the knowledge graph, project memory, and file index.
 */

import Database from 'better-sqlite3';
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { CREATE_TABLES_SQL, SCHEMA_VERSION, DROP_TABLES_SQL } from './schema.js';

export interface DatabaseOptions {
  /** Path to the project root directory */
  projectDir: string;
  /** Custom database path (overrides default .engram/engram.db) */
  dbPath?: string;
  /** Enable verbose logging */
  verbose?: boolean;
}

export class EngramDatabase {
  private db: Database.Database;
  private readonly dbPath: string;

  constructor(options: DatabaseOptions) {
    const engramDir = join(options.projectDir, '.engram');

    // Ensure .engram directory exists
    if (!existsSync(engramDir)) {
      mkdirSync(engramDir, { recursive: true });
    }

    this.dbPath = options.dbPath ?? join(engramDir, 'engram.db');

    this.db = new Database(this.dbPath, {
      verbose: options.verbose ? (msg) => console.error('[engram:db]', msg) : undefined,
    });

    // Performance optimizations
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('cache_size = -64000'); // 64MB cache

    // Run migrations
    this.runMigrations();
  }

  /** Get the underlying better-sqlite3 database instance */
  getDb(): Database.Database {
    return this.db;
  }

  /** Get the database file path */
  getPath(): string {
    return this.dbPath;
  }

  /** Run a function inside a transaction */
  transaction<T>(fn: () => T): T {
    const runTransaction = this.db.transaction(fn);
    return runTransaction();
  }

  /** Run schema migrations */
  private runMigrations(): void {
    const currentVersion = this.getSchemaVersion();

    if (currentVersion < SCHEMA_VERSION) {
      this.db.exec(CREATE_TABLES_SQL);

      // Record schema version
      this.db.prepare(
        'INSERT OR REPLACE INTO schema_version (version, applied_at) VALUES (?, datetime(\'now\'))'
      ).run(SCHEMA_VERSION);
    }
  }

  /** Get current schema version */
  private getSchemaVersion(): number {
    try {
      const row = this.db.prepare(
        'SELECT version FROM schema_version ORDER BY version DESC LIMIT 1'
      ).get() as { version: number } | undefined;
      return row?.version ?? 0;
    } catch {
      // Table doesn't exist yet
      return 0;
    }
  }

  /** Reset the database (drop all tables and recreate) */
  reset(): void {
    this.db.exec(DROP_TABLES_SQL);
    this.db.exec(CREATE_TABLES_SQL);
    this.db.prepare(
      'INSERT INTO schema_version (version) VALUES (?)'
    ).run(SCHEMA_VERSION);
  }

  // ─── Symbol Operations ─────────────────────────────────────────────

  /** Insert a symbol into the database */
  insertSymbol(symbol: {
    name: string;
    kind: string;
    filePath: string;
    startLine: number;
    endLine: number;
    module?: string;
    signature?: string;
    docComment?: string;
    exported?: boolean;
  }): number {
    const result = this.db.prepare(`
      INSERT INTO symbols (name, kind, file_path, start_line, end_line, module, signature, doc_comment, exported)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      symbol.name,
      symbol.kind,
      symbol.filePath,
      symbol.startLine,
      symbol.endLine,
      symbol.module ?? null,
      symbol.signature ?? null,
      symbol.docComment ?? null,
      symbol.exported ? 1 : 0,
    );
    return Number(result.lastInsertRowid);
  }

  /** Insert multiple symbols in a transaction */
  insertSymbols(symbols: Parameters<EngramDatabase['insertSymbol']>[0][]): number[] {
    const ids: number[] = [];
    this.transaction(() => {
      for (const symbol of symbols) {
        ids.push(this.insertSymbol(symbol));
      }
    });
    return ids;
  }

  /** Find symbols by name (supports LIKE pattern) */
  findSymbolsByName(name: string, opts?: { kind?: string; module?: string }): SymbolRow[] {
    let query = 'SELECT * FROM symbols WHERE name LIKE ?';
    const params: (string | number)[] = [`%${name}%`];

    if (opts?.kind) {
      query += ' AND kind = ?';
      params.push(opts.kind);
    }
    if (opts?.module) {
      query += ' AND module = ?';
      params.push(opts.module);
    }

    query += ' ORDER BY name ASC';

    return this.db.prepare(query).all(...params) as SymbolRow[];
  }

  /** Get all symbols in a file */
  getSymbolsByFile(filePath: string): SymbolRow[] {
    return this.db.prepare(
      'SELECT * FROM symbols WHERE file_path = ? ORDER BY start_line ASC'
    ).all(filePath) as SymbolRow[];
  }

  /** Get all symbols in a module */
  getSymbolsByModule(module: string): SymbolRow[] {
    return this.db.prepare(
      'SELECT * FROM symbols WHERE module = ? ORDER BY file_path, start_line ASC'
    ).all(module) as SymbolRow[];
  }

  /** Delete all symbols for a file (used before re-scanning) */
  deleteSymbolsByFile(filePath: string): void {
    // Delete edges first (foreign key constraints)
    this.db.prepare(
      'DELETE FROM edges WHERE source_id IN (SELECT id FROM symbols WHERE file_path = ?) OR target_id IN (SELECT id FROM symbols WHERE file_path = ?)'
    ).run(filePath, filePath);
    this.db.prepare('DELETE FROM symbols WHERE file_path = ?').run(filePath);
  }

  // ─── Edge Operations ──────────────────────────────────────────────

  /** Insert an edge (relationship) between two symbols */
  insertEdge(edge: {
    sourceId: number;
    targetId: number;
    kind: string;
    filePath?: string;
    line?: number;
  }): number {
    const result = this.db.prepare(`
      INSERT INTO edges (source_id, target_id, kind, file_path, line)
      VALUES (?, ?, ?, ?, ?)
    `).run(edge.sourceId, edge.targetId, edge.kind, edge.filePath ?? null, edge.line ?? null);
    return Number(result.lastInsertRowid);
  }

  /** Get edges originating from a symbol */
  getEdgesFrom(symbolId: number): EdgeRow[] {
    return this.db.prepare(
      'SELECT e.*, s.name as target_name, s.kind as target_kind, s.file_path as target_file FROM edges e JOIN symbols s ON e.target_id = s.id WHERE e.source_id = ?'
    ).all(symbolId) as EdgeRow[];
  }

  /** Get edges pointing to a symbol */
  getEdgesTo(symbolId: number): EdgeRow[] {
    return this.db.prepare(
      'SELECT e.*, s.name as source_name, s.kind as source_kind, s.file_path as source_file FROM edges e JOIN symbols s ON e.source_id = s.id WHERE e.target_id = ?'
    ).all(symbolId) as EdgeRow[];
  }

  // ─── Memory Operations ─────────────────────────────────────────────

  /** Add or update a project memory entry */
  upsertMemory(entry: {
    category: string;
    key: string;
    value: string;
    author?: string;
    source?: string;
  }): void {
    this.db.prepare(`
      INSERT INTO project_memory (category, key, value, author, source)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(category, key) DO UPDATE SET
        value = excluded.value,
        author = excluded.author,
        source = excluded.source,
        updated_at = datetime('now')
    `).run(
      entry.category,
      entry.key,
      entry.value,
      entry.author ?? null,
      entry.source ?? 'manual',
    );
  }

  /** Get memory entries, optionally filtered */
  getMemory(opts?: { category?: string; key?: string }): MemoryRow[] {
    let query = 'SELECT * FROM project_memory WHERE 1=1';
    const params: string[] = [];

    if (opts?.category) {
      query += ' AND category = ?';
      params.push(opts.category);
    }
    if (opts?.key) {
      query += ' AND key LIKE ?';
      params.push(`%${opts.key}%`);
    }

    query += ' ORDER BY category, key ASC';

    return this.db.prepare(query).all(...params) as MemoryRow[];
  }

  /** Delete a memory entry */
  deleteMemory(category: string, key: string): void {
    this.db.prepare(
      'DELETE FROM project_memory WHERE category = ? AND key = ?'
    ).run(category, key);
  }

  // ─── File Index Operations ─────────────────────────────────────────

  /** Update or insert a file in the index */
  upsertFileIndex(file: {
    filePath: string;
    contentHash: string;
    module?: string;
    language?: string;
    sizeBytes?: number;
    symbolCount?: number;
  }): void {
    this.db.prepare(`
      INSERT INTO file_index (file_path, content_hash, module, language, size_bytes, symbol_count, last_scan)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(file_path) DO UPDATE SET
        content_hash = excluded.content_hash,
        module = excluded.module,
        language = excluded.language,
        size_bytes = excluded.size_bytes,
        symbol_count = excluded.symbol_count,
        last_scan = datetime('now')
    `).run(
      file.filePath,
      file.contentHash,
      file.module ?? null,
      file.language ?? null,
      file.sizeBytes ?? null,
      file.symbolCount ?? 0,
    );
  }

  /** Get file index entry by path */
  getFileIndex(filePath: string): FileIndexRow | undefined {
    return this.db.prepare(
      'SELECT * FROM file_index WHERE file_path = ?'
    ).get(filePath) as FileIndexRow | undefined;
  }

  /** Get all files in the index */
  getAllFileIndex(): FileIndexRow[] {
    return this.db.prepare(
      'SELECT * FROM file_index ORDER BY file_path ASC'
    ).all() as FileIndexRow[];
  }

  /** Remove a file from the index */
  deleteFileIndex(filePath: string): void {
    this.db.prepare('DELETE FROM file_index WHERE file_path = ?').run(filePath);
  }

  // ─── Statistics ────────────────────────────────────────────────────

  /** Get database statistics */
  getStats(): DatabaseStats {
    const symbols = this.db.prepare('SELECT COUNT(*) as count FROM symbols').get() as { count: number };
    const edges = this.db.prepare('SELECT COUNT(*) as count FROM edges').get() as { count: number };
    const files = this.db.prepare('SELECT COUNT(*) as count FROM file_index').get() as { count: number };
    const memories = this.db.prepare('SELECT COUNT(*) as count FROM project_memory').get() as { count: number };
    const modules = this.db.prepare('SELECT COUNT(DISTINCT module) as count FROM symbols WHERE module IS NOT NULL').get() as { count: number };
    const lastScan = this.db.prepare('SELECT MAX(last_scan) as last_scan FROM file_index').get() as { last_scan: string | null };

    return {
      symbolCount: symbols.count,
      edgeCount: edges.count,
      fileCount: files.count,
      memoryCount: memories.count,
      moduleCount: modules.count,
      lastScanTime: lastScan.last_scan,
    };
  }

  /** Get list of all modules with their symbol counts */
  getModuleList(): ModuleInfo[] {
    return this.db.prepare(`
      SELECT
        module,
        COUNT(*) as symbol_count,
        COUNT(DISTINCT file_path) as file_count
      FROM symbols
      WHERE module IS NOT NULL
      GROUP BY module
      ORDER BY module ASC
    `).all() as ModuleInfo[];
  }

  /** Close the database connection */
  close(): void {
    this.db.close();
  }
}

// ─── Type Definitions ──────────────────────────────────────────────

export interface SymbolRow {
  id: number;
  name: string;
  kind: string;
  file_path: string;
  start_line: number;
  end_line: number;
  module: string | null;
  signature: string | null;
  doc_comment: string | null;
  exported: number;
  created_at: string;
  updated_at: string;
}

export interface EdgeRow {
  id: number;
  source_id: number;
  target_id: number;
  kind: string;
  file_path: string | null;
  line: number | null;
  created_at: string;
  // Joined fields (may be present depending on query)
  source_name?: string;
  source_kind?: string;
  source_file?: string;
  target_name?: string;
  target_kind?: string;
  target_file?: string;
}

export interface MemoryRow {
  id: number;
  category: string;
  key: string;
  value: string;
  author: string | null;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface FileIndexRow {
  file_path: string;
  content_hash: string;
  module: string | null;
  language: string | null;
  size_bytes: number | null;
  symbol_count: number;
  last_scan: string;
}

export interface DatabaseStats {
  symbolCount: number;
  edgeCount: number;
  fileCount: number;
  memoryCount: number;
  moduleCount: number;
  lastScanTime: string | null;
}

export interface ModuleInfo {
  module: string;
  symbol_count: number;
  file_count: number;
}
