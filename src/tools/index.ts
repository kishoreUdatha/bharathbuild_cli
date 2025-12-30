/**
 * BharathBuild Tools Registry
 *
 * All tools available to the AI assistant
 */

import { Tool, ToolResult, setToolContext, getToolContext } from './types';
import { readTool } from './file-read';
import { writeTool, editTool } from './file-write';
import { bashTool } from './bash';
import { globTool, grepTool } from './search';
import { taskWriteTool, taskReadTool } from './task-manager';
import { listDirTool, webFetchTool, treeTool, diffTool, envTool } from './advanced-tools';

// Export all tools
export const tools: Tool[] = [
  // Core file tools
  readTool,
  writeTool,
  editTool,

  // Command execution
  bashTool,

  // Search tools
  globTool,
  grepTool,

  // Task management
  taskWriteTool,
  taskReadTool,

  // Advanced tools
  listDirTool,
  webFetchTool,
  treeTool,
  diffTool,
  envTool,
];

// Export tool map for quick lookup
export const toolMap: Map<string, Tool> = new Map(
  tools.map((tool) => [tool.name, tool])
);

// Execute a tool by name
export async function executeTool(
  name: string,
  input: Record<string, unknown>
): Promise<ToolResult> {
  const tool = toolMap.get(name);

  if (!tool) {
    return {
      success: false,
      output: '',
      error: `Unknown tool: ${name}`,
    };
  }

  try {
    return await tool.execute(input);
  } catch (error) {
    return {
      success: false,
      output: '',
      error: `Tool execution error: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

// Re-export types and utilities
export { Tool, ToolResult, setToolContext, getToolContext };

// Re-export task manager functions
export { getTasks, clearTasks, addTask, updateTaskStatus } from './task-manager';
