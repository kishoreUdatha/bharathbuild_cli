import { spawn } from 'child_process';
import * as path from 'path';
import { Tool, ToolResult, getToolContext } from './types';

export const bashTool: Tool = {
  name: 'Bash',
  description: 'Execute a bash/shell command. Use this for running commands like git, npm, etc.',
  inputSchema: {
    type: 'object',
    properties: {
      command: {
        type: 'string',
        description: 'The command to execute',
      },
      description: {
        type: 'string',
        description: 'A short description of what the command does',
      },
      timeout: {
        type: 'number',
        description: 'Timeout in milliseconds (default: 120000)',
      },
    },
    required: ['command'],
  },
  execute: async (input: Record<string, unknown>): Promise<ToolResult> => {
    const command = input.command as string;
    const timeout = (input.timeout as number) || 120000;

    // Security check - block dangerous commands
    const dangerousPatterns = [
      /rm\s+-rf\s+[\/~]/i,
      /mkfs/i,
      /dd\s+if=/i,
      />\s*\/dev\/sd/i,
      /chmod\s+-R\s+777\s+\//i,
      /:(){ :|:& };:/,  // Fork bomb
    ];

    for (const pattern of dangerousPatterns) {
      if (pattern.test(command)) {
        return {
          success: false,
          output: '',
          error: 'This command has been blocked for safety reasons.',
        };
      }
    }

    const context = getToolContext();

    return new Promise((resolve) => {
      const isWindows = process.platform === 'win32';
      const shell = isWindows ? 'cmd.exe' : '/bin/bash';
      const shellArgs = isWindows ? ['/c', command] : ['-c', command];

      const proc = spawn(shell, shellArgs, {
        cwd: context.workingDirectory,
        env: { ...process.env },
        timeout,
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        const output = stdout + (stderr ? `\n${stderr}` : '');

        if (code === 0) {
          resolve({
            success: true,
            output: output || '(command completed with no output)',
          });
        } else {
          resolve({
            success: false,
            output: stdout,
            error: stderr || `Command exited with code ${code}`,
          });
        }
      });

      proc.on('error', (error) => {
        resolve({
          success: false,
          output: '',
          error: `Failed to execute command: ${error.message}`,
        });
      });

      // Handle timeout
      setTimeout(() => {
        proc.kill('SIGTERM');
        resolve({
          success: false,
          output: stdout,
          error: `Command timed out after ${timeout}ms`,
        });
      }, timeout);
    });
  },
};
