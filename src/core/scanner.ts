/**
 * Engram Scanner
 *
 * Orchestrates file discovery, parsing, and database storage.
 * Supports incremental scanning (only re-parse changed files).
 */

import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { relative, dirname, sep } from 'node:path';
import { glob } from 'glob';
import { EngramDatabase } from './database.js';
import { SymbolParser } from './parser.js';
import { loadConfig, type EngramConfig } from './config.js';

export interface ScanOptions {
  /** Force full rescan (ignore file hashes) */
  full?: boolean;
  /** Only scan a specific module/directory */
  module?: string;
  /** Project root directory */
  projectDir: string;
}

export interface ScanResult {
  filesScanned: number;
  filesSkipped: number;
  symbolsFound: number;
  modulesDetected: string[];
  duration: number;
  parserType: 'tree-sitter' | 'regex-fallback';
}

export class Scanner {
  private db: EngramDatabase;
  private parser: SymbolParser;
  private config: EngramConfig;
  private projectDir: string;

  constructor(db: EngramDatabase, projectDir: string) {
    this.db = db;
    this.parser = new SymbolParser();
    this.projectDir = projectDir;
    this.config = loadConfig(projectDir);
  }

  /** Run a scan of the project */
  async scan(options: ScanOptions): Promise<ScanResult> {
    const start = Date.now();
    await this.parser.init();

    const result: ScanResult = {
      filesScanned: 0,
      filesSkipped: 0,
      symbolsFound: 0,
      modulesDetected: [],
      duration: 0,
      parserType: this.parser.isTreeSitterActive() ? 'tree-sitter' : 'regex-fallback',
    };

    // Discover files
    const files = await this.discoverFiles(options);
    const moduleSet = new Set<string>();

    // Process each file
    for (const filePath of files) {
      const relPath = relative(this.projectDir, filePath);
      const contentHash = this.hashFile(filePath);

      // Check if file needs re-scanning
      if (!options.full) {
        const existing = this.db.getFileIndex(relPath);
        if (existing && existing.content_hash === contentHash) {
          result.filesSkipped++;
          continue;
        }
      }

      try {
        const content = readFileSync(filePath, 'utf-8');
        const symbols = await this.parser.parseFile(filePath, content);
        const moduleName = this.detectModule(relPath);

        // Clear old data for this file
        this.db.deleteSymbolsByFile(relPath);

        // Insert new symbols
        this.db.transaction(() => {
          for (const symbol of symbols) {
            this.db.insertSymbol({
              name: symbol.name,
              kind: symbol.kind,
              filePath: relPath,
              startLine: symbol.startLine,
              endLine: symbol.endLine,
              module: moduleName,
              signature: symbol.signature,
              docComment: symbol.docComment,
              exported: symbol.exported,
            });

            // Insert child symbols (methods, properties)
            if (symbol.children) {
              for (const child of symbol.children) {
                this.db.insertSymbol({
                  name: child.name,
                  kind: child.kind,
                  filePath: relPath,
                  startLine: child.startLine,
                  endLine: child.endLine,
                  module: moduleName,
                  signature: child.signature,
                  docComment: child.docComment,
                  exported: false,
                });
              }
            }
          }

          // Update file index
          const language = this.parser.detectLanguage(filePath);
          const stat = statSync(filePath);
          this.db.upsertFileIndex({
            filePath: relPath,
            contentHash,
            module: moduleName,
            language: language ?? undefined,
            sizeBytes: stat.size,
            symbolCount: symbols.length,
          });
        });

        if (moduleName) moduleSet.add(moduleName);
        result.filesScanned++;
        result.symbolsFound += symbols.length;
      } catch (error) {
        console.error(`[engram] Error scanning ${relPath}: ${error}`);
      }
    }

    result.modulesDetected = Array.from(moduleSet).sort();
    result.duration = Date.now() - start;
    return result;
  }

  /** Discover files to scan */
  private async discoverFiles(options: ScanOptions): Promise<string[]> {
    const patterns = ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx', '**/*.mjs', '**/*.cjs', '**/*.py'];
    const ignore = [
      '**/node_modules/**', '**/dist/**', '**/build/**', '**/.git/**',
      '**/.engram/**', '**/coverage/**', '**/__pycache__/**', '**/venv/**',
      '**/.venv/**', '**/env/**', '*.d.ts', '*.min.js', '*.bundle.js',
      ...this.config.ignore,
    ];

    const cwd = options.module
      ? `${this.projectDir}/${options.module}`
      : this.projectDir;

    return glob(patterns, { cwd, absolute: true, ignore, nodir: true });
  }

  /** Detect module from file path based on config or directory structure */
  private detectModule(relPath: string): string | undefined {
    // Check config-defined modules first
    for (const mod of this.config.modules) {
      if (relPath.startsWith(mod.path)) return mod.name;
    }
    // Fall back to top-level directory
    const parts = relPath.split(sep);
    return parts.length > 1 ? parts[0] : undefined;
  }

  /** Hash file contents for change detection */
  private hashFile(filePath: string): string {
    const content = readFileSync(filePath);
    return createHash('sha256').update(content).digest('hex').substring(0, 16);
  }
}
