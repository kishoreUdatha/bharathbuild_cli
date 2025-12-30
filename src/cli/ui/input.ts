/**
 * BharathBuild CLI - Advanced Input Handler (Claude Code Style)
 */

import * as readline from 'readline';
import { EventEmitter } from 'events';
import { theme, getPrompt } from './theme';

export interface InputOptions {
  multiline?: boolean;
  history?: string[];
}

// Global abort controller for cancelling operations
export class AbortController extends EventEmitter {
  private _aborted: boolean = false;

  get aborted(): boolean {
    return this._aborted;
  }

  abort(): void {
    this._aborted = true;
    this.emit('abort');
  }

  reset(): void {
    this._aborted = false;
  }
}

// Singleton abort controller
let globalAbortController: AbortController | null = null;

export function getAbortController(): AbortController {
  if (!globalAbortController) {
    globalAbortController = new AbortController();
  }
  return globalAbortController;
}

export class InputHandler {
  private rl: readline.Interface;
  private history: string[] = [];
  private historyIndex: number = -1;
  private isProcessing: boolean = false;

  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    // Handle Ctrl+C gracefully
    this.rl.on('SIGINT', () => {
      if (this.isProcessing) {
        // Abort current operation
        this.abortCurrentOperation();
      } else {
        console.log();
        console.log(theme.textDim('  Use /exit to quit or Ctrl+C during operation to cancel'));
      }
    });

    // Setup raw mode for ESC key detection
    this.setupKeyListener();
  }

  /**
   * Setup raw key listener for ESC key
   */
  private setupKeyListener(): void {
    if (process.stdin.isTTY) {
      process.stdin.on('keypress', (_str: string, key: readline.Key) => {
        // ESC key pressed
        if (key && key.name === 'escape') {
          if (this.isProcessing) {
            this.abortCurrentOperation();
          }
        }
      });

      // Enable keypress events
      readline.emitKeypressEvents(process.stdin, this.rl);
    }
  }

  /**
   * Abort the current operation
   */
  private abortCurrentOperation(): void {
    const controller = getAbortController();
    controller.abort();
    console.log();
    console.log(theme.warning('  ⚠ Operation cancelled'));
    console.log();
    this.isProcessing = false;
  }

  /**
   * Set processing state
   */
  setProcessing(processing: boolean): void {
    this.isProcessing = processing;
    if (!processing) {
      // Reset abort controller for next operation
      getAbortController().reset();
    }
  }

  /**
   * Check if currently processing
   */
  getProcessing(): boolean {
    return this.isProcessing;
  }

  /**
   * Prompt for input with Claude Code style
   */
  async prompt(): Promise<string> {
    return new Promise((resolve) => {
      this.rl.question(getPrompt(), (answer) => {
        const trimmed = answer.trim();
        if (trimmed && trimmed !== this.history[this.history.length - 1]) {
          this.history.push(trimmed);
        }
        this.historyIndex = this.history.length;
        resolve(trimmed);
      });
    });
  }

  /**
   * Ask a yes/no confirmation
   */
  async confirm(message: string): Promise<boolean> {
    return new Promise((resolve) => {
      this.rl.question(
        theme.warning(`  ${message} `) + theme.textDim('(y/n) '),
        (answer) => {
          resolve(answer.toLowerCase().startsWith('y'));
        }
      );
    });
  }

  /**
   * Ask for input with a specific prompt
   */
  async ask(prompt: string): Promise<string> {
    return new Promise((resolve) => {
      this.rl.question(theme.textDim(`  ${prompt}: `), resolve);
    });
  }

  /**
   * Close the input handler
   */
  close(): void {
    this.rl.close();
  }

  /**
   * Pause input
   */
  pause(): void {
    this.rl.pause();
  }

  /**
   * Resume input
   */
  resume(): void {
    this.rl.resume();
  }
}

/**
 * Permission prompt for dangerous operations
 */
export async function askPermission(
  action: string,
  details?: string
): Promise<boolean> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    console.log();
    console.log(theme.warning(`  ⚠ Permission Required`));
    console.log(theme.text(`    ${action}`));
    if (details) {
      console.log(theme.textDim(`    ${details}`));
    }
    console.log();

    rl.question(
      theme.textDim('  Allow? ') + theme.text('[y]es / [n]o / [a]lways: '),
      (answer) => {
        rl.close();
        const lower = answer.toLowerCase().trim();
        resolve(lower === 'y' || lower === 'yes' || lower === 'a' || lower === 'always');
      }
    );
  });
}
