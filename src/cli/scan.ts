/**
 * CLI: engram scan
 *
 * Parse and index the codebase into the knowledge graph.
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { EngramDatabase } from '../core/database.js';
import { Scanner } from '../core/scanner.js';

export function registerScanCommand(program: Command): void {
  program
    .command('scan')
    .description('Parse and index the codebase')
    .option('--full', 'Force full rescan (ignore cached hashes)')
    .option('-m, --module <path>', 'Only scan a specific module/directory')
    .action(async (opts) => {
      const projectDir = program.opts().projectDir ?? process.cwd();

      console.log('');
      console.log(chalk.bold.cyan('  ⚡ Engram — Scanning codebase'));
      console.log('');

      const db = new EngramDatabase({ projectDir });
      const scanner = new Scanner(db, projectDir);

      try {
        const result = await scanner.scan({
          projectDir,
          full: opts.full,
          module: opts.module,
        });

        // Parser type indicator
        if (result.parserType === 'regex-fallback') {
          console.log(chalk.yellow('  ⚠ Parser: regex-based fallback (inferior accuracy)'));
          console.log(chalk.dim('    Install tree-sitter for better results'));
          console.log('');
        } else {
          console.log(chalk.green('  ✓ Parser: tree-sitter (full AST)'));
          console.log('');
        }

        // Results
        console.log(chalk.green('  ✓ Scan complete'));
        console.log('');
        console.log(`    Files scanned:    ${chalk.bold(String(result.filesScanned))}`);
        console.log(`    Files skipped:    ${chalk.dim(String(result.filesSkipped))} (unchanged)`);
        console.log(`    Symbols found:    ${chalk.bold(String(result.symbolsFound))}`);
        console.log(`    Modules detected: ${chalk.bold(String(result.modulesDetected.length))}`);

        if (result.modulesDetected.length > 0) {
          console.log('');
          console.log('    Modules:');
          for (const mod of result.modulesDetected) {
            console.log(`      ${chalk.cyan('•')} ${mod}`);
          }
        }

        console.log('');
        console.log(chalk.dim(`    Duration: ${result.duration}ms`));
        console.log('');
      } catch (error) {
        console.error(chalk.red(`  ✗ Scan failed: ${error}`));
        process.exit(1);
      } finally {
        db.close();
      }
    });
}
