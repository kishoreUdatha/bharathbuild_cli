/**
 * BharathBuild CLI - Agent Commands
 *
 * Commands for running specialized agents
 */

import { getAgentRunner, listAgents } from '../../agents';
import { setToolContext } from '../../tools';
import {
  printBanner,
  printError,
  printSuccess,
  printInfo,
  printDivider,
  colors,
} from '../ui/colors';
import { startSpinner, succeedSpinner, failSpinner } from '../ui/spinner';

export interface AgentOptions {
  verbose?: boolean;
}

/**
 * List all available agents
 */
export function listAvailableAgents(): void {
  printBanner();
  console.log(colors.bold('Available Agents:\n'));

  const agents = listAgents();

  agents.forEach((agent, index) => {
    console.log(colors.highlight(`  ${index + 1}. ${agent.name}`));
    console.log(colors.dim(`     ID: ${agent.id}`));
    console.log(colors.dim(`     ${agent.description}`));
    console.log(colors.dim(`     Tools: ${agent.tools.join(', ')}`));
    console.log();
  });

  console.log(colors.dim('Usage: bharathbuild agent <agent-id> "<prompt>"'));
  console.log(colors.dim('Example: bharathbuild agent code-reviewer "Review src/index.ts"'));
  console.log();
}

/**
 * Run an agent with a prompt
 */
export async function runAgent(
  agentId: string,
  prompt: string,
  options: AgentOptions = {}
): Promise<void> {
  // Set tool context
  setToolContext({
    workingDirectory: process.cwd(),
    verbose: options.verbose,
  });

  const runner = getAgentRunner();
  const agents = listAgents();
  const agent = agents.find((a) => a.id === agentId);

  if (!agent) {
    printError(`Agent not found: ${agentId}`);
    console.log();
    printInfo('Available agents:');
    agents.forEach((a) => {
      console.log(colors.dim(`  - ${a.id}: ${a.name}`));
    });
    process.exit(1);
  }

  console.log();
  console.log(colors.bold(`Running ${agent.name}...`));
  console.log(colors.dim(`Prompt: ${prompt}`));
  printDivider();

  const spinner = startSpinner('Agent is working...');

  try {
    const result = await runner.runAgent(
      agentId,
      prompt,
      { workingDirectory: process.cwd() },
      (message) => {
        spinner.text = message;
      }
    );

    if (result.success) {
      succeedSpinner('Agent completed successfully');
      console.log();
      console.log(result.output);
      console.log();
      printDivider();

      if (options.verbose && result.tokensUsed) {
        printInfo(`Tokens used: ${result.tokensUsed.input} input, ${result.tokensUsed.output} output`);
      }
      if (options.verbose && result.toolsUsed && result.toolsUsed.length > 0) {
        printInfo(`Tools used: ${result.toolsUsed.join(', ')}`);
      }
    } else {
      failSpinner('Agent failed');
      printError(result.error || 'Unknown error');
    }
  } catch (error) {
    failSpinner('Agent error');
    printError(error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

/**
 * Interactive agent selection
 */
export async function selectAndRunAgent(options: AgentOptions = {}): Promise<void> {
  const readline = await import('readline');
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (prompt: string): Promise<string> => {
    return new Promise((resolve) => {
      rl.question(prompt, resolve);
    });
  };

  printBanner();
  console.log(colors.bold('BharathBuild Agent Runner\n'));

  const agents = listAgents();

  console.log('Select an agent:\n');
  agents.forEach((agent, index) => {
    console.log(colors.highlight(`  ${index + 1}. ${agent.name}`));
    console.log(colors.dim(`     ${agent.description}\n`));
  });

  const selection = await question(colors.user('Enter agent number: '));
  const agentIndex = parseInt(selection) - 1;

  if (isNaN(agentIndex) || agentIndex < 0 || agentIndex >= agents.length) {
    printError('Invalid selection');
    rl.close();
    process.exit(1);
  }

  const selectedAgent = agents[agentIndex];
  console.log();
  printSuccess(`Selected: ${selectedAgent.name}`);
  console.log();

  const prompt = await question(colors.user('Enter your prompt: '));

  if (!prompt.trim()) {
    printError('Prompt cannot be empty');
    rl.close();
    process.exit(1);
  }

  rl.close();

  await runAgent(selectedAgent.id, prompt, options);
}
