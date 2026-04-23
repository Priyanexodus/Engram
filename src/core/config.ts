/**
 * Engram Configuration
 *
 * Loads and manages engram.config.json
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export interface ModuleConfig {
  name: string;
  path: string;
  description?: string;
  owner?: string;
}

export interface EngramConfig {
  projectName: string;
  modules: ModuleConfig[];
  languages: string[];
  ignore: string[];
  memory: {
    claudeMdPath: string;
    autoSync: boolean;
  };
}

const DEFAULT_CONFIG: EngramConfig = {
  projectName: 'my-project',
  modules: [],
  languages: ['typescript', 'javascript', 'python'],
  ignore: [],
  memory: {
    claudeMdPath: './CLAUDE.md',
    autoSync: true,
  },
};

/** Load config from engram.config.json, falling back to defaults */
export function loadConfig(projectDir: string): EngramConfig {
  const configPath = join(projectDir, 'engram.config.json');

  if (!existsSync(configPath)) {
    return { ...DEFAULT_CONFIG };
  }

  try {
    const raw = readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      memory: { ...DEFAULT_CONFIG.memory, ...parsed.memory },
    };
  } catch (error) {
    console.error(`[engram] Warning: could not parse engram.config.json: ${error}`);
    return { ...DEFAULT_CONFIG };
  }
}

/** Save config to engram.config.json */
export function saveConfig(projectDir: string, config: EngramConfig): void {
  const configPath = join(projectDir, 'engram.config.json');
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');
}
