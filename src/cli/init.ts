/**
 * CLI: engram init
 *
 * Initialize Engram in a project directory.
 * Creates .engram/, CLAUDE.md, .claudeignore, and engram.config.json.
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { getTemplate } from '../templates/index.js';

export function registerInitCommand(program: Command): void {
  program
    .command('init')
    .description('Initialize Engram in the current project')
    .option('-t, --template <name>', 'Project template: base, nextjs, python-api', 'base')
    .option('--name <name>', 'Project name (defaults to directory name)')
    .action(async (opts) => {
      const projectDir = program.opts().projectDir ?? process.cwd();
      const projectName = opts.name ?? basename(projectDir);
      const templateName = opts.template;

      console.log('');
      console.log(chalk.bold.cyan('  ⚡ Engram — AI Context Layer'));
      console.log(chalk.dim('  Initializing project context...'));
      console.log('');

      // Get template
      const template = getTemplate(templateName);
      if (!template) {
        console.error(chalk.red(`  ✗ Unknown template: ${templateName}`));
        console.error(chalk.dim(`  Available: base, nextjs, python-api`));
        process.exit(1);
      }

      // Create .engram directory
      const engramDir = join(projectDir, '.engram');
      if (!existsSync(engramDir)) {
        mkdirSync(engramDir, { recursive: true });
        console.log(chalk.green('  ✓') + ' Created .engram/ directory');
      } else {
        console.log(chalk.yellow('  ○') + ' .engram/ already exists');
      }

      // Create CLAUDE.md
      const claudeMdPath = join(projectDir, 'CLAUDE.md');
      if (!existsSync(claudeMdPath)) {
        const content = template.claudeMd.replace(/\{\{PROJECT_NAME\}\}/g, projectName);
        writeFileSync(claudeMdPath, content, 'utf-8');
        console.log(chalk.green('  ✓') + ' Created CLAUDE.md');
      } else {
        console.log(chalk.yellow('  ○') + ' CLAUDE.md already exists (preserved)');
      }

      // Create .claudeignore
      const claudeIgnorePath = join(projectDir, '.claudeignore');
      if (!existsSync(claudeIgnorePath)) {
        writeFileSync(claudeIgnorePath, template.claudeIgnore, 'utf-8');
        console.log(chalk.green('  ✓') + ' Created .claudeignore');
      } else {
        console.log(chalk.yellow('  ○') + ' .claudeignore already exists (preserved)');
      }

      // Create engram.config.json
      const configPath = join(projectDir, 'engram.config.json');
      if (!existsSync(configPath)) {
        const config = {
          ...template.config,
          projectName,
        };
        writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');
        console.log(chalk.green('  ✓') + ' Created engram.config.json');
      } else {
        console.log(chalk.yellow('  ○') + ' engram.config.json already exists (preserved)');
      }

      // Create .engramignore if not exists
      const engramIgnorePath = join(projectDir, '.engramignore');
      if (!existsSync(engramIgnorePath)) {
        writeFileSync(engramIgnorePath, template.claudeIgnore, 'utf-8');
        console.log(chalk.green('  ✓') + ' Created .engramignore');
      }

      console.log('');
      console.log(chalk.bold.green('  ✓ Engram initialized!'));
      console.log('');
      console.log(chalk.dim('  Next steps:'));
      console.log(`    ${chalk.cyan('engram scan')}      Index your codebase`);
      console.log(`    ${chalk.cyan('engram status')}    Check index statistics`);
      console.log(`    ${chalk.cyan('engram serve')}     Start MCP server`);
      console.log('');
      console.log(chalk.dim('  MCP config (add to your AI tool):'));
      console.log(chalk.dim('  {'));
      console.log(chalk.dim('    "mcpServers": {'));
      console.log(chalk.dim('      "engram": {'));
      console.log(chalk.dim('        "command": "npx",'));
      console.log(chalk.dim('        "args": ["engram", "serve"]'));
      console.log(chalk.dim('      }'));
      console.log(chalk.dim('    }'));
      console.log(chalk.dim('  }'));
      console.log('');
    });
}
