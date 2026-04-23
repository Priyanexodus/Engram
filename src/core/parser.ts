/**
 * Engram Symbol Parser — Tree-sitter Implementation
 *
 * Uses tree-sitter for accurate AST-based symbol extraction.
 * Supports JavaScript, TypeScript, and Python.
 * Falls back to regex parser with clear warning if tree-sitter unavailable.
 */

import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

export interface ParsedSymbol {
  name: string;
  kind: SymbolKind;
  startLine: number;
  endLine: number;
  signature: string;
  docComment?: string;
  exported: boolean;
  children?: ParsedSymbol[];
}

export type SymbolKind =
  | 'function' | 'class' | 'method' | 'variable' | 'import' | 'export'
  | 'interface' | 'type' | 'enum' | 'constant' | 'property' | 'decorator';

export type SupportedLanguage = 'javascript' | 'typescript' | 'python';

const EXTENSION_MAP: Record<string, SupportedLanguage> = {
  '.js': 'javascript', '.jsx': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript',
  '.ts': 'typescript', '.tsx': 'typescript', '.mts': 'typescript', '.cts': 'typescript',
  '.py': 'python',
};

let treeSitterAvailable = false;
let Parser: any = null;
let languageModules: Record<string, any> = {};

async function loadTreeSitter(): Promise<boolean> {
  try {
    const treeSitter = await import('tree-sitter');
    Parser = treeSitter.default || treeSitter;
    const [jsM, tsM, pyM] = await Promise.allSettled([
      import('tree-sitter-javascript'),
      import('tree-sitter-typescript'),
      import('tree-sitter-python'),
    ]);
    if (jsM.status === 'fulfilled') languageModules['javascript'] = jsM.value.default || jsM.value;
    if (tsM.status === 'fulfilled') {
      const ts = tsM.value.default || tsM.value;
      languageModules['typescript'] = ts.typescript || ts;
      if (ts.tsx) languageModules['tsx'] = ts.tsx;
    }
    if (pyM.status === 'fulfilled') languageModules['python'] = pyM.value.default || pyM.value;
    treeSitterAvailable = Object.keys(languageModules).length > 0;
    if (!treeSitterAvailable) logTreeSitterWarning('All language grammars failed to load');
    return treeSitterAvailable;
  } catch (error) {
    logTreeSitterWarning(String(error));
    return false;
  }
}

function logTreeSitterWarning(reason: string): void {
  const w = console.error;
  w('');
  w('╔══════════════════════════════════════════════════════════════════╗');
  w('║  ⚠️  WARNING: tree-sitter is NOT available                      ║');
  w('╠══════════════════════════════════════════════════════════════════╣');
  w('║  tree-sitter requires native bindings (node-gyp) which failed  ║');
  w('║  to compile on this system.                                    ║');
  w('║                                                                ║');
  w('║  Falling back to REGEX-BASED PARSER.                           ║');
  w('║  ⚠️  The fallback parser is INFERIOR:                           ║');
  w('║    • Less accurate symbol detection                            ║');
  w('║    • No AST — misses nested symbols                            ║');
  w('║    • Cannot detect symbol relationships (edges)                ║');
  w('║    • May produce false positives in strings/comments           ║');
  w('║                                                                ║');
  w('║  To fix: install build tools for your platform:                ║');
  w('║    Ubuntu/Debian: sudo apt install build-essential python3     ║');
  w('║    macOS:         xcode-select --install                       ║');
  w('║    Windows:       npm install -g windows-build-tools           ║');
  w('║  Then reinstall:  npm rebuild tree-sitter                      ║');
  w('╚══════════════════════════════════════════════════════════════════╝');
  w(`  Reason: ${reason}`);
  w('');
}

export class SymbolParser {
  private initialized = false;
  private useTreeSitter = false;
  private parsers: Map<string, any> = new Map();

  async init(): Promise<void> {
    if (this.initialized) return;
    this.useTreeSitter = await loadTreeSitter();
    if (this.useTreeSitter) {
      for (const [lang, grammar] of Object.entries(languageModules)) {
        const parser = new Parser();
        parser.setLanguage(grammar);
        this.parsers.set(lang, parser);
      }
      console.error('[engram] ✓ tree-sitter loaded successfully');
    } else {
      console.error('[engram] ⚠ Using regex-based fallback parser (inferior accuracy)');
    }
    this.initialized = true;
  }

  isTreeSitterActive(): boolean { return this.useTreeSitter; }

  detectLanguage(filePath: string): SupportedLanguage | null {
    return EXTENSION_MAP[extname(filePath).toLowerCase()] ?? null;
  }

  async parseFile(filePath: string, content?: string): Promise<ParsedSymbol[]> {
    if (!this.initialized) await this.init();
    const language = this.detectLanguage(filePath);
    if (!language) return [];
    const source = content ?? readFileSync(filePath, 'utf-8');
    if (this.useTreeSitter) return this.parseWithTreeSitter(source, language);
    const { FallbackParser } = await import('./parser-fallback.js');
    return FallbackParser.parse(source, language);
  }

  private parseWithTreeSitter(source: string, language: SupportedLanguage): ParsedSymbol[] {
    const parser = this.parsers.get(language);
    if (!parser) return [];
    const tree = parser.parse(source);
    const symbols: ParsedSymbol[] = [];
    const lines = source.split('\n');
    this.walkNode(tree.rootNode, symbols, lines, language, false);
    return symbols;
  }

  private walkNode(node: any, symbols: ParsedSymbol[], lines: string[], lang: SupportedLanguage, insideExport: boolean): void {
    const type = node.type;
    if (lang === 'python') this.extractPython(node, type, symbols, lines);
    else this.extractJsTs(node, type, symbols, lines, insideExport);
    for (let i = 0; i < node.childCount; i++) {
      const isExport = type === 'export_statement' || type === 'export_declaration';
      this.walkNode(node.child(i), symbols, lines, lang, insideExport || isExport);
    }
  }

