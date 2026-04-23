/**
 * Tests for EngramDatabase
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EngramDatabase } from '../src/core/database.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('EngramDatabase', () => {
  let db: EngramDatabase;
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'engram-test-'));
    db = new EngramDatabase({ projectDir: tempDir });
  });

  afterEach(() => {
    db.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  describe('initialization', () => {
    it('should create the database file', () => {
      const { existsSync } = require('node:fs');
      expect(existsSync(db.getPath())).toBe(true);
    });

    it('should create .engram directory', () => {
      const { existsSync } = require('node:fs');
      expect(existsSync(join(tempDir, '.engram'))).toBe(true);
    });
  });

  describe('symbols', () => {
    it('should insert and retrieve a symbol', () => {
      const id = db.insertSymbol({
        name: 'myFunction',
        kind: 'function',
        filePath: 'src/index.ts',
        startLine: 1,
        endLine: 10,
        module: 'src',
        signature: 'function myFunction(): void',
        exported: true,
      });

      expect(id).toBeGreaterThan(0);

      const results = db.findSymbolsByName('myFunction');
      expect(results).toHaveLength(1);
      expect(results[0].name).toBe('myFunction');
      expect(results[0].kind).toBe('function');
      expect(results[0].exported).toBe(1);
    });

    it('should find symbols by partial name', () => {
      db.insertSymbol({
        name: 'getUserById',
        kind: 'function',
        filePath: 'src/users.ts',
        startLine: 1,
        endLine: 5,
        exported: true,
      });

      db.insertSymbol({
        name: 'getPostById',
        kind: 'function',
        filePath: 'src/posts.ts',
        startLine: 1,
        endLine: 5,
        exported: true,
      });

      const results = db.findSymbolsByName('ById');
      expect(results).toHaveLength(2);
    });

    it('should filter by kind', () => {
      db.insertSymbol({ name: 'User', kind: 'class', filePath: 'a.ts', startLine: 1, endLine: 10 });
      db.insertSymbol({ name: 'User', kind: 'interface', filePath: 'b.ts', startLine: 1, endLine: 5 });

      const classes = db.findSymbolsByName('User', { kind: 'class' });
      expect(classes).toHaveLength(1);
      expect(classes[0].kind).toBe('class');
    });

    it('should get symbols by module', () => {
      db.insertSymbol({ name: 'a', kind: 'function', filePath: 'src/a.ts', startLine: 1, endLine: 5, module: 'src' });
      db.insertSymbol({ name: 'b', kind: 'function', filePath: 'lib/b.ts', startLine: 1, endLine: 5, module: 'lib' });

      const srcSymbols = db.getSymbolsByModule('src');
      expect(srcSymbols).toHaveLength(1);
      expect(srcSymbols[0].name).toBe('a');
    });

    it('should delete symbols by file', () => {
      db.insertSymbol({ name: 'x', kind: 'function', filePath: 'test.ts', startLine: 1, endLine: 5 });
      db.insertSymbol({ name: 'y', kind: 'function', filePath: 'test.ts', startLine: 6, endLine: 10 });

      db.deleteSymbolsByFile('test.ts');
      const results = db.getSymbolsByFile('test.ts');
      expect(results).toHaveLength(0);
    });
  });

  describe('memory', () => {
    it('should upsert and retrieve memory entries', () => {
      db.upsertMemory({
        category: 'decision',
        key: 'auth-strategy',
        value: 'Use JWT with refresh tokens',
        author: 'Alice',
        source: 'cli',
      });

      const entries = db.getMemory({ category: 'decision' });
      expect(entries).toHaveLength(1);
      expect(entries[0].key).toBe('auth-strategy');
      expect(entries[0].value).toBe('Use JWT with refresh tokens');
      expect(entries[0].author).toBe('Alice');
    });

    it('should update on conflict', () => {
      db.upsertMemory({ category: 'decision', key: 'db', value: 'PostgreSQL', source: 'cli' });
      db.upsertMemory({ category: 'decision', key: 'db', value: 'SQLite', source: 'mcp' });

      const entries = db.getMemory({ category: 'decision', key: 'db' });
      expect(entries).toHaveLength(1);
      expect(entries[0].value).toBe('SQLite');
    });

    it('should delete memory entries', () => {
      db.upsertMemory({ category: 'todo', key: 'setup-ci', value: 'Configure GitHub Actions' });
      db.deleteMemory('todo', 'setup-ci');

      const entries = db.getMemory({ category: 'todo' });
      expect(entries).toHaveLength(0);
    });
  });

  describe('file index', () => {
    it('should track scanned files', () => {
      db.upsertFileIndex({
        filePath: 'src/index.ts',
        contentHash: 'abc123',
        module: 'src',
        language: 'typescript',
        sizeBytes: 1024,
        symbolCount: 5,
      });

      const entry = db.getFileIndex('src/index.ts');
      expect(entry).toBeDefined();
      expect(entry!.content_hash).toBe('abc123');
      expect(entry!.symbol_count).toBe(5);
    });

    it('should update on re-scan', () => {
      db.upsertFileIndex({ filePath: 'a.ts', contentHash: 'v1', symbolCount: 3 });
      db.upsertFileIndex({ filePath: 'a.ts', contentHash: 'v2', symbolCount: 5 });

      const entry = db.getFileIndex('a.ts');
      expect(entry!.content_hash).toBe('v2');
      expect(entry!.symbol_count).toBe(5);
    });
  });

  describe('statistics', () => {
    it('should return correct stats', () => {
      db.insertSymbol({ name: 'a', kind: 'function', filePath: 'a.ts', startLine: 1, endLine: 5, module: 'mod1' });
      db.insertSymbol({ name: 'b', kind: 'class', filePath: 'b.ts', startLine: 1, endLine: 10, module: 'mod2' });
      db.upsertMemory({ category: 'decision', key: 'x', value: 'y' });
      db.upsertFileIndex({ filePath: 'a.ts', contentHash: 'h1' });

      const stats = db.getStats();
      expect(stats.symbolCount).toBe(2);
      expect(stats.moduleCount).toBe(2);
      expect(stats.memoryCount).toBe(1);
      expect(stats.fileCount).toBe(1);
    });
  });

  describe('reset', () => {
    it('should clear all data', () => {
      db.insertSymbol({ name: 'x', kind: 'function', filePath: 'x.ts', startLine: 1, endLine: 5 });
      db.upsertMemory({ category: 'decision', key: 'k', value: 'v' });

      db.reset();

      const stats = db.getStats();
      expect(stats.symbolCount).toBe(0);
      expect(stats.memoryCount).toBe(0);
    });
  });
});
