/**
 * BharathBuild - Advanced Tools
 *
 * Additional tools for enhanced functionality
 */

import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import * as http from 'http';
import { Tool, ToolResult, getToolContext } from './types';

/**
 * List Directory Tool
 * Lists contents of a directory with details
 */
export const listDirTool: Tool = {
  name: 'ListDir',
  description: 'List contents of a directory with file sizes and types.',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Directory path to list (default: current directory)',
      },
      all: {
        type: 'boolean',
        description: 'Include hidden files (default: false)',
      },
    },
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const dirPath = (input.path as string) || '.';
    const showAll = (input.all as boolean) || false;

    try {
      const context = getToolContext();
      const resolvedPath = path.isAbsolute(dirPath)
        ? dirPath
        : path.resolve(context.workingDirectory, dirPath);

      if (!fs.existsSync(resolvedPath)) {
        return {
          success: false,
          output: '',
          error: `Directory not found: ${resolvedPath}`,
        };
      }

      const stats = fs.statSync(resolvedPath);
      if (!stats.isDirectory()) {
        return {
          success: false,
          output: '',
          error: `Not a directory: ${resolvedPath}`,
        };
      }

      const entries = fs.readdirSync(resolvedPath);
      const filtered = showAll ? entries : entries.filter((e) => !e.startsWith('.'));

      const details = filtered.map((entry) => {
        const fullPath = path.join(resolvedPath, entry);
        try {
          const stat = fs.statSync(fullPath);
          const isDir = stat.isDirectory();
          const size = isDir ? '-' : formatSize(stat.size);
          const type = isDir ? 'd' : '-';
          return `${type} ${size.padStart(10)} ${entry}${isDir ? '/' : ''}`;
        } catch {
          return `? ${'-'.padStart(10)} ${entry}`;
        }
      });

      return {
        success: true,
        output: `Directory: ${resolvedPath}\n\n${details.join('\n')}`,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Error listing directory: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};

/**
 * Web Fetch Tool
 * Fetch content from a URL
 */
export const webFetchTool: Tool = {
  name: 'WebFetch',
  description: 'Fetch content from a URL. Useful for getting documentation, API responses, etc.',
  inputSchema: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'The URL to fetch',
      },
      method: {
        type: 'string',
        description: 'HTTP method (GET, POST, etc.)',
        enum: ['GET', 'POST', 'PUT', 'DELETE'],
      },
      headers: {
        type: 'object',
        description: 'HTTP headers to send',
      },
    },
    required: ['url'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const url = input.url as string;
    const method = (input.method as string) || 'GET';

    try {
      const response = await fetchUrl(url, method);

      // Truncate if too long
      const maxLength = 10000;
      const truncated = response.length > maxLength;
      const output = truncated ? response.slice(0, maxLength) + '\n... (truncated)' : response;

      return {
        success: true,
        output: output,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Fetch error: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};

/**
 * Tree Tool
 * Display directory structure as a tree
 */
export const treeTool: Tool = {
  name: 'Tree',
  description: 'Display directory structure as a tree.',
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Root directory path',
      },
      depth: {
        type: 'number',
        description: 'Maximum depth to display (default: 3)',
      },
      pattern: {
        type: 'string',
        description: 'File pattern to include (e.g., "*.ts")',
      },
    },
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const dirPath = (input.path as string) || '.';
    const maxDepth = (input.depth as number) || 3;
    const pattern = input.pattern as string | undefined;

    try {
      const context = getToolContext();
      const resolvedPath = path.isAbsolute(dirPath)
        ? dirPath
        : path.resolve(context.workingDirectory, dirPath);

      const tree = buildTree(resolvedPath, maxDepth, 0, pattern);

      return {
        success: true,
        output: tree,
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Error building tree: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};

/**
 * Diff Tool
 * Show differences between two files
 */
export const diffTool: Tool = {
  name: 'Diff',
  description: 'Show differences between two files or a file and provided content.',
  inputSchema: {
    type: 'object',
    properties: {
      file1: {
        type: 'string',
        description: 'First file path',
      },
      file2: {
        type: 'string',
        description: 'Second file path (or provide content2)',
      },
      content2: {
        type: 'string',
        description: 'Content to compare against file1',
      },
    },
    required: ['file1'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const file1 = input.file1 as string;
    const file2 = input.file2 as string | undefined;
    const content2 = input.content2 as string | undefined;

    try {
      const context = getToolContext();
      const path1 = path.isAbsolute(file1)
        ? file1
        : path.resolve(context.workingDirectory, file1);

      if (!fs.existsSync(path1)) {
        return {
          success: false,
          output: '',
          error: `File not found: ${path1}`,
        };
      }

      const content1 = fs.readFileSync(path1, 'utf-8');
      let compareContent: string;

      if (content2) {
        compareContent = content2;
      } else if (file2) {
        const path2 = path.isAbsolute(file2)
          ? file2
          : path.resolve(context.workingDirectory, file2);
        if (!fs.existsSync(path2)) {
          return {
            success: false,
            output: '',
            error: `File not found: ${path2}`,
          };
        }
        compareContent = fs.readFileSync(path2, 'utf-8');
      } else {
        return {
          success: false,
          output: '',
          error: 'Must provide either file2 or content2',
        };
      }

      const diff = simpleDiff(content1, compareContent);

      return {
        success: true,
        output: diff || 'Files are identical',
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: `Diff error: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  },
};

/**
 * Environment Tool
 * Get environment information
 */
export const envTool: Tool = {
  name: 'Environment',
  description: 'Get information about the current environment (OS, Node version, working directory, etc.)',
  inputSchema: {
    type: 'object',
    properties: {
      showEnvVars: {
        type: 'boolean',
        description: 'Show environment variables (default: false)',
      },
    },
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const showEnvVars = (input.showEnvVars as boolean) || false;

    const context = getToolContext();

    let output = `Environment Information:

Platform:        ${process.platform}
Architecture:    ${process.arch}
Node Version:    ${process.version}
Working Dir:     ${context.workingDirectory}
Home Dir:        ${process.env.HOME || process.env.USERPROFILE}
Shell:           ${process.env.SHELL || process.env.COMSPEC}
User:            ${process.env.USER || process.env.USERNAME}
`;

    if (showEnvVars) {
      output += '\nEnvironment Variables:\n';
      const safeVars = Object.entries(process.env)
        .filter(([key]) => !key.toLowerCase().includes('key') && !key.toLowerCase().includes('secret') && !key.toLowerCase().includes('token'))
        .slice(0, 20)
        .map(([key, value]) => `  ${key}=${value?.slice(0, 50)}${(value?.length || 0) > 50 ? '...' : ''}`);
      output += safeVars.join('\n');
    }

    return {
      success: true,
      output,
    };
  },
};

// Helper functions

function formatSize(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }

  return `${size.toFixed(1)}${units[unitIndex]}`;
}

function fetchUrl(url: string, method: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;

    const req = protocol.request(url, { method }, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data);
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${res.statusMessage}`));
        }
      });
    });

    req.on('error', reject);
    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    req.end();
  });
}