  private extractJsTs(node: any, type: string, symbols: ParsedSymbol[], lines: string[], insideExport: boolean): void {
    const sl = node.startPosition.row + 1, el = node.endPosition.row + 1;
    const sig = (idx: number) => this.sigLine(lines, idx);
    const doc = (idx: number) => this.precedingComment(lines, idx);

    if (type === 'function_declaration' || type === 'generator_function_declaration') {
      const n = node.childForFieldName('name');
      if (n) symbols.push({ name: n.text, kind: 'function', startLine: sl, endLine: el, signature: sig(sl - 1), docComment: doc(sl - 1), exported: insideExport });
    } else if (type === 'class_declaration') {
      const n = node.childForFieldName('name');
      if (n) {
        const children: ParsedSymbol[] = [];
        const body = node.childForFieldName('body');
        if (body) for (let i = 0; i < body.childCount; i++) {
          const m = body.child(i);
          if (m.type === 'method_definition' || m.type === 'public_field_definition') {
            const mn = m.childForFieldName('name');
            if (mn) children.push({ name: mn.text, kind: m.type === 'method_definition' ? 'method' : 'property', startLine: m.startPosition.row + 1, endLine: m.endPosition.row + 1, signature: sig(m.startPosition.row), exported: false });
          }
        }
        symbols.push({ name: n.text, kind: 'class', startLine: sl, endLine: el, signature: sig(sl - 1), docComment: doc(sl - 1), exported: insideExport, children });
      }
    } else if (type === 'interface_declaration') {
      const n = node.childForFieldName('name');
      if (n) symbols.push({ name: n.text, kind: 'interface', startLine: sl, endLine: el, signature: sig(sl - 1), docComment: doc(sl - 1), exported: insideExport });
    } else if (type === 'type_alias_declaration') {
      const n = node.childForFieldName('name');
      if (n) symbols.push({ name: n.text, kind: 'type', startLine: sl, endLine: el, signature: sig(sl - 1), docComment: doc(sl - 1), exported: insideExport });
    } else if (type === 'enum_declaration') {
      const n = node.childForFieldName('name');
      if (n) symbols.push({ name: n.text, kind: 'enum', startLine: sl, endLine: el, signature: sig(sl - 1), docComment: doc(sl - 1), exported: insideExport });
    } else if (type === 'lexical_declaration' || type === 'variable_declaration') {
      for (let i = 0; i < node.childCount; i++) {
        const d = node.child(i);
        if (d.type === 'variable_declarator') {
          const n = d.childForFieldName('name');
          if (n?.type === 'identifier') {
            symbols.push({ name: n.text, kind: node.text.startsWith('const') ? 'constant' : 'variable', startLine: sl, endLine: el, signature: sig(sl - 1), docComment: doc(sl - 1), exported: insideExport });
          }
        }
      }
    } else if (type === 'import_statement') {
      symbols.push({ name: node.text.replace(/\n/g, ' ').substring(0, 120), kind: 'import', startLine: sl, endLine: el, signature: node.text.replace(/\n/g, ' ').substring(0, 120), exported: false });
    }
  }

  private extractPython(node: any, type: string, symbols: ParsedSymbol[], lines: string[]): void {
    const sl = node.startPosition.row + 1, el = node.endPosition.row + 1;
    if (type === 'function_definition') {
      const n = node.childForFieldName('name');
      if (n) {
        const isMethod = node.parent?.type === 'block' && node.parent?.parent?.type === 'class_definition';
        symbols.push({ name: n.text, kind: isMethod ? 'method' : 'function', startLine: sl, endLine: el, signature: this.sigLine(lines, sl - 1), docComment: this.pyDocstring(node), exported: !n.text.startsWith('_') });
      }
    } else if (type === 'class_definition') {
      const n = node.childForFieldName('name');
      if (n) symbols.push({ name: n.text, kind: 'class', startLine: sl, endLine: el, signature: this.sigLine(lines, sl - 1), docComment: this.pyDocstring(node), exported: !n.text.startsWith('_') });
    } else if (type === 'import_statement' || type === 'import_from_statement') {
      symbols.push({ name: node.text.replace(/\n/g, ' ').substring(0, 120), kind: 'import', startLine: sl, endLine: el, signature: node.text.substring(0, 120), exported: false });
    }
  }

  private sigLine(lines: string[], idx: number): string {
    if (idx < 0 || idx >= lines.length) return '';
    let s = lines[idx].trim();
    if ((s.endsWith('(') || s.endsWith(',')) && lines[idx + 1]) s += ' ' + lines[idx + 1].trim();
    return s.substring(0, 200);
  }

  private precedingComment(lines: string[], idx: number): string | undefined {
    if (idx <= 0) return undefined;
    const out: string[] = [];
    let i = idx - 1;
    while (i >= 0) {
      const t = lines[i].trim();
      if (t.startsWith('*/') || t.startsWith('*') || t.startsWith('/**') || t.startsWith('/*')) { out.unshift(t); if (t.startsWith('/**') || t.startsWith('/*')) break; i--; }
      else if (t.startsWith('//')) { out.unshift(t); i--; }
      else break;
    }
    return out.length > 0 ? out.join('\n') : undefined;
  }

  private pyDocstring(node: any): string | undefined {
    const body = node.childForFieldName('body');
    if (!body?.childCount) return undefined;
    const first = body.child(0);
    if (first?.type === 'expression_statement') {
      const expr = first.child(0);
      if (expr?.type === 'string' || expr?.type === 'concatenated_string') return expr.text;
    }
    return undefined;
  }
}
