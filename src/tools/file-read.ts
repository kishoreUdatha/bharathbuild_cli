import * as fs from 'fs';
import * as path from 'path';
import { Tool, ToolResult, getToolContext } from './types';

export const readTool: Tool = {
  name: 'Read',
  description: 'Read the contents of a file. Supports text files, and shows line numbers.',
  inputSchema: {
    type: 'object',
    properties: {
      file_path: {
        type: 'string',
        description: 'The absolute path to the file to read',
      },
      offset: {
        type: 'number',
        description: 'The line number to start reading from (optional)',
      },
      limit: {
        type: 'number',
        description: 'The number of lines to read (optional)',
      },
    },
    required: ['file_path'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const filePath = input.file_path as string;
    const offset = (input.offset as number) || 0;
    const limit = (input.limit as number) || 2000;

    try {
      // Resolve path
      const context = getToolContext();
      const resolvedPath = path.isAbsolute(filePath)
        ? filePath
        : path.resolve(context.workingDirectory, filePath);

      // Check if file exists
      if (!fs.existsSync(resolvedPath)) {
        return {
          success: false,
          output: '',
          error: `File not found: ${resolvedPath}`,
        };
      }

      // Check if it's a file
      const stats = fs.statSync(resolvedPath);
      if (stats.isDirectory()) {
        return {
          success: false,
          output: '',
          error: `Path is a directory, not a file: ${resolvedPath}`,
        };
      }

      // Read file content
      const content = fs.readFileSync(resolvedPath, 'utf-8');
      const lines = content.split('\n');

      // Apply offset and limit
      const startLine = Math.max(0, offset);
      const endLine = Math.min(lines.length, startLine + limit);
      const selectedLines = lines.slice(startLine, endLine);

      // Format with line numbers
      const numberedLines = selectedLines.map((line, index) => {
        const lineNum = startLine + index + 1;
        const paddedNum = lineNum.toString().padStart(6, ' ');
        return `${paddedNum}\t${line}`;
      });

      const output = numberedLines.join('\n');

      return {
        success: true,
        output: output || '(empty file)',
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Error reading file: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};
