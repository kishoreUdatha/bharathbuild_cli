/**
 * BharathBuild CLI - Theme & Styling (Claude Code Style)
 */

import chalk from 'chalk';

// Claude Code-like color scheme
export const theme = {
  // Primary colors
  primary: chalk.hex('#7C3AED'),      // Purple (like Claude)
  secondary: chalk.hex('#06B6D4'),    // Cyan
  accent: chalk.hex('#F59E0B'),       // Amber

  // Status colors
  success: chalk.hex('#10B981'),      // Green
  error: chalk.hex('#EF4444'),        // Red
  warning: chalk.hex('#F59E0B'),      // Amber
  info: chalk.hex('#3B82F6'),         // Blue

  // Text colors
  text: chalk.white,
  textDim: chalk.gray,
  textMuted: chalk.hex('#6B7280'),

  // Special
  highlight: chalk.cyan,
  code: chalk.hex('#A78BFA'),
  path: chalk.hex('#60A5FA'),
  command: chalk.yellow,

  // Branding
  brand: chalk.hex('#7C3AED').bold,
  brandDim: chalk.hex('#7C3AED'),
};

// Icons (Claude Code style)
export const icons = {
  prompt: '❯',
  thinking: '●',
  success: '✓',
  error: '✗',
  warning: '⚠',
  info: 'ℹ',
  tool: '⚡',
  file: '📄',
  folder: '📁',
  git: '⎇',
  arrow: '→',
  bullet: '•',
  spinner: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'],
};

// Box drawing characters
export const box = {
  topLeft: '╭',
  topRight: '╮',
  bottomLeft: '╰',
  bottomRight: '╯',
  horizontal: '─',
  vertical: '│',
  teeRight: '├',
  teeLeft: '┤',
};

/**
 * Print the Claude Code-style welcome banner
 */
export function printWelcomeBanner(): void {
  const version = '1.0.0';
  const width = 50;

  console.log();
  console.log(theme.brandDim(`  ${box.topLeft}${'─'.repeat(width)}${box.topRight}`));
  console.log(theme.brandDim(`  ${box.vertical}`) + ' '.repeat(width) + theme.brandDim(box.vertical));
  console.log(
    theme.brandDim(`  ${box.vertical}`) +
    centerText(theme.brand(' ⚡ BharathBuild '), width) +
    theme.brandDim(box.vertical)
  );
  console.log(
    theme.brandDim(`  ${box.vertical}`) +
    centerText(theme.textDim(`v${version}`), width) +
    theme.brandDim(box.vertical)
  );
  console.log(theme.brandDim(`  ${box.vertical}`) + ' '.repeat(width) + theme.brandDim(box.vertical));
  console.log(theme.brandDim(`  ${box.bottomLeft}${'─'.repeat(width)}${box.bottomRight}`));
  console.log();
}

/**
 * Print compact welcome (for subsequent sessions)
 */
export function printCompactWelcome(): void {
  console.log();
  console.log(theme.brand('  ⚡ BharathBuild') + theme.textDim(' - AI Coding Assistant'));
  console.log(theme.textDim('  Type /help for commands, /exit to quit'));
  console.log();
}

/**
 * Print the prompt
 */
export function getPrompt(): string {
  return theme.primary(`${icons.prompt} `);
}

/**
 * Print assistant thinking indicator
 */
export function printThinking(): void {
  process.stdout.write(theme.textDim(`\n${icons.thinking} Thinking...`));
}

/**
 * Clear the thinking indicator
 */
export function clearThinking(): void {
  process.stdout.write('\r\x1b[K'); // Clear line
}

/**
 * Print tool usage in Claude Code style
 */
export function printToolUsage(toolName: string, params?: Record<string, unknown>): void {
  let description = '';

  switch (toolName) {
    case 'Read':
      description = `Reading ${theme.path(params?.file_path as string || 'file')}`;
      break;
    case 'Write':
      description = `Writing ${theme.path(params?.file_path as string || 'file')}`;
      break;
    case 'Edit':
      description = `Editing ${theme.path(params?.file_path as string || 'file')}`;
      break;
    case 'Bash':
      description = `Running ${theme.command(truncate(params?.command as string || '', 50))}`;
      break;
    case 'Glob':
      description = `Searching for ${theme.code(params?.pattern as string || 'pattern')}`;
      break;
    case 'Grep':
      description = `Searching "${theme.code(params?.pattern as string || '')}"`;
      break;
    default:
      description = `Using ${toolName}`;
  }

  console.log(theme.textDim(`  ${icons.tool} ${description}`));
}

