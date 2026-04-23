/**
 * CLI: engram memory
 *
 * Manage project memory (decisions, conventions, context).
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { EngramDatabase } from '../core/database.js';
import { ProjectMemory } from '../core/memory.js';

export function registerMemoryCommand(program: Command): void {
  const memory = program
    .command('memory')
    .description('Manage project memory (decisions, conventions, context)');

  // engram memory list
  memory
    .command('list')
    .description('List all memory entries')
    .option('-c, --category <cat>', 'Filter by category')
    .action((opts) => {
      const projectDir = program.opts().projectDir ?? process.cwd();
      const db = new EngramDatabase({ projectDir });
      const mem = new ProjectMemory(db, projectDir);

      try {
        const text = opts.category
          ? mem.getMemory({ category: opts.category })
              .map(e => `  [${e.category}] ${chalk.bold(e.key)}: ${e.value}${e.author ? chalk.dim(` (${e.author})`) : ''}`)
              .join('\n')
          : mem.getAllMemoryText();

        console.log('');
        console.log(chalk.bold.cyan('  ⚡ Project Memory'));
        console.log('');
        console.log(text || chalk.dim('  No entries found.'));
        console.log('');
      } finally {
        db.close();
      }
    });

  // engram memory add
  memory
    .command('add <category> <key> <value>')
    .description('Add a memory entry')
    .option('-a, --author <name>', 'Attribution (who added this)')
    .action((category, key, value, opts) => {
      const projectDir = program.opts().projectDir ?? process.cwd();
      const db = new EngramDatabase({ projectDir });
      const mem = new ProjectMemory(db, projectDir);

      try {
        mem.addMemory({
          category,
          key,
          value,
          author: opts.author,
          source: 'cli',
        });

        // Auto-sync to CLAUDE.md
        mem.saveToClaudeMd();

        console.log('');
        console.log(chalk.green('  ✓ Added to project memory'));
        console.log(`    [${category}] ${chalk.bold(key)}: ${value}`);
        console.log(chalk.dim('    CLAUDE.md updated'));
        console.log('');
      } finally {
        db.close();
      }
    });

  // engram memory sync
  memory
    .command('sync')
    .description('Sync CLAUDE.md ↔ database')
    .action(() => {
      const projectDir = program.opts().projectDir ?? process.cwd();
      const db = new EngramDatabase({ projectDir });
      const mem = new ProjectMemory(db, projectDir);

      try {
        const result = mem.sync();
        console.log('');
        console.log(chalk.green('  ✓ Memory synced'));
        console.log(`    Imported from CLAUDE.md: ${result.imported} entries`);
        console.log(`    Total entries in DB:     ${result.exported}`);
        console.log(chalk.dim('    CLAUDE.md updated'));
        console.log('');
      } finally {
        db.close();
      }
    });

  // engram memory export
  memory
    .command('export')
    .description('Export all memory as markdown')
    .action(() => {
      const projectDir = program.opts().projectDir ?? process.cwd();
      const db = new EngramDatabase({ projectDir });
      const mem = new ProjectMemory(db, projectDir);

      try {
        console.log(mem.getAllMemoryText());
      } finally {
        db.close();
      }
    });
}
