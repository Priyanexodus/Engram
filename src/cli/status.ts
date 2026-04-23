/**
 * CLI: engram status
 *
 * Show index statistics and project overview.
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { EngramDatabase } from '../core/database.js';

export function registerStatusCommand(program: Command): void {
  program
    .command('status')
    .description('Show index statistics')
    .action(() => {
      const projectDir = program.opts().projectDir ?? process.cwd();

      console.log('');
      console.log(chalk.bold.cyan('  ⚡ Engram — Project Status'));
      console.log('');

      // Check if initialized
      const engramDir = join(projectDir, '.engram');
      if (!existsSync(engramDir)) {
        console.log(chalk.yellow('  ⚠ Engram not initialized in this directory'));
        console.log(chalk.dim(`    Run ${chalk.cyan('engram init')} to get started`));
        console.log('');
        return;
      }

      const db = new EngramDatabase({ projectDir });

      try {
        const stats = db.getStats();
        const modules = db.getModuleList();

        console.log(`    ${chalk.bold('Files indexed:')}     ${stats.fileCount}`);
        console.log(`    ${chalk.bold('Symbols found:')}     ${stats.symbolCount}`);
        console.log(`    ${chalk.bold('Relationships:')}     ${stats.edgeCount}`);
        console.log(`    ${chalk.bold('Modules detected:')}  ${stats.moduleCount}`);
        console.log(`    ${chalk.bold('Memory entries:')}    ${stats.memoryCount}`);

        if (stats.lastScanTime) {
          console.log(`    ${chalk.bold('Last scan:')}         ${stats.lastScanTime}`);
        } else {
          console.log(`    ${chalk.bold('Last scan:')}         ${chalk.dim('never')}`);
          console.log('');
          console.log(chalk.dim(`    Run ${chalk.cyan('engram scan')} to index your codebase`));
        }

        if (modules.length > 0) {
          console.log('');
          console.log(`    ${chalk.bold('Modules:')}`);
          for (const mod of modules) {
            console.log(`      ${chalk.cyan('•')} ${mod.module} — ${mod.symbol_count} symbols in ${mod.file_count} files`);
          }
        }

        // Check for CLAUDE.md
        console.log('');
        const claudeMd = existsSync(join(projectDir, 'CLAUDE.md'));
        const claudeIgnore = existsSync(join(projectDir, '.claudeignore'));
        const config = existsSync(join(projectDir, 'engram.config.json'));

        console.log(`    ${claudeMd ? chalk.green('✓') : chalk.red('✗')} CLAUDE.md`);
        console.log(`    ${claudeIgnore ? chalk.green('✓') : chalk.red('✗')} .claudeignore`);
        console.log(`    ${config ? chalk.green('✓') : chalk.red('✗')} engram.config.json`);
        console.log(`    ${chalk.green('✓')} .engram/engram.db`);

        console.log('');
      } finally {
        db.close();
      }
    });
}
