/**
 * Engram Fallback Parser — Regex-based
 *
 * ⚠️  This parser is INFERIOR to the tree-sitter parser.
 * It uses regex patterns to extract symbols, which means:
 * - Less accurate: may miss complex patterns
 * - No AST: cannot detect nested symbols or relationships
 * - False positives: may match patterns inside strings/comments
 *
 * Used only when tree-sitter native bindings fail to compile.
 */

import type { ParsedSymbol, SupportedLanguage } from './parser.js';

const JS_TS_PATTERNS = [
  // Functions
  { regex: /^(\s*export\s+)?(async\s+)?function\s*\*?\s+(\w+)\s*\(/gm, kind: 'function' as const, nameGroup: 3, exportGroup: 1 },
  // Arrow functions assigned to const/let/var
  { regex: /^(\s*export\s+)?(const|let|var)\s+(\w+)\s*=\s*(async\s+)?\(/gm, kind: 'function' as const, nameGroup: 3, exportGroup: 1 },
  { regex: /^(\s*export\s+)?(const|let|var)\s+(\w+)\s*=\s*(async\s+)?\w+\s*=>/gm, kind: 'function' as const, nameGroup: 3, exportGroup: 1 },
  // Classes
  { regex: /^(\s*export\s+)?(abstract\s+)?class\s+(\w+)/gm, kind: 'class' as const, nameGroup: 3, exportGroup: 1 },
  // Interfaces (TypeScript)
  { regex: /^(\s*export\s+)?interface\s+(\w+)/gm, kind: 'interface' as const, nameGroup: 2, exportGroup: 1 },
  // Type aliases (TypeScript)
  { regex: /^(\s*export\s+)?type\s+(\w+)\s*=/gm, kind: 'type' as const, nameGroup: 2, exportGroup: 1 },
  // Enums (TypeScript)
  { regex: /^(\s*export\s+)?(const\s+)?enum\s+(\w+)/gm, kind: 'enum' as const, nameGroup: 3, exportGroup: 1 },
  // Constants
  { regex: /^(\s*export\s+)?const\s+(\w+)\s*(?::\s*\w+(?:<[^>]+>)?)?\s*=\s*(?![\s(]|async|\w+\s*=>)/gm, kind: 'constant' as const, nameGroup: 2, exportGroup: 1 },
  // Imports
  { regex: /^import\s+.+from\s+['"].+['"]/gm, kind: 'import' as const, nameGroup: 0, exportGroup: -1 },
];

const PYTHON_PATTERNS = [
  // Functions
  { regex: /^(\s*)(?:async\s+)?def\s+(\w+)\s*\(/gm, kind: 'function' as const, nameGroup: 2 },
  // Classes
  { regex: /^(\s*)class\s+(\w+)/gm, kind: 'class' as const, nameGroup: 2 },
  // Imports
  { regex: /^(from\s+.+\s+)?import\s+.+/gm, kind: 'import' as const, nameGroup: 0 },
];

export class FallbackParser {
  static parse(source: string, language: SupportedLanguage): ParsedSymbol[] {
    const lines = source.split('\n');
    const symbols: ParsedSymbol[] = [];

    if (language === 'python') {
      return FallbackParser.parsePython(source, lines);
    }
    return FallbackParser.parseJsTs(source, lines);
  }

  private static parseJsTs(source: string, lines: string[]): ParsedSymbol[] {
    const symbols: ParsedSymbol[] = [];

    for (const pattern of JS_TS_PATTERNS) {
      const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
      let match: RegExpExecArray | null;

      while ((match = regex.exec(source)) !== null) {
        const startLine = source.substring(0, match.index).split('\n').length;
        const name = pattern.nameGroup === 0
          ? match[0].trim().substring(0, 120)
          : match[pattern.nameGroup];

        if (!name) continue;

        // Estimate end line (look for closing brace or next definition)
        const endLine = FallbackParser.estimateEndLine(lines, startLine - 1, pattern.kind);
        const exported = pattern.exportGroup > 0 ? !!match[pattern.exportGroup] : false;

        symbols.push({
          name,
          kind: pattern.kind,
          startLine,
          endLine,
          signature: lines[startLine - 1]?.trim().substring(0, 200) ?? '',
          exported,
        });
      }
    }

    return symbols;
  }

  private static parsePython(source: string, lines: string[]): ParsedSymbol[] {
    const symbols: ParsedSymbol[] = [];

    for (const pattern of PYTHON_PATTERNS) {
      const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
      let match: RegExpExecArray | null;

      while ((match = regex.exec(source)) !== null) {
        const startLine = source.substring(0, match.index).split('\n').length;
        const name = pattern.nameGroup === 0
          ? match[0].trim().substring(0, 120)
          : match[pattern.nameGroup];

        if (!name) continue;

        const endLine = FallbackParser.estimateEndLinePython(lines, startLine - 1);
        const isMethod = pattern.kind === 'function' && match[1] && match[1].length > 0;

        symbols.push({
          name,
          kind: isMethod ? 'method' : pattern.kind,
          startLine,
          endLine,
          signature: lines[startLine - 1]?.trim().substring(0, 200) ?? '',
          exported: !name.startsWith('_'),
        });
      }
    }

    return symbols;
  }

  private static estimateEndLine(lines: string[], startIdx: number, kind: string): number {
    if (kind === 'import' || kind === 'constant') return startIdx + 1;

    let braceCount = 0;
    let foundOpen = false;

    for (let i = startIdx; i < Math.min(startIdx + 500, lines.length); i++) {
      for (const ch of lines[i]) {
        if (ch === '{') { braceCount++; foundOpen = true; }
        else if (ch === '}') { braceCount--; }
      }
      if (foundOpen && braceCount <= 0) return i + 1;
    }

    return startIdx + 1;
  }

  private static estimateEndLinePython(lines: string[], startIdx: number): number {
    const indent = lines[startIdx]?.match(/^(\s*)/)?.[1].length ?? 0;

    for (let i = startIdx + 1; i < Math.min(startIdx + 500, lines.length); i++) {
      const line = lines[i];
      if (line.trim() === '') continue;
      const lineIndent = line.match(/^(\s*)/)?.[1].length ?? 0;
      if (lineIndent <= indent && line.trim() !== '') return i;
    }

    return lines.length;
  }
}
