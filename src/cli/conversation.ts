/**
 * BharathBuild CLI - Conversation Manager
 *
 * Handles the conversation loop, tool execution, and message history
 */

import { getClient, Message, ContentBlock, AssistantResponse } from '../api/anthropic';
import { tools, executeTool, ToolResult } from '../tools';
import {
  printAssistant,
  printToolUse,
  printToolResult,
  printError,
  printDivider,
  colors,
} from './ui/colors';
import { startSpinner, stopSpinner, succeedSpinner, failSpinner } from './ui/spinner';

export interface ConversationOptions {
  verbose?: boolean;
}

export class Conversation {
  private messages: Message[] = [];
  private client = getClient();
  private verbose: boolean;

  constructor(options: ConversationOptions = {}) {
    this.verbose = options.verbose || false;
  }

  async sendMessage(userMessage: string): Promise<void> {
    // Add user message to history
    this.messages.push({
      role: 'user',
      content: userMessage,
    });

    await this.processResponse();
  }

  private async processResponse(): Promise<void> {
    const spinner = startSpinner('Thinking...');

    try {
      const response = await this.client.chat(
        this.messages,
        tools,
        {
          onText: (text) => {
            stopSpinner();
            printAssistant(text);
          },
          onToolUse: (toolName, input) => {
            stopSpinner();
            console.log(); // New line after any text
            const description = this.getToolDescription(toolName, input);
            printToolUse(toolName, description);
          },
          onError: (error) => {
            failSpinner('Error');
            printError(error.message);
          },
        }
      );

      stopSpinner();

      // Add assistant response to history
      this.messages.push({
        role: 'assistant',
        content: response.content,
      });

      // Check if there are tool uses that need execution
      const toolUses = response.content.filter(
        (block) => block.type === 'tool_use'
      );

      if (toolUses.length > 0 && response.stopReason === 'tool_use') {
        // Execute tools and continue conversation
        await this.executeTools(toolUses);
      } else {
        // End of response
        console.log(); // New line at end
        printDivider();
      }

      // Print token usage if verbose
      if (this.verbose) {
        console.log(
          colors.dim(
            `\nTokens: ${response.usage.inputTokens} in / ${response.usage.outputTokens} out`
          )
        );
      }
    } catch (error) {
      stopSpinner();
      printError(
        error instanceof Error ? error.message : 'Unknown error occurred'
      );
    }
  }

  private async executeTools(toolUses: ContentBlock[]): Promise<void> {
    const toolResults: ContentBlock[] = [];

    for (const toolUse of toolUses) {
      if (toolUse.type !== 'tool_use' || !toolUse.name || !toolUse.id) continue;

      const spinner = startSpinner(`Executing ${toolUse.name}...`);

      try {
        const result = await executeTool(
          toolUse.name,
          toolUse.input as Record<string, unknown>
        );

        if (result.success) {
          succeedSpinner(`${toolUse.name} completed`);
        } else {
          failSpinner(`${toolUse.name} failed`);
        }

        printToolResult(result.success, result.error || result.output);

        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: result.success
            ? result.output
            : `Error: ${result.error}`,
        });
      } catch (error) {
        failSpinner(`${toolUse.name} error`);

        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        });
      }
    }

    // Add tool results to conversation
    this.messages.push({
      role: 'user',
      content: toolResults,
    });

    // Continue processing (get next response)
    console.log();
    await this.processResponse();
  }

  private getToolDescription(
    toolName: string,
    input: Record<string, unknown>
  ): string {
    switch (toolName) {
      case 'Read':
        return `Reading ${input.file_path}`;
      case 'Write':
        return `Writing to ${input.file_path}`;
      case 'Edit':
        return `Editing ${input.file_path}`;
      case 'Bash':
        return `Running: ${input.command}`;
      case 'Glob':
        return `Searching for ${input.pattern}`;
      case 'Grep':
        return `Searching for "${input.pattern}"`;
      default:
        return '';
    }
  }

  clearHistory(): void {
    this.messages = [];
  }

  getHistory(): Message[] {
    return [...this.messages];
  }

  setVerbose(verbose: boolean): void {
    this.verbose = verbose;
  }
}
