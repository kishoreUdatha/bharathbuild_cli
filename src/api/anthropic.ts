import Anthropic from '@anthropic-ai/sdk';
import { config, getApiKey, getApiUrl } from '../config/settings';
import { Tool, ToolResult } from '../tools/types';

export interface Message {
  role: 'user' | 'assistant';
  content: string | ContentBlock[];
}

export interface ContentBlock {
  type: 'text' | 'tool_use' | 'tool_result';
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string;
}

export interface StreamCallbacks {
  onText?: (text: string) => void;
  onToolUse?: (toolName: string, toolInput: Record<string, unknown>) => void;
  onToolResult?: (result: ToolResult) => void;
  onComplete?: (response: AssistantResponse) => void;
  onError?: (error: Error) => void;
}

export interface AssistantResponse {
  content: ContentBlock[];
  stopReason: string | null;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
}

export class BharathBuildClient {
  private client: Anthropic;
  private model: string;
  private maxTokens: number;

  constructor() {
    const apiKey = getApiKey();
    const baseURL = getApiUrl();

    this.client = new Anthropic({
      apiKey,
      baseURL,
    });

    this.model = config.defaultModel;
    this.maxTokens = config.maxTokens;
  }

  getSystemPrompt(): string {
    return `You are BharathBuild, an AI-powered coding assistant built to help developers with software engineering tasks.

You have access to tools that allow you to:
- Read and write files
- Execute bash commands
- Search codebases
- Edit existing files

## Guidelines

1. **Be helpful and concise**: Provide clear, actionable responses
2. **Use tools appropriately**: Read files before modifying them, verify commands before executing
3. **Be safe**: Don't execute destructive commands without confirmation
4. **Explain your actions**: Tell the user what you're doing and why

## Current Working Directory
You are operating in the user's current working directory. Always use absolute paths when possible.

## Tool Usage
- Use the Read tool to examine files before editing
- Use the Edit tool for making changes to existing files
- Use the Write tool only for creating new files
- Use the Bash tool for running commands
- Use the Glob tool to find files by pattern
- Use the Grep tool to search file contents

Remember: You are BharathBuild, helping developers build amazing software!`;
  }

  getToolDefinitions(tools: Tool[]): Anthropic.Tool[] {
    return tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.inputSchema as Anthropic.Tool['input_schema'],
    }));
  }

  async chat(
    messages: Message[],
    tools: Tool[],
    callbacks?: StreamCallbacks
  ): Promise<AssistantResponse> {
    const anthropicMessages = messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    })) as Anthropic.MessageParam[];

    const toolDefinitions = this.getToolDefinitions(tools);

    try {
      // Use streaming for real-time output
      const stream = this.client.messages.stream({
        model: this.model,
        max_tokens: this.maxTokens,
        system: this.getSystemPrompt(),
        messages: anthropicMessages,
        tools: toolDefinitions,
      });

      const contentBlocks: ContentBlock[] = [];
      let currentText = '';

      stream.on('text', (text) => {
        currentText += text;
        callbacks?.onText?.(text);
      });

      stream.on('contentBlock', (block) => {
        if (block.type === 'text') {
          contentBlocks.push({
            type: 'text',
            text: (block as Anthropic.TextBlock).text,
          });
        } else if (block.type === 'tool_use') {
          const toolBlock = block as Anthropic.ToolUseBlock;
          contentBlocks.push({
            type: 'tool_use',
            id: toolBlock.id,
            name: toolBlock.name,
            input: toolBlock.input as Record<string, unknown>,
          });
          callbacks?.onToolUse?.(toolBlock.name, toolBlock.input as Record<string, unknown>);
        }
      });

      const finalMessage = await stream.finalMessage();

      const response: AssistantResponse = {
        content: contentBlocks,
        stopReason: finalMessage.stop_reason,
        usage: {
          inputTokens: finalMessage.usage.input_tokens,
          outputTokens: finalMessage.usage.output_tokens,
        },
      };

      callbacks?.onComplete?.(response);
      return response;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      callbacks?.onError?.(err);
      throw err;
    }
  }

  async simpleChat(prompt: string): Promise<string> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: this.maxTokens,
      messages: [{ role: 'user', content: prompt }],
    });

    const textBlock = response.content.find((block) => block.type === 'text');
    return textBlock && 'text' in textBlock ? textBlock.text : '';
  }

  setModel(model: string): void {
    this.model = model;
  }

  setMaxTokens(maxTokens: number): void {
    this.maxTokens = maxTokens;
  }
}

// Singleton instance
let clientInstance: BharathBuildClient | null = null;

export function getClient(): BharathBuildClient {
  if (!clientInstance) {
    clientInstance = new BharathBuildClient();
  }
  return clientInstance;
}

export function resetClient(): void {
  clientInstance = null;
}
