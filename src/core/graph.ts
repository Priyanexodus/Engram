/**
 * Engram Knowledge Graph
 *
 * High-level query interface for the symbol database.
 * Provides module maps, symbol search, and relationship queries.
 */

import { EngramDatabase, type SymbolRow, type ModuleInfo } from './database.js';

export interface ModuleMap {
  module: string;
  fileCount: number;
  symbolCount: number;
  files: FileOverview[];
}

export interface FileOverview {
  path: string;
  symbols: SymbolOverview[];
}

export interface SymbolOverview {
  name: string;
  kind: string;
  signature: string;
  exported: boolean;
  line: number;
}

export interface SymbolSearchResult {
  symbol: SymbolRow;
  calledBy: Array<{ name: string; kind: string; file: string; line: number }>;
  calls: Array<{ name: string; kind: string; file: string; line: number }>;
}

export class KnowledgeGraph {
  constructor(private db: EngramDatabase) {}

  /** Get a compressed structural overview of a module or entire project */
  getModuleMap(moduleName?: string): string {
    if (moduleName) {
      return this.buildModuleMap(moduleName);
    }
    // Return overview of all modules
    const modules = this.db.getModuleList();
    const lines: string[] = ['# Project Module Map', ''];

    if (modules.length === 0) {
      lines.push('No modules detected. Run `engram scan` to index your codebase.');
      return lines.join('\n');
    }

    for (const mod of modules) {
      lines.push(`## ${mod.module}`);
      lines.push(`  Files: ${mod.file_count} | Symbols: ${mod.symbol_count}`);
      lines.push('');

      // Get exported symbols for each module
      const symbols = this.db.getSymbolsByModule(mod.module);
      const exported = symbols.filter(s => s.exported && s.kind !== 'import');

      if (exported.length > 0) {
        lines.push('  Exports:');
        for (const sym of exported.slice(0, 20)) {
          const sig = sym.signature ? ` — ${sym.signature}` : '';
          lines.push(`    ${sym.kind} ${sym.name}${sig} (${sym.file_path}:${sym.start_line})`);
        }
        if (exported.length > 20) {
          lines.push(`    ... and ${exported.length - 20} more exports`);
        }
        lines.push('');
      }
    }

    return lines.join('\n');
  }

  /** Build detailed module map for a specific module */
  private buildModuleMap(moduleName: string): string {
    const symbols = this.db.getSymbolsByModule(moduleName);
    const lines: string[] = [`# Module: ${moduleName}`, ''];

    if (symbols.length === 0) {
      lines.push(`No symbols found for module "${moduleName}".`);
      const available = this.db.getModuleList().map(m => m.module);
      if (available.length > 0) {
        lines.push(`Available modules: ${available.join(', ')}`);
      }
      return lines.join('\n');
    }

    // Group by file
    const fileMap = new Map<string, SymbolRow[]>();
    for (const sym of symbols) {
      const existing = fileMap.get(sym.file_path) ?? [];
      existing.push(sym);
      fileMap.set(sym.file_path, existing);
    }

    lines.push(`Files: ${fileMap.size} | Total symbols: ${symbols.length}`);
    lines.push('');

    for (const [filePath, fileSymbols] of fileMap) {
      lines.push(`## ${filePath}`);

      // Group by kind
      const classes = fileSymbols.filter(s => s.kind === 'class');
      const functions = fileSymbols.filter(s => s.kind === 'function');
      const interfaces = fileSymbols.filter(s => s.kind === 'interface');
      const types = fileSymbols.filter(s => s.kind === 'type');
      const enums = fileSymbols.filter(s => s.kind === 'enum');
      const constants = fileSymbols.filter(s => s.kind === 'constant' || s.kind === 'variable');

      for (const cls of classes) {
        const exp = cls.exported ? 'export ' : '';
        lines.push(`  ${exp}class ${cls.name} (L${cls.start_line}-${cls.end_line})`);
        if (cls.signature) lines.push(`    ${cls.signature}`);
        // Find methods belonging to this class
        const methods = fileSymbols.filter(
          s => s.kind === 'method' && s.start_line > cls.start_line && s.end_line <= cls.end_line
        );
        for (const m of methods) {
          lines.push(`    .${m.name}() (L${m.start_line})`);
        }
      }

      for (const fn of functions) {
        const exp = fn.exported ? 'export ' : '';
        lines.push(`  ${exp}function ${fn.name} (L${fn.start_line}-${fn.end_line})`);
        if (fn.signature) lines.push(`    ${fn.signature}`);
      }

      for (const iface of interfaces) {
        lines.push(`  export interface ${iface.name} (L${iface.start_line})`);
      }

      for (const t of types) {
        lines.push(`  export type ${t.name} (L${t.start_line})`);
      }

      for (const e of enums) {
        lines.push(`  export enum ${e.name} (L${e.start_line})`);
      }

      if (constants.length > 0) {
        lines.push(`  Constants: ${constants.map(c => c.name).join(', ')}`);
      }

      lines.push('');
    }

    return lines.join('\n');
  }

  /** Find symbols by name with optional filters */
  findSymbol(name: string, opts?: { kind?: string; module?: string }): SymbolSearchResult[] {
    const symbols = this.db.findSymbolsByName(name, opts);

    return symbols
      .filter(s => s.kind !== 'import')
      .map(symbol => {
        const edgesOut = this.db.getEdgesFrom(symbol.id);
        const edgesIn = this.db.getEdgesTo(symbol.id);

        return {
          symbol,
          calls: edgesOut.map(e => ({
            name: e.target_name ?? 'unknown',
            kind: e.target_kind ?? 'unknown',
            file: e.target_file ?? e.file_path ?? '',
            line: e.line ?? 0,
          })),
          calledBy: edgesIn.map(e => ({
            name: e.source_name ?? 'unknown',
            kind: e.source_kind ?? 'unknown',
            file: e.source_file ?? e.file_path ?? '',
            line: e.line ?? 0,
          })),
        };
      });
  }

  /** Format symbol search results as readable text */
  formatSymbolResults(results: SymbolSearchResult[]): string {
    if (results.length === 0) return 'No symbols found.';

    const lines: string[] = [];

    for (const { symbol, calls, calledBy } of results) {
      const exp = symbol.exported ? 'exported ' : '';
      lines.push(`## ${exp}${symbol.kind} ${symbol.name}`);
      lines.push(`  File: ${symbol.file_path}:${symbol.start_line}-${symbol.end_line}`);
      if (symbol.module) lines.push(`  Module: ${symbol.module}`);
      if (symbol.signature) lines.push(`  Signature: ${symbol.signature}`);
      if (symbol.doc_comment) {
        lines.push(`  Documentation:`);
        for (const docLine of symbol.doc_comment.split('\n').slice(0, 5)) {
          lines.push(`    ${docLine}`);
        }
      }

      if (calledBy.length > 0) {
        lines.push(`  Referenced by:`);
        for (const ref of calledBy.slice(0, 10)) {
          lines.push(`    ${ref.kind} ${ref.name} (${ref.file}:${ref.line})`);
        }
      }

      if (calls.length > 0) {
        lines.push(`  References:`);
        for (const ref of calls.slice(0, 10)) {
          lines.push(`    ${ref.kind} ${ref.name} (${ref.file}:${ref.line})`);
        }
      }

      lines.push('');
    }

    return lines.join('\n');
  }

  /** Get database statistics */
  getStats() {
    return this.db.getStats();
  }

  /** Get list of all modules */
  getModuleList(): ModuleInfo[] {
    return this.db.getModuleList();
  }
}
