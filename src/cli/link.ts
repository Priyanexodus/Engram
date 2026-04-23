/**
 * CLI: engram link
 *
 * Interactively auto-configures the MCP server for various editors/AI agents.
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { select, input } from '@inquirer/prompts';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';

function expandHome(path: string): string {
  if (path.startsWith('~/')) {
    return join(homedir(), path.slice(2));
  }
  return path;
}

const CONFIG_PATHS: Record<string, Partial<Record<NodeJS.Platform, string>>> = {
  'Claude Desktop': {
    darwin: '~/Library/Application Support/Claude/claude_desktop_config.json',
    win32: join(process.env.APPDATA || '', 'Claude', 'claude_desktop_config.json'),
    linux: '~/.config/Claude/claude_desktop_config.json',
  },
  'Windsurf': {
    darwin: '~/.codeium/windsurf/mcp_config.json',
    win32: join(homedir(), '.codeium', 'windsurf', 'mcp_config.json'),
    linux: '~/.codeium/windsurf/mcp_config.json',
  },
  'Cline (VS Code)': {
    darwin: '~/Library/Application Support/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json',
    win32: join(process.env.APPDATA || '', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'settings', 'cline_mcp_settings.json'),
    linux: '~/.config/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json',
  },
  'Roo Code (VS Code)': {
    darwin: '~/Library/Application Support/Code/User/globalStorage/rooveterinaryinc.roo-cline/settings/cline_mcp_settings.json',
    win32: join(process.env.APPDATA || '', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline', 'settings', 'cline_mcp_settings.json'),
    linux: '~/.config/Code/User/globalStorage/rooveterinaryinc.roo-cline/settings/cline_mcp_settings.json',
  }
};

export function registerLinkCommand(program: Command): void {
  program
    .command('link')
    .description('Auto-configure your AI text editor to use Engram in this project')
    .action(async () => {
      const projectDir = program.opts().projectDir ?? process.cwd();

      console.log('');
      console.log(chalk.bold.cyan('  ⚡ Engram — Auto-Linker'));
      console.log(chalk.dim(`  Linking project: ${projectDir}`));
      console.log('');

      try {
        const platform = process.platform;
        
        const editorChoice = await select({
          message: 'Which text editor / AI agent do you want to configure?',
          choices: [
            { name: 'Claude Desktop', value: 'Claude Desktop' },
            { name: 'Windsurf', value: 'Windsurf' },
            { name: 'Cline (VS Code)', value: 'Cline (VS Code)' },
            { name: 'Roo Code (VS Code)', value: 'Roo Code (VS Code)' },
            { name: 'Custom JSON Path...', value: 'custom' },
          ],
        });

        let targetPath = '';

        if (editorChoice === 'custom') {
          targetPath = await input({
            message: 'Enter the absolute path to your mcp.json config file:',
          });
        } else {
          const pathTemplate = CONFIG_PATHS[editorChoice]?.[platform];
          if (!pathTemplate) {
            console.error(chalk.red(`  ✗ Path mapping not found for ${editorChoice} on your OS (${platform}).`));
            process.exit(1);
          }
          targetPath = expandHome(pathTemplate);
        }

        targetPath = expandHome(targetPath);

        // Parse existing config or create new
        let config: any = { mcpServers: {} };
        if (existsSync(targetPath)) {
          try {
            const content = readFileSync(targetPath, 'utf-8');
            config = JSON.parse(content || '{}');
            if (!config.mcpServers) config.mcpServers = {};
          } catch (e) {
            console.error(chalk.red(`  ✗ Failed to parse JSON at ${targetPath}`));
            process.exit(1);
          }
        }

        // Add Engram server config
        config.mcpServers['engram'] = {
          command: "npx",
          args: ["engram", "serve"],
          cwd: projectDir
        };

        // Ensure directory exists
        const dir = dirname(targetPath);
        if (!existsSync(dir)) {
          mkdirSync(dir, { recursive: true });
        }

        // Save
        writeFileSync(targetPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');

        console.log('');
        console.log(chalk.green('  ✓ Successfully linked!'));
        console.log(`    Updated ${chalk.cyan(targetPath)}`);
        console.log('');
        console.log(chalk.dim('  You may need to restart your editor/AI for changes to take effect.'));
        console.log('');
      } catch (error) {
        if (error instanceof Error && error.message.includes('User force closed')) {
          console.log(chalk.dim('\n  Cancelled.'));
          process.exit(0);
        }
        console.error(chalk.red(`\n  ✗ Failed to link: ${error}`));
        process.exit(1);
      }
    });
}
