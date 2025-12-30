import * as fs from 'fs';
import * as path from 'path';
import { Tool, ToolResult, getToolContext } from './types';

export const writeTool: Tool = {
  name: 'Write',
  description: 'Write content to a file. Creates the file if it does not exist, overwrites if it does.',
  inputSchema: {
    type: 'object',
    properties: {
      file_path: {
        type: 'string',
        description: 'The absolute path to the file to write',
      },
      content: {
        type: 'string',
        description: 'The content to write to the file',
      },
    },
    required: ['file_path', 'content'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const filePath = input.file_path as string;
    const content = input.content as string;

    try {
      const context = getToolContext();
      const resolvedPath = path.isAbsolute(filePath)
        ? filePath
        : path.resolve(context.workingDirectory, filePath);

      // Ensure directory exists
      const dir = path.dirname(resolvedPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Write file
      fs.writeFileSync(resolvedPath, content, 'utf-8');

      return {
        success: true,
        output: `Successfully wrote ${content.length} characters to ${resolvedPath}`,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Error writing file: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};

export const editTool: Tool = {
  name: 'Edit',
  description: 'Edit a file by replacing a specific string with another string.',
  inputSchema: {
    type: 'object',
    properties: {
      file_path: {
        type: 'string',
        description: 'The absolute path to the file to edit',
      },
      old_string: {
        type: 'string',
        description: 'The exact string to find and replace',
      },
      new_string: {
        type: 'string',
        description: 'The string to replace it with',
      },
      replace_all: {
        type: 'boolean',
        description: 'Whether to replace all occurrences (default: false)',
      },
    },
    required: ['file_path', 'old_string', 'new_string'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const filePath = input.file_path as string;
    const oldString = input.old_string as string;
    const newString = input.new_string as string;
    const replaceAll = (input.replace_all as boolean) || false;

    try {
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

      // Read current content
      const content = fs.readFileSync(resolvedPath, 'utf-8');

      // Check if old_string exists
      if (!content.includes(oldString)) {
        return {
          success: false,
          output: '',
          error: `The string to replace was not found in the file. Make sure you're using the exact string including whitespace.`,
        };
      }

      // Count occurrences
      const occurrences = content.split(oldString).length - 1;

      // Check for uniqueness if not replacing all
      if (!replaceAll && occurrences > 1) {
        return {
          success: false,
          output: '',
          error: `The string appears ${occurrences} times in the file. Use replace_all=true to replace all occurrences, or provide a more specific string.`,
        };
      }

      // Perform replacement
      let newContent: string;
      if (replaceAll) {
        newContent = content.split(oldString).join(newString);
      } else {
        newContent = content.replace(oldString, newString);
      }

      // Write back
      fs.writeFileSync(resolvedPath, newContent, 'utf-8');

      const replacedCount = replaceAll ? occurrences : 1;
      return {
        success: true,
        output: `Successfully replaced ${replacedCount} occurrence(s) in ${resolvedPath}`,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Error editing file: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};
