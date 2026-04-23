/**
 * Tests for KnowledgeGraph
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EngramDatabase } from '../src/core/database.js';
import { KnowledgeGraph } from '../src/core/graph.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

describe('KnowledgeGraph', () => {
  let db: EngramDatabase;
  let graph: KnowledgeGraph;
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'engram-graph-'));
    db = new EngramDatabase({ projectDir: tempDir });
    graph = new KnowledgeGraph(db);

    // Seed test data
    db.insertSymbol({ name: 'UserService', kind: 'class', filePath: 'src/services/user.ts', startLine: 1, endLine: 50, module: 'src/services', signature: 'export class UserService', exported: true });
    db.insertSymbol({ name: 'getUser', kind: 'method', filePath: 'src/services/user.ts', startLine: 5, endLine: 15, module: 'src/services', signature: 'async getUser(id: string): Promise<User>' });
    db.insertSymbol({ name: 'User', kind: 'interface', filePath: 'src/types.ts', startLine: 1, endLine: 5, module: 'src', signature: 'export interface User', exported: true });
    db.insertSymbol({ name: 'handleRequest', kind: 'function', filePath: 'src/api/handler.ts', startLine: 1, endLine: 20, module: 'src/api', signature: 'export async function handleRequest(req: Request)', exported: true });
  });

  afterEach(() => {
    db.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  describe('findSymbol', () => {
    it('should find symbols by name', () => {
      const results = graph.findSymbol('User');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.some(r => r.symbol.name === 'UserService')).toBe(true);
    });

    it('should filter by kind', () => {
      const results = graph.findSymbol('User', { kind: 'interface' });
      expect(results).toHaveLength(1);
      expect(results[0].symbol.kind).toBe('interface');
    });

    it('should return empty for unknown symbols', () => {
      const results = graph.findSymbol('NonExistent');
      expect(results).toHaveLength(0);
    });
  });

  describe('getModuleMap', () => {
    it('should return overview for all modules', () => {
      const map = graph.getModuleMap();
      expect(map).toContain('Module Map');
      expect(map).toContain('src/services');
      expect(map).toContain('src/api');
    });

    it('should return details for a specific module', () => {
      const map = graph.getModuleMap('src/services');
      expect(map).toContain('UserService');
      expect(map).toContain('src/services/user.ts');
    });

    it('should indicate when module not found', () => {
      const map = graph.getModuleMap('nonexistent');
      expect(map).toContain('No symbols found');
    });
  });

  describe('formatSymbolResults', () => {
    it('should format results as readable text', () => {
      const results = graph.findSymbol('handleRequest');
      const formatted = graph.formatSymbolResults(results);
      expect(formatted).toContain('handleRequest');
      expect(formatted).toContain('src/api/handler.ts');
    });

    it('should handle no results', () => {
      const formatted = graph.formatSymbolResults([]);
      expect(formatted).toContain('No symbols found');
    });
  });

  describe('getStats', () => {
    it('should return correct statistics', () => {
      const stats = graph.getStats();
      expect(stats.symbolCount).toBe(4);
      expect(stats.moduleCount).toBe(3); // src/services, src, src/api
    });
  });
});
