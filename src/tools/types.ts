/**
 * BharathBuild Tools Type Definitions
 */

export interface ToolInputSchema {
  type: 'object';
  properties: Record<string, {
    type: string;
    description: string;
    enum?: string[];
    items?: { type: string };
  }>;
  required?: string[];
}

export interface Tool {
  name: string;
  description: string;
  inputSchema: ToolInputSchema;
  execute: (input: Record<string, unknown>) => Promise<ToolResult>;
}

export interface ToolResult {
  success: boolean;
  output: string;
  error?: string;
}

export interface ToolContext {
  workingDirectory: string;
  verbose?: boolean;
}

// Global tool context
let toolContext: ToolContext = {
  workingDirectory: process.cwd(),
  verbose: false,
};

export function setToolContext(context: Partial<ToolContext>): void {
  toolContext = { ...toolContext, ...context };
}

export function getToolContext(): ToolContext {
  return toolContext;
}
