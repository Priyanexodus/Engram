/**
 * Tests for SymbolParser (fallback mode)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { FallbackParser } from '../src/core/parser-fallback.js';

describe('FallbackParser', () => {
  describe('JavaScript/TypeScript', () => {
    it('should detect function declarations', () => {
      const source = `function hello(name: string): void {
  console.log(name);
}`;
      const symbols = FallbackParser.parse(source, 'typescript');
      const fns = symbols.filter(s => s.kind === 'function');
      expect(fns.length).toBeGreaterThanOrEqual(1);
      expect(fns[0].name).toBe('hello');
    });

    it('should detect exported functions', () => {
      const source = `export function greet(name: string) {
  return \`Hello, \${name}\`;
}`;
      const symbols = FallbackParser.parse(source, 'typescript');
      const fns = symbols.filter(s => s.kind === 'function');
      expect(fns.length).toBeGreaterThanOrEqual(1);
      expect(fns[0].exported).toBe(true);
    });

    it('should detect classes', () => {
      const source = `export class UserService {
  async getUser(id: string) {
    return db.find(id);
  }
}`;
      const symbols = FallbackParser.parse(source, 'typescript');
      const classes = symbols.filter(s => s.kind === 'class');
      expect(classes).toHaveLength(1);
      expect(classes[0].name).toBe('UserService');
      expect(classes[0].exported).toBe(true);
    });

    it('should detect interfaces', () => {
      const source = `export interface User {
  id: string;
  name: string;
}`;
      const symbols = FallbackParser.parse(source, 'typescript');
      const ifaces = symbols.filter(s => s.kind === 'interface');
      expect(ifaces).toHaveLength(1);
      expect(ifaces[0].name).toBe('User');
    });

    it('should detect type aliases', () => {
      const source = `export type UserId = string;`;
      const symbols = FallbackParser.parse(source, 'typescript');
      const types = symbols.filter(s => s.kind === 'type');
      expect(types).toHaveLength(1);
      expect(types[0].name).toBe('UserId');
    });

    it('should detect enums', () => {
      const source = `export enum Status {
  Active,
  Inactive,
}`;
      const symbols = FallbackParser.parse(source, 'typescript');
      const enums = symbols.filter(s => s.kind === 'enum');
      expect(enums).toHaveLength(1);
      expect(enums[0].name).toBe('Status');
    });

    it('should detect imports', () => {
      const source = `import { readFileSync } from 'node:fs';`;
      const symbols = FallbackParser.parse(source, 'typescript');
      const imports = symbols.filter(s => s.kind === 'import');
      expect(imports).toHaveLength(1);
    });
  });

  describe('Python', () => {
    it('should detect function definitions', () => {
      const source = `def hello(name):
    print(name)
`;
      const symbols = FallbackParser.parse(source, 'python');
      const fns = symbols.filter(s => s.kind === 'function');
      expect(fns.length).toBeGreaterThanOrEqual(1);
      expect(fns[0].name).toBe('hello');
    });

    it('should detect async functions', () => {
      const source = `async def fetch_data(url):
    return await http.get(url)
`;
      const symbols = FallbackParser.parse(source, 'python');
      const fns = symbols.filter(s => s.kind === 'function');
      expect(fns.length).toBeGreaterThanOrEqual(1);
      expect(fns[0].name).toBe('fetch_data');
    });

    it('should detect classes', () => {
      const source = `class UserService:
    def __init__(self):
        pass
`;
      const symbols = FallbackParser.parse(source, 'python');
      const classes = symbols.filter(s => s.kind === 'class');
      expect(classes).toHaveLength(1);
      expect(classes[0].name).toBe('UserService');
    });

    it('should detect private functions as not exported', () => {
      const source = `def _internal_helper():
    pass
`;
      const symbols = FallbackParser.parse(source, 'python');
      const fns = symbols.filter(s => s.kind === 'function');
      expect(fns[0].exported).toBe(false);
    });
  });
});
