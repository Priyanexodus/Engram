import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    'index': 'src/index.ts',
    'bin/engram': 'bin/engram.ts',
    'mcp/server': 'src/mcp/server.ts',
  },
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  dts: {
    entry: 'src/index.ts',
  },
  splitting: false,
  sourcemap: true,
  clean: true,
  shims: false,
  external: [
    'better-sqlite3',
    'tree-sitter',
    'tree-sitter-javascript',
    'tree-sitter-typescript',
    'tree-sitter-python',
  ],
  banner: {
    js: '// Engram — AI-readable context layer',
  },
});
