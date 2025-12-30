/**
 * BharathBuild CLI - Project Configuration (BHARATHBUILD.md support)
 *
 * Like Claude Code's CLAUDE.md, this reads project-specific instructions
 */

import * as fs from 'fs';
import * as path from 'path';

export interface ProjectConfig {
  instructions: string;
  configPath: string | null;
  workingDirectory: string;
  gitBranch: string | null;
  gitChanges: number;
}

const CONFIG_FILES = [
  'BHARATHBUILD.md',
  '.bharathbuild.md',
  '.bharathbuild/config.md',
  // Also support CLAUDE.md for compatibility
  'CLAUDE.md',
  '.claude.md',
];

/**
 * Load project configuration from BHARATHBUILD.md or similar
 */
export function loadProjectConfig(workingDir: string): ProjectConfig {
  const config: ProjectConfig = {
    instructions: '',
    configPath: null,
    workingDirectory: workingDir,
    gitBranch: null,
    gitChanges: 0,
  };

  // Search for config file
  for (const fileName of CONFIG_FILES) {
    const filePath = path.join(workingDir, fileName);
    if (fs.existsSync(filePath)) {
      try {
        config.instructions = fs.readFileSync(filePath, 'utf-8');
        config.configPath = filePath;
        break;
      } catch (error) {
        // Ignore read errors
      }
    }
  }

  // Also check parent directories (up to 3 levels)
  if (!config.configPath) {
    let currentDir = workingDir;
    for (let i = 0; i < 3; i++) {
      const parentDir = path.dirname(currentDir);
      if (parentDir === currentDir) break; // Reached root

      for (const fileName of CONFIG_FILES) {
        const filePath = path.join(parentDir, fileName);
        if (fs.existsSync(filePath)) {
          try {
            config.instructions = fs.readFileSync(filePath, 'utf-8');
            config.configPath = filePath;
            break;
          } catch (error) {
            // Ignore
          }
        }
      }

      if (config.configPath) break;
      currentDir = parentDir;
    }
  }

  // Get git info
  try {
    const gitDir = path.join(workingDir, '.git');
    if (fs.existsSync(gitDir)) {
      // Read current branch
      const headPath = path.join(gitDir, 'HEAD');
      if (fs.existsSync(headPath)) {
        const headContent = fs.readFileSync(headPath, 'utf-8').trim();
        const match = headContent.match(/ref: refs\/heads\/(.+)/);
        if (match) {
          config.gitBranch = match[1];
        }
      }

      // Count changes (simplified - just check if there are modifications)
      // In a real implementation, you'd run git status
    }
  } catch (error) {
    // Ignore git errors
  }

  return config;
}

/**
 * Get the system prompt enhancement from project config
 */
export function getProjectInstructions(config: ProjectConfig): string {
  if (!config.instructions) {
    return '';
  }

  return `
## Project-Specific Instructions

The following instructions are from the project's configuration file (${config.configPath}):

${config.instructions}

Please follow these project-specific guidelines when helping with this codebase.
`;
}

/**
 * Create a default BHARATHBUILD.md template
 */
export function createDefaultConfig(workingDir: string): string {
  const template = `# BharathBuild Project Configuration

This file contains project-specific instructions for BharathBuild AI assistant.

## Project Overview

<!-- Describe your project here -->

## Code Style

<!-- Define your coding standards -->
- Use TypeScript strict mode
- Follow ESLint rules
- Use meaningful variable names

## File Structure

<!-- Explain your project structure -->

## Important Notes

<!-- Add any important context for the AI -->

## Do Not

<!-- List things the AI should avoid -->
- Do not modify configuration files without asking
- Do not delete files without confirmation

## Preferred Libraries

<!-- List libraries you prefer to use -->

## Testing

<!-- Describe testing requirements -->
- All new functions should have unit tests
- Use Jest for testing
`;

  const filePath = path.join(workingDir, 'BHARATHBUILD.md');
  fs.writeFileSync(filePath, template, 'utf-8');
  return filePath;
}