function buildTree(
  dirPath: string,
  maxDepth: number,
  currentDepth: number,
  pattern?: string,
  prefix: string = ''
): string {
  if (currentDepth >= maxDepth) {
    return '';
  }

  const ignoreDirs = ['node_modules', '.git', 'dist', 'build', '__pycache__'];
  let result = '';

  try {
    const entries = fs.readdirSync(dirPath).filter((e) => !e.startsWith('.'));
    const filtered = entries.filter((e) => !ignoreDirs.includes(e));

    filtered.forEach((entry, index) => {
      const fullPath = path.join(dirPath, entry);
      const isLast = index === filtered.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const newPrefix = prefix + (isLast ? '    ' : '│   ');

      try {
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory()) {
          result += `${prefix}${connector}${entry}/\n`;
          result += buildTree(fullPath, maxDepth, currentDepth + 1, pattern, newPrefix);
        } else {
          if (!pattern || matchPattern(entry, pattern)) {
            result += `${prefix}${connector}${entry}\n`;
          }
        }
      } catch {
        // Skip files we can't access
      }
    });
  } catch {
    // Skip directories we can't access
  }

  return result;
}

function matchPattern(filename: string, pattern: string): boolean {
  const regex = pattern
    .replace(/\./g, '\\.')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${regex}$`).test(filename);
}

function simpleDiff(content1: string, content2: string): string {
  const lines1 = content1.split('\n');
  const lines2 = content2.split('\n');
  const result: string[] = [];

  const maxLines = Math.max(lines1.length, lines2.length);

  for (let i = 0; i < maxLines; i++) {
    const line1 = lines1[i];
    const line2 = lines2[i];

    if (line1 === undefined) {
      result.push(`+ ${i + 1}: ${line2}`);
    } else if (line2 === undefined) {
      result.push(`- ${i + 1}: ${line1}`);
    } else if (line1 !== line2) {
      result.push(`- ${i + 1}: ${line1}`);
      result.push(`+ ${i + 1}: ${line2}`);
    }
  }

  return result.slice(0, 100).join('\n') + (result.length > 100 ? '\n... (more changes)' : '');
}
