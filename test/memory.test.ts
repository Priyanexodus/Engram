/**
 * Tests for ProjectMemory
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EngramDatabase } from '../src/core/database.js';
import { ProjectMemory } from '../src/core/memory.js';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('ProjectMemory', () => {
  let db: EngramDatabase;
  let memory: ProjectMemory;
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'engram-mem-'));
    db = new EngramDatabase({ projectDir: tempDir });
    memory = new ProjectMemory(db, tempDir);
  });

  afterEach(() => {
    db.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  describe('addMemory', () => {
    it('should add and retrieve entries', () => {
      memory.addMemory({
        category: 'decision',
        key: 'auth',
        value: 'Use JWT tokens',
        author: 'Alice',
      });

      const entries = memory.getMemory({ category: 'decision' });
      expect(entries).toHaveLength(1);
      expect(entries[0].key).toBe('auth');
      expect(entries[0].value).toBe('Use JWT tokens');
    });
  });

  describe('getAllMemoryText', () => {
    it('should format all entries as readable text', () => {
      memory.addMemory({ category: 'architecture', key: 'frontend', value: 'React with Next.js' });
      memory.addMemory({ category: 'convention', key: 'naming', value: 'camelCase for variables' });

      const text = memory.getAllMemoryText();
      expect(text).toContain('Architecture');
      expect(text).toContain('React with Next.js');
      expect(text).toContain('Convention');
      expect(text).toContain('camelCase');
    });

    it('should return placeholder when empty', () => {
      const text = memory.getAllMemoryText();
      expect(text).toContain('No project memory');
    });
  });

  describe('CLAUDE.md sync', () => {
    it('should save entries to CLAUDE.md', () => {
      memory.addMemory({ category: 'decision', key: 'db', value: 'PostgreSQL', author: 'Bob' });
      memory.saveToClaudeMd();

      const claudeMdPath = join(tempDir, 'CLAUDE.md');
      expect(existsSync(claudeMdPath)).toBe(true);

      const content = readFileSync(claudeMdPath, 'utf-8');
      expect(content).toContain('PostgreSQL');
      expect(content).toContain('Bob');
    });

    it('should load entries from CLAUDE.md', () => {
      const claudeMd = `# Project Context

## Decisions

- **database**: Use SQLite _(Alice)_
- **api-style**: RESTful endpoints

## Conventions

- **naming**: camelCase for JavaScript
`;
      writeFileSync(join(tempDir, 'CLAUDE.md'), claudeMd, 'utf-8');

      const count = memory.loadFromClaudeMd();
      expect(count).toBeGreaterThanOrEqual(3);

      const decisions = memory.getMemory({ category: 'decision' });
      expect(decisions.length).toBeGreaterThanOrEqual(1);
    });

    it('should sync bidirectionally', () => {
      // Add to DB
      memory.addMemory({ category: 'decision', key: 'from-db', value: 'DB entry' });

      // Write CLAUDE.md with different entry
      writeFileSync(
        join(tempDir, 'CLAUDE.md'),
        '# Project Context\n\n## Decisions\n\n- **from-file**: File entry\n',
        'utf-8'
      );

      const result = memory.sync();
      expect(result.imported).toBeGreaterThanOrEqual(1);
      expect(result.exported).toBeGreaterThanOrEqual(2);
    });
  });
});
