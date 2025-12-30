/**
 * BharathBuild CLI - Color Utilities
 */

import chalk from 'chalk';

// Brand colors
export const brand = {
  primary: chalk.hex('#4F46E5'),     // Indigo
  secondary: chalk.hex('#10B981'),   // Emerald
  accent: chalk.hex('#F59E0B'),      // Amber
};

// Semantic colors
export const colors = {
  // Status
  success: chalk.green,
  error: chalk.red,
  warning: chalk.yellow,
  info: chalk.blue,

  // UI Elements
  highlight: chalk.cyan,
  dim: chalk.gray,
  bold: chalk.bold,

  // Code
  code: chalk.cyan,
  path: chalk.blue,
  command: chalk.yellow,

  // BharathBuild branding
  logo: brand.primary.bold,
  assistant: brand.secondary,
  user: chalk.white.bold,
};

// Styled messages
export function printBanner(): void {
  console.log();
  console.log(colors.logo('  ╔══════════════════════════════════════╗'));
  console.log(colors.logo('  ║') + chalk.bold.white('        BharathBuild CLI v1.0.0       ') + colors.logo('║'));
  console.log(colors.logo('  ║') + chalk.gray('     AI-Powered Coding Assistant      ') + colors.logo('║'));
  console.log(colors.logo('  ╚══════════════════════════════════════╝'));
  console.log();
}

export function printWelcome(): void {
  console.log(colors.dim('Type your message to start chatting.'));
  console.log(colors.dim('Commands: /help, /clear, /exit, /config'));
  console.log();
}

export function printError(message: string): void {
  console.log(colors.error('✖ Error: ') + message);
}

export function printSuccess(message: string): void {
  console.log(colors.success('✔ ') + message);
}

export function printWarning(message: string): void {
  console.log(colors.warning('⚠ ') + message);
}

export function printInfo(message: string): void {
  console.log(colors.info('ℹ ') + message);
}

export function printToolUse(toolName: string, description?: string): void {
  console.log();
  console.log(colors.highlight(`▶ Using tool: ${toolName}`));
  if (description) {
    console.log(colors.dim(`  ${description}`));
  }
}

export function printToolResult(success: boolean, output: string): void {
  if (success) {
    console.log(colors.success('  ✔ Tool completed successfully'));
  } else {
    console.log(colors.error('  ✖ Tool failed'));
  }
  if (output && output.length < 500) {
    console.log(colors.dim(`  ${output.split('\n').join('\n  ')}`));
  }
}

export function printAssistant(text: string): void {
  process.stdout.write(colors.assistant(text));
}

export function printUser(text: string): void {
  console.log(colors.user('You: ') + text);
}

export function printDivider(): void {
  console.log(colors.dim('─'.repeat(50)));
}