/**
 * Print tool result in Claude Code style
 */
export function printToolResult(success: boolean, brief?: string): void {
  if (success) {
    if (brief) {
      console.log(theme.success(`  ${icons.success} `) + theme.textDim(truncate(brief, 60)));
    }
  } else {
    console.log(theme.error(`  ${icons.error} Failed`));
  }
}

/**
 * Print a divider
 */
export function printDivider(): void {
  console.log(theme.textDim('  ' + '─'.repeat(48)));
}

/**
 * Print cost/token summary (Claude Code style)
 */
export function printTokenSummary(inputTokens: number, outputTokens: number): void {
  const cost = estimateCost(inputTokens, outputTokens);
  console.log();
  console.log(
    theme.textDim(`  Tokens: ${inputTokens.toLocaleString()} in, ${outputTokens.toLocaleString()} out`) +
    theme.textDim(` • Cost: ~$${cost.toFixed(4)}`)
  );
}

/**
 * Print git status line
 */
export function printGitStatus(branch: string, changes?: number): void {
  let status = theme.textDim(`  ${icons.git} `) + theme.secondary(branch);
  if (changes && changes > 0) {
    status += theme.warning(` [${changes} changes]`);
  }
  console.log(status);
}

/**
 * Print working directory
 */
export function printWorkingDir(dir: string): void {
  console.log(theme.textDim(`  ${icons.folder} `) + theme.path(truncatePath(dir, 45)));
}

/**
 * Print help in Claude Code style
 */
export function printHelp(): void {
  console.log();
  console.log(theme.brand('  Commands'));
  console.log();

  const commands = [
    ['/help', 'Show this help'],
    ['/login', 'Login to BharathBuild'],
    ['/logout', 'Logout from BharathBuild'],
    ['/whoami', 'Show current login status'],
    ['/clear', 'Clear conversation'],
    ['/commit', 'Smart commit with AI message'],
    ['/pr', 'Commit, push & create PR'],
    ['/compact', 'Toggle compact mode'],
    ['/model', 'Change model'],
    ['/config', 'Show configuration'],
    ['/hooks', 'Show registered hooks'],
    ['/plugins', 'List installed plugins'],
    ['/plugin', 'Plugin management commands'],
    ['/history', 'Show conversation history'],
    ['/cost', 'Show token usage & cost'],
    ['/init', 'Create BHARATHBUILD.md'],
    ['/exit', 'Exit BharathBuild'],
  ];

  commands.forEach(([cmd, desc]) => {
    console.log(`  ${theme.highlight(cmd.padEnd(12))} ${theme.textDim(desc)}`);
  });

  console.log();
  console.log(theme.brand('  Tips'));
  console.log();
  console.log(theme.textDim('  • Ask me to read, write, or edit files'));
  console.log(theme.textDim('  • Ask me to run shell commands'));
  console.log(theme.textDim('  • Ask me to search your codebase'));
  console.log(theme.textDim('  • Use /commit for AI-powered git commits'));
  console.log();
}

/**
 * Print error message
 */
export function printError(message: string): void {
  console.log(theme.error(`  ${icons.error} ${message}`));
}

/**
 * Print success message
 */
export function printSuccess(message: string): void {
  console.log(theme.success(`  ${icons.success} ${message}`));
}

/**
 * Print warning message
 */
export function printWarning(message: string): void {
  console.log(theme.warning(`  ${icons.warning} ${message}`));
}

/**
 * Print info message
 */
export function printInfo(message: string): void {
  console.log(theme.info(`  ${icons.info} ${message}`));
}

// Helper functions

function centerText(text: string, width: number): string {
  const plainText = text.replace(/\x1b\[[0-9;]*m/g, ''); // Remove ANSI codes for length
  const padding = Math.max(0, Math.floor((width - plainText.length) / 2));
  return ' '.repeat(padding) + text + ' '.repeat(width - padding - plainText.length);
}

function truncate(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen - 3) + '...';
}

function truncatePath(path: string, maxLen: number): string {
  if (path.length <= maxLen) return path;
  const parts = path.split(/[/\\]/);
  if (parts.length <= 2) return truncate(path, maxLen);
  return '...' + path.slice(-(maxLen - 3));
}

function estimateCost(inputTokens: number, outputTokens: number): number {
  // Claude Sonnet pricing (approximate)
  const inputCost = (inputTokens / 1000000) * 3;
  const outputCost = (outputTokens / 1000000) * 15;
  return inputCost + outputCost;
}
