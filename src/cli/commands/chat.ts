/**
 * BharathBuild CLI - Interactive Chat Command
 */

import * as readline from 'readline';
import { Conversation } from '../conversation';
import {
  printBanner,
  printWelcome,
  printError,
  printSuccess,
  printInfo,
  printDivider,
  colors,
} from '../ui/colors';
import { setToolContext } from '../../tools';
import { config, validateConfig, updateConfig } from '../../config/settings';

export interface ChatOptions {
  verbose?: boolean;
  model?: string;
}

export async function startChat(options: ChatOptions = {}): Promise<void> {
  // Validate configuration
  const validation = validateConfig();
  if (!validation.valid) {
    printError('Configuration error:');
    validation.errors.forEach((err) => console.log(colors.dim(`  - ${err}`)));
    console.log();
    printInfo('Set your API key:');
    console.log(colors.dim('  export ANTHROPIC_API_KEY=your-key-here'));
    console.log();
    process.exit(1);
  }

  // Set tool context
  setToolContext({
    workingDirectory: process.cwd(),
    verbose: options.verbose,
  });

  // Print welcome banner
  printBanner();
  printWelcome();

  // Show current config
  if (options.verbose) {
    printInfo(`Model: ${config.defaultModel}`);
    printInfo(`Working directory: ${process.cwd()}`);
    printInfo(`Proxy mode: ${true ? 'enabled' : 'disabled'}`);
    printDivider();
  }

  // Create conversation
  const conversation = new Conversation({
    verbose: options.verbose,
  });

  // Create readline interface
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: colors.user('You: '),
  });

  // Handle commands
  const handleCommand = async (command: string): Promise<boolean> => {
    const cmd = command.toLowerCase().trim();

    switch (cmd) {
      case '/help':
        printHelp();
        return true;

      case '/clear':
        conversation.clearHistory();
        console.clear();
        printBanner();
        printSuccess('Conversation cleared');
        return true;

      case '/exit':
      case '/quit':
        printSuccess('Goodbye!');
        rl.close();
        process.exit(0);

      case '/history':
        const history = conversation.getHistory();
        console.log(colors.info(`\nConversation history (${history.length} messages):`));
        history.forEach((msg, i) => {
          const preview = typeof msg.content === 'string'
            ? msg.content.slice(0, 50)
            : '[complex content]';
          console.log(colors.dim(`  ${i + 1}. [${msg.role}] ${preview}...`));
        });
        console.log();
        return true;

      case '/verbose':
        conversation.setVerbose(true);
        printSuccess('Verbose mode enabled');
        return true;

      case '/config':
        printConfig();
        return true;

      default:
        if (cmd.startsWith('/')) {
          printError(`Unknown command: ${cmd}`);
          printInfo('Type /help for available commands');
          return true;
        }
        return false;
    }
  };

  // Main input loop
  const promptUser = (): void => {
    rl.prompt();
  };

  rl.on('line', async (input) => {
    const trimmedInput = input.trim();

    if (!trimmedInput) {
      promptUser();
      return;
    }

    // Check for commands
    const isCommand = await handleCommand(trimmedInput);
    if (isCommand) {
      promptUser();
      return;
    }

    // Send message to AI
    try {
      await conversation.sendMessage(trimmedInput);
    } catch (error) {
      printError(error instanceof Error ? error.message : 'Unknown error');
    }

    promptUser();
  });

  rl.on('close', () => {
    console.log();
    printSuccess('Session ended');
    process.exit(0);
  });

  // Start prompting
  promptUser();
}

function printHelp(): void {
  console.log();
  console.log(colors.bold('BharathBuild CLI Commands:'));
  console.log();
  console.log(colors.highlight('  /help     ') + colors.dim('Show this help message'));
  console.log(colors.highlight('  /clear    ') + colors.dim('Clear conversation history'));
  console.log(colors.highlight('  /history  ') + colors.dim('Show conversation history'));
  console.log(colors.highlight('  /config   ') + colors.dim('Show current configuration'));
  console.log(colors.highlight('  /verbose  ') + colors.dim('Enable verbose mode'));
  console.log(colors.highlight('  /exit     ') + colors.dim('Exit the CLI'));
  console.log();
  console.log(colors.bold('Tips:'));
  console.log(colors.dim('  - Ask me to read, write, or edit files'));
  console.log(colors.dim('  - Ask me to run bash commands'));
  console.log(colors.dim('  - Ask me to search your codebase'));
  console.log();
}

function printConfig(): void {
  console.log();
  console.log(colors.bold('Current Configuration:'));
  console.log();
  console.log(colors.highlight('  Model:       ') + config.defaultModel);
  console.log(colors.highlight('  Max Tokens:  ') + config.maxTokens);
  console.log(colors.highlight('  Proxy Mode:  ') + (true ? 'enabled' : 'disabled'));
  if (true) {
    console.log(colors.highlight('  Proxy URL:   ') + config.bharathbuildApiUrl);
  }
  console.log(colors.highlight('  Config Dir:  ') + config.configDir);
  console.log(colors.highlight('  Working Dir: ') + process.cwd());
  console.log();
}
