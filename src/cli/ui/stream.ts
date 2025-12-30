/**
 * BharathBuild CLI - Streaming Output (Claude Code Style)
 */

import { theme, icons } from './theme';

export class StreamingOutput {
  private currentLine: string = '';
  private isFirstChunk: boolean = true;
  private spinnerInterval: NodeJS.Timeout | null = null;
  private spinnerIndex: number = 0;

  /**
   * Start the thinking spinner
   */
  startThinking(): void {
    this.spinnerIndex = 0;
    process.stdout.write('\n');

    this.spinnerInterval = setInterval(() => {
      const spinner = icons.spinner[this.spinnerIndex % icons.spinner.length];
      process.stdout.write(`\r${theme.textDim(`  ${spinner} Thinking...`)}`);
      this.spinnerIndex++;
    }, 80);
  }

  /**
   * Stop the thinking spinner
   */
  stopThinking(): void {
    if (this.spinnerInterval) {
      clearInterval(this.spinnerInterval);
      this.spinnerInterval = null;
      process.stdout.write('\r\x1b[K'); // Clear line
    }
  }

  /**
   * Write a text chunk (streaming)
   */
  writeChunk(text: string): void {
    if (this.isFirstChunk) {
      this.stopThinking();
      process.stdout.write('\n  ');
      this.isFirstChunk = false;
    }

    // Handle newlines properly
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (i > 0) {
        process.stdout.write('\n  '); // Indent continuation
      }
      process.stdout.write(theme.text(lines[i]));
    }

    this.currentLine += text;
  }

  /**
   * End the current response
   */
  endResponse(): void {
    if (!this.isFirstChunk) {
      process.stdout.write('\n');
    }
    this.stopThinking();
    this.currentLine = '';
    this.isFirstChunk = true;
  }

  /**
   * Write a tool usage line
   */
  writeTool(toolName: string, params?: Record<string, unknown>): void {
    this.stopThinking();

    let description = '';
    switch (toolName) {
      case 'Read':
        description = `Reading ${theme.path(params?.file_path as string || '')}`;
        break;
      case 'Write':
        description = `Writing ${theme.path(params?.file_path as string || '')}`;
        break;
      case 'Edit':
        description = `Editing ${theme.path(params?.file_path as string || '')}`;
        break;
      case 'Bash':
        const cmd = (params?.command as string || '').slice(0, 50);
        description = `Running ${theme.command(cmd)}${(params?.command as string || '').length > 50 ? '...' : ''}`;
        break;
      case 'Glob':
        description = `Finding ${theme.code(params?.pattern as string || '')}`;
        break;
      case 'Grep':
        description = `Searching ${theme.code(params?.pattern as string || '')}`;
        break;
      case 'ListDir':
        description = `Listing ${theme.path(params?.path as string || '.')}`;
        break;
      case 'Tree':
        description = `Showing tree ${theme.path(params?.path as string || '.')}`;
        break;
      default:
        description = toolName;
    }

    console.log(theme.textDim(`\n  ${icons.tool} ${description}`));
  }

  /**
   * Write tool result
   */
  writeToolResult(success: boolean, output?: string): void {
    if (success) {
      // Show brief success or first line of output
      if (output) {
        const firstLine = output.split('\n')[0].slice(0, 60);
        console.log(theme.success(`  ${icons.success} `) + theme.textDim(firstLine));
      } else {
        console.log(theme.success(`  ${icons.success} Done`));
      }
    } else {
      console.log(theme.error(`  ${icons.error} Failed`));
    }
  }

  /**
   * Start thinking again (for tool result processing)
   */
  continueThinking(): void {
    this.isFirstChunk = true;
    this.startThinking();
  }
}

// Singleton
let streamInstance: StreamingOutput | null = null;

export function getStreamingOutput(): StreamingOutput {
  if (!streamInstance) {
    streamInstance = new StreamingOutput();
  }
  return streamInstance;
}
