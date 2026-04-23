#!/usr/bin/env node

/**
 * Engram CLI Entry Point
 */

import { createCli } from '../src/cli/index.js';

const program = createCli();
program.parse(process.argv);
