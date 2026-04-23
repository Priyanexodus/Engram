/**
 * Engram Project Memory
 *
 * Manages team memory (decisions, conventions, context).
 * Syncs between CLAUDE.md files and the SQLite database.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { EngramDatabase, type MemoryRow } from './database.js';

export interface MemoryEntry {
  category: string;
  key: string;
  value: string;
  author?: string;
  source?: string;
  createdAt?: string;
  updatedAt?: string;
}

export class ProjectMemory {
  constructor(
    private db: EngramDatabase,
    private projectDir: string,
  ) {}

  /** Add a memory entry (writes to DB and optionally syncs to CLAUDE.md) */
  addMemory(entry: {
    category: string;
    key: string;
    value: string;
    author?: string;
    source?: string;
  }): void {
    this.db.upsertMemory({
      category: entry.category,
      key: entry.key,
      value: entry.value,
      author: entry.author,
      source: entry.source ?? 'manual',
    });
  }

  /** Get memory entries with optional filters */
  getMemory(opts?: { category?: string; key?: string }): MemoryEntry[] {
    const rows = this.db.getMemory(opts);
    return rows.map(this.rowToEntry);
  }

  /** Get all memory formatted as readable text */
  getAllMemoryText(): string {
    const entries = this.db.getMemory();

    if (entries.length === 0) {
      return 'No project memory entries found. Use `engram memory add` or the MCP tool to add context.';
    }

    const categories = new Map<string, MemoryRow[]>();
    for (const entry of entries) {
      const existing = categories.get(entry.category) ?? [];
      existing.push(entry);
      categories.set(entry.category, existing);
    }

    const lines: string[] = ['# Project Memory', ''];

    const categoryOrder = ['architecture', 'decision', 'convention', 'module', 'context', 'dependency', 'todo'];
    const sortedCategories = [...categories.entries()].sort(
      (a, b) => categoryOrder.indexOf(a[0]) - categoryOrder.indexOf(b[0])
    );

    for (const [category, entries] of sortedCategories) {
      lines.push(`## ${capitalize(category)}`);
      lines.push('');
      for (const entry of entries) {
        const attribution = entry.author ? ` _(${entry.author})_` : '';
        const date = entry.updated_at ? ` [${entry.updated_at.split('T')[0]}]` : '';
        lines.push(`- **${entry.key}**: ${entry.value}${attribution}${date}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  /** Delete a memory entry */
  deleteMemory(category: string, key: string): void {
    this.db.deleteMemory(category, key);
  }

  // ─── CLAUDE.md Sync ────────────────────────────────────────────────

  /** Load entries from CLAUDE.md into the database */
  loadFromClaudeMd(claudeMdPath?: string): number {
    const path = claudeMdPath ?? join(this.projectDir, 'CLAUDE.md');

    if (!existsSync(path)) {
      console.error(`[engram] CLAUDE.md not found at ${path}`);
      return 0;
    }

    const content = readFileSync(path, 'utf-8');
    const entries = this.parseClaudeMd(content);

    let count = 0;
    for (const entry of entries) {
      this.db.upsertMemory({
        category: entry.category,
        key: entry.key,
        value: entry.value,
        author: entry.author,
        source: 'claude_md',
      });
      count++;
    }

    return count;
  }

  /** Write database entries back to CLAUDE.md */
  saveToClaudeMd(claudeMdPath?: string): void {
    const path = claudeMdPath ?? join(this.projectDir, 'CLAUDE.md');
    const content = this.generateClaudeMd();
    writeFileSync(path, content, 'utf-8');
  }

  /** Sync CLAUDE.md ↔ database (bidirectional) */
  sync(claudeMdPath?: string): { imported: number; exported: number } {
    const path = claudeMdPath ?? join(this.projectDir, 'CLAUDE.md');

    // Import from CLAUDE.md first
    const imported = existsSync(path) ? this.loadFromClaudeMd(path) : 0;

    // Export merged result back
    this.saveToClaudeMd(path);
    const exported = this.db.getMemory().length;

    return { imported, exported };
  }

  /** Parse CLAUDE.md content into memory entries */
  private parseClaudeMd(content: string): MemoryEntry[] {
    const entries: MemoryEntry[] = [];
    let currentCategory = 'context';

    const lines = content.split('\n');

    for (const line of lines) {
      // Detect category headers
      const headerMatch = line.match(/^##\s+(.+)/);
      if (headerMatch) {
        currentCategory = this.normalizeCategory(headerMatch[1]);
        continue;
      }

      // Parse bullet entries: - **key**: value (author)
      const entryMatch = line.match(/^[-*]\s+\*\*(.+?)\*\*:\s*(.+?)(?:\s*_\((.+?)\)_)?$/);
      if (entryMatch) {
        entries.push({
          category: currentCategory,
          key: entryMatch[1].trim(),
          value: entryMatch[2].trim(),
          author: entryMatch[3]?.trim(),
        });
        continue;
      }

      // Simple bullet entries: - key: value
      const simpleMatch = line.match(/^[-*]\s+(.+?):\s+(.+)/);
      if (simpleMatch && !line.includes('**')) {
        entries.push({
          category: currentCategory,
          key: simpleMatch[1].trim(),
          value: simpleMatch[2].trim(),
        });
      }
    }

    return entries;
  }

  /** Generate CLAUDE.md content from database */
  private generateClaudeMd(): string {
    const entries = this.db.getMemory();
    const categories = new Map<string, MemoryRow[]>();

    for (const entry of entries) {
      const existing = categories.get(entry.category) ?? [];
      existing.push(entry);
      categories.set(entry.category, existing);
    }

    const lines: string[] = [
      '# Project Context',
      '',
      '> This file is managed by Engram. Manual edits are preserved on sync.',
      '> Run `engram memory sync` to update.',
      '',
    ];

    const categoryOrder = ['architecture', 'decision', 'convention', 'module', 'context', 'dependency', 'todo'];
    const sortedCategories = [...categories.entries()].sort(
      (a, b) => {
        const ai = categoryOrder.indexOf(a[0]);
        const bi = categoryOrder.indexOf(b[0]);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      }
    );

    for (const [category, catEntries] of sortedCategories) {
      lines.push(`## ${capitalize(category)}`);
      lines.push('');
      for (const entry of catEntries) {
        const attribution = entry.author ? ` _(${entry.author})_` : '';
        lines.push(`- **${entry.key}**: ${entry.value}${attribution}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  /** Normalize category name from CLAUDE.md headers */
  private normalizeCategory(header: string): string {
    const lower = header.toLowerCase().trim();
    const mapping: Record<string, string> = {
      'architecture': 'architecture',
      'architectural decisions': 'architecture',
      'decisions': 'decision',
      'decision': 'decision',
      'conventions': 'convention',
      'convention': 'convention',
      'coding conventions': 'convention',
      'modules': 'module',
      'module': 'module',
      'module ownership': 'module',
      'context': 'context',
      'project context': 'context',
      'dependencies': 'dependency',
      'dependency': 'dependency',
      'todos': 'todo',
      'todo': 'todo',
    };
    return mapping[lower] ?? 'context';
  }

  private rowToEntry(row: MemoryRow): MemoryEntry {
    return {
      category: row.category,
      key: row.key,
      value: row.value,
      author: row.author ?? undefined,
      source: row.source,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
