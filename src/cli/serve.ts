/**
 * CLI: engram serve
 *
 * Start the MCP server for AI tool integration.
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { startMcpServer } from '../mcp/server.js';

export function registerServeCommand(program: Command): void {
  program
    .command('serve')
    .description('Start the MCP server (stdio transport)')
    .action(async () => {
      const projectDir = program.opts().projectDir ?? process.cwd();

      // Only log to stderr (stdout is reserved for MCP protocol)
      console.error('');
      console.error(chalk.bold.cyan('  ⚡ Engram MCP Server'));
      console.error(chalk.dim(`  Project: ${projectDir}`));
      console.error('');

      try {
        await startMcpServer(projectDir);
      } catch (error) {
        console.error(chalk.red(`  ✗ Server failed: ${error}`));
        process.exit(1);
      }
    });
}
