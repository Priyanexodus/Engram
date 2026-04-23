/**
 * Engram CLI Router
 *
 * Commands:
 *   init     — Initialize Engram in a project
 *   scan     — Parse and index the codebase
 *   memory   — Manage project memory
 *   serve    — Start the MCP server
 *   status   — Show index statistics
 */

import { Command } from 'commander';
import { registerInitCommand } from './init.js';
import { registerScanCommand } from './scan.js';
import { registerMemoryCommand } from './memory.js';
import { registerServeCommand } from './serve.js';
import { registerStatusCommand } from './status.js';
import { registerLinkCommand } from './link.js';

export function createCli(): Command {
  const program = new Command();

  program
    .name('engram')
    .description('Persistent, shared, AI-readable context layer for your codebase')
    .version('0.1.0')
    .option('-d, --project-dir <path>', 'Project root directory', process.cwd());

  registerInitCommand(program);
  registerScanCommand(program);
  registerMemoryCommand(program);
  registerServeCommand(program);
  registerStatusCommand(program);
  registerLinkCommand(program);

  return program;
}
