import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';
import { Tool, ToolResult, getToolContext } from './types';

export const globTool: Tool = {
  name: 'Glob',
  description: 'Find files matching a glob pattern (e.g., "**/*.ts", "src/**/*.js")',
  inputSchema: {
    type: 'object',
    properties: {
      pattern: {
        type: 'string',
        description: 'The glob pattern to match files against',
      },
      path: {
        type: 'string',
        description: 'The directory to search in (default: current directory)',
      },
    },
    required: ['pattern'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const pattern = input.pattern as string;
    const searchPath = input.path as string | undefined;

    try {
      const context = getToolContext();
      const cwd = searchPath
        ? path.isAbsolute(searchPath)
          ? searchPath
          : path.resolve(context.workingDirectory, searchPath)
        : context.workingDirectory;

      const files = await glob(pattern, {
        cwd,
        nodir: true,
        ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**'],
      });

      if (files.length === 0) {
        return {
          success: true,
          output: 'No files found matching the pattern.',
        };
      }

      // Sort by modification time (newest first)
      const filesWithStats = files.map((file) => {
        const fullPath = path.join(cwd, file);
        try {
          const stats = fs.statSync(fullPath);
          return { file, mtime: stats.mtime };
        } catch {
          return { file, mtime: new Date(0) };
        }
      });

      filesWithStats.sort((a, b) => b.mtime.getTime() - a.mtime.getTime());

      const output = filesWithStats
        .slice(0, 100) // Limit to 100 files
        .map((f) => f.file)
        .join('\n');

      return {
        success: true,
        output: `Found ${files.length} files:\n${output}${files.length > 100 ? '\n... (truncated)' : ''}`,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Error searching files: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};

export const grepTool: Tool = {
  name: 'Grep',
  description: 'Search for a pattern in files. Returns matching lines with file paths and line numbers.',
  inputSchema: {
    type: 'object',
    properties: {
      pattern: {
        type: 'string',
        description: 'The regex pattern to search for',
      },
      path: {
        type: 'string',
        description: 'File or directory to search in (default: current directory)',
      },
      glob: {
        type: 'string',
        description: 'Glob pattern to filter files (e.g., "*.ts")',
      },
      output_mode: {
        type: 'string',
        description: 'Output mode: "content" (show matches), "files_with_matches" (show file paths only)',
        enum: ['content', 'files_with_matches'],
      },
    },
    required: ['pattern'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const pattern = input.pattern as string;
    const searchPath = input.path as string | undefined;
    const fileGlob = (input.glob as string) || '**/*';
    const outputMode = (input.output_mode as string) || 'files_with_matches';

    try {
      const context = getToolContext();
      const cwd = searchPath
        ? path.isAbsolute(searchPath)
          ? searchPath
          : path.resolve(context.workingDirectory, searchPath)
        : context.workingDirectory;

      const regex = new RegExp(pattern, 'gi');

      // Find files
      const files = await glob(fileGlob, {
        cwd,
        nodir: true,
        ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**', '**/*.min.js'],
      });

      const results: string[] = [];
      const matchingFiles: string[] = [];

      for (const file of files.slice(0, 1000)) {
        const fullPath = path.join(cwd, file);

        try {
          const stats = fs.statSync(fullPath);
          if (stats.size > 1024 * 1024) continue; // Skip files > 1MB

          const content = fs.readFileSync(fullPath, 'utf-8');
          const lines = content.split('\n');

          let hasMatch = false;

          lines.forEach((line, index) => {
            if (regex.test(line)) {
              hasMatch = true;
              if (outputMode === 'content') {
                results.push(`${file}:${index + 1}: ${line.trim()}`);
              }
              regex.lastIndex = 0; // Reset regex state
            }
          });

          if (hasMatch) {
            matchingFiles.push(file);
          }
        } catch {
          // Skip files that can't be read
        }
      }

      if (outputMode === 'files_with_matches') {
        if (matchingFiles.length === 0) {
          return {
            success: true,
            output: 'No matches found.',
          };
        }
        return {
          success: true,
          output: `Found matches in ${matchingFiles.length} files:\n${matchingFiles.join('\n')}`,
        };
      }

      if (results.length === 0) {
        return {
          success: true,
          output: 'No matches found.',
        };
      }

      const truncated = results.length > 50;
      const output = results.slice(0, 50).join('\n');

      return {
        success: true,
        output: `Found ${results.length} matches:\n${output}${truncated ? '\n... (truncated)' : ''}`,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Error searching: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};
