#!/usr/bin/env node

/**
 * BharathBuild CLI
 *
 * AI-Powered Coding Assistant (Claude Code Style)
 *
 * Usage:
 *   bharathbuild                    Start interactive session
 *   bharathbuild "your question"    Ask a quick question
 *   bharathbuild agent <id>         Run a specialized agent
 *   bharathbuild --help             Show help
 */

import { Command } from 'commander';
import { Session } from './cli/session';
import { listAvailableAgents, runAgent, selectAndRunAgent } from './cli/commands/agents';
import { showGitStatus, showRecentCommits } from './cli/commands/git';
import { theme, printWelcomeBanner, printError, printInfo } from './cli/ui/theme';
import { config } from './config/settings';
import { getApiKey } from './config/settings';
import { getClient } from './api/anthropic';
import { setToolContext, tools } from './tools';

const VERSION = '1.0.0';

const program = new Command();

program
  .name('bharathbuild')
  .alias('bb')
  .description('BharathBuild - AI-Powered Coding Assistant')
  .version(VERSION);

// Default command - interactive session
program
  .argument('[prompt]', 'Quick prompt to send')
  .option('-v, --verbose', 'Show detailed output')
  .option('-c, --compact', 'Use compact mode')
  .option('-m, --model <model>', 'Specify model to use')
  .option('--print', 'Print response and exit (no interactive)')
  .action(async (prompt, options) => {
    try {
      if (prompt && options.print) {
        // Quick question mode
        await handleQuickQuestion(prompt, options);
      } else if (prompt) {
        // Start session with initial prompt
        const session = new Session({
          verbose: options.verbose,
          compact: options.compact,
          model: options.model,
        });
        // TODO: Send initial prompt
        await session.start();
      } else {
        // Interactive session
        const session = new Session({
          verbose: options.verbose,
          compact: options.compact,
          model: options.model,
        });
        await session.start();
      }
    } catch (error) {
      printError(error instanceof Error ? error.message : 'Unknown error');
      process.exit(1);
    }
  });

// Agent commands
program
  .command('agent [agentId] [prompt]')
  .description('Run a specialized agent')
  .option('-v, --verbose', 'Show detailed output')
  .option('-i, --interactive', 'Interactive agent selection')
  .action(async (agentId, prompt, options) => {
    try {
      if (options.interactive || (!agentId && !prompt)) {
        await selectAndRunAgent({ verbose: options.verbose });
      } else if (agentId && prompt) {
        await runAgent(agentId, prompt, { verbose: options.verbose });
      } else {
        printError('Usage: bharathbuild agent <agent-id> "<prompt>"');
        process.exit(1);
      }
    } catch (error) {
      printError(error instanceof Error ? error.message : 'Unknown error');
      process.exit(1);
    }
  });

// List agents
program
  .command('agents')
  .description('List available agents')
  .action(() => {
    listAvailableAgents();
  });

// List tools
program
  .command('tools')
  .description('List available tools')
  .action(() => {
    printWelcomeBanner();
    console.log(theme.brand('  Available Tools\n'));

    tools.forEach((tool, index) => {
      console.log(`  ${theme.highlight((index + 1).toString().padStart(2))}. ${theme.text(tool.name)}`);
      console.log(theme.textDim(`      ${tool.description}`));
      console.log();
    });
  });

// Git status
program
  .command('status')
  .alias('st')
  .description('Show git status')
  .action(async () => {
    await showGitStatus();
  });

// Git log
program
  .command('log')
  .description('Show recent commits')
  .option('-n, --number <n>', 'Number of commits', '5')
  .action(async (options) => {
    await showRecentCommits(parseInt(options.number));
  });

// Config command
program
  .command('config')
  .description('Show or manage configuration')
  .action(() => {
    printWelcomeBanner();
    console.log(theme.brand('  Configuration\n'));
    console.log(`  ${theme.highlight('Model:')}         ${config.defaultModel}`);
    console.log(`  ${theme.highlight('Max Tokens:')}    ${config.maxTokens}`);
    console.log(`  ${theme.highlight('Proxy Mode:')}    ${true ? 'enabled' : 'disabled'}`);
    console.log(`  ${theme.highlight('Config Dir:')}    ${config.configDir}`);
    console.log();
    console.log(theme.textDim('  Environment:'));
    console.log(`  ${theme.textDim('ANTHROPIC_API_KEY:')}     ${getApiKey() ? '✓ set' : '✗ not set'}`);
    console.log(`  ${theme.textDim('BHARATHBUILD_API_URL:')}  ${config.bharathbuildApiUrl || 'not set'}`);
    console.log();
  });

// Init command - create BHARATHBUILD.md
program
  .command('init')
  .description('Initialize BharathBuild in current project')
  .action(async () => {
    const { createDefaultConfig } = await import('./cli/project-config');
    const filePath = createDefaultConfig(process.cwd());
    console.log();
    console.log(theme.success('  ✓ ') + `Created ${theme.path(filePath)}`);
    console.log();
    printInfo('Edit this file to customize BharathBuild for your project');
    console.log();
  });

// Version with style
program
  .command('version')
  .description('Show version')
  .action(() => {
    console.log();
    console.log(theme.brand('  ⚡ BharathBuild'));
    console.log(theme.textDim(`  Version ${VERSION}`));
    console.log(theme.textDim(`  Node.js ${process.version}`));
    console.log(theme.textDim(`  Platform ${process.platform}-${process.arch}`));
    console.log();
  });

/**
 * Handle quick question (non-interactive)
 */
async function handleQuickQuestion(
  prompt: string,
  options: { verbose?: boolean; model?: string }
): Promise<void> {
  setToolContext({
    workingDirectory: process.cwd(),
    verbose: options.verbose,
  });

  const client = getClient();
  if (options.model) {
    client.setModel(options.model);
  }

  console.log(theme.textDim('\n  Processing...\n'));

  try {
    const response = await client.simpleChat(prompt);
    console.log(`  ${response.split('\n').join('\n  ')}`);
    console.log();
  } catch (error) {
    printError(error instanceof Error ? error.message : 'Request failed');
    process.exit(1);
  }
}

// Parse and run
program.parse();
