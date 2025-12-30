/**
 * BharathBuild - Built-in Hooks
 *
 * Security and safety hooks enabled by default
 */

import { createHook, hookRegistry } from './registry';
import { HookContext, HookResult } from './types';

/**
 * Security Hook - Warns about dangerous patterns
 */
const securityHook = createHook(
  'security-guidance',
  'Security Guidance',
  'PreToolUse',
  async (context: HookContext): Promise<HookResult> => {
    const input = context.toolInput || {};

    // Check for dangerous bash commands
    if (context.toolName === 'Bash') {
      const cmd = (input.command as string || '').toLowerCase();

      // Command injection patterns
      if (cmd.includes('eval ') || cmd.includes('$(') || cmd.includes('`')) {
        return {
          allow: true,
          message: '⚠️ Command contains eval/subshell - potential injection risk',
        };
      }

      // Dangerous commands
      if (cmd.includes('rm -rf /') || cmd.includes('mkfs') || cmd.includes('dd if=')) {
        return {
          allow: false,
          message: 'Blocked: Extremely dangerous command detected',
        };
      }

      // Sudo without confirmation
      if (cmd.includes('sudo') && !cmd.includes('sudo -n')) {
        return {
          allow: true,
          message: '⚠️ Using sudo - ensure this is intentional',
        };
      }
    }

    // Check for writing sensitive files
    if (context.toolName === 'Write' || context.toolName === 'Edit') {
      const filePath = (input.file_path as string || '').toLowerCase();
      const content = (input.content as string || '').toLowerCase();

      // Secrets in code
      if (content.includes('api_key=') || content.includes('password=') ||
          content.includes('secret=') || content.includes('token=')) {
        return {
          allow: true,
          message: '⚠️ File may contain hardcoded secrets - consider using environment variables',
        };
      }

      // GitHub Actions injection
      if (filePath.includes('.github/workflows/')) {
        if (content.includes('${{') && (
          content.includes('github.event.issue.title') ||
          content.includes('github.event.issue.body') ||
          content.includes('github.event.comment.body')
        )) {
          return {
            allow: true,
            message: '⚠️ GitHub Actions workflow may be vulnerable to injection - use env: instead of inline ${{}}',
          };
        }
      }

      // SQL patterns
      if (content.includes('select ') && content.includes(' from ') &&
          (content.includes("' +") || content.includes("' +"))) {
        return {
          allow: true,
          message: '⚠️ Potential SQL injection - use parameterized queries',
        };
      }

      // XSS patterns
      if (content.includes('innerhtml') || content.includes('dangerouslysetinnerhtml')) {
        return {
          allow: true,
          message: '⚠️ Using innerHTML/dangerouslySetInnerHTML - ensure content is sanitized',
        };
      }

      // Eval patterns
      if (content.includes('eval(') || content.includes('new Function(')) {
        return {
          allow: true,
          message: '⚠️ Using eval/Function constructor - potential code injection risk',
        };
      }
    }

    return { allow: true };
  },
  {
    description: 'Warns about common security vulnerabilities (OWASP patterns)',
    enabled: true,
  }
);

/**
 * File Protection Hook - Prevents accidental overwrites
 */
const fileProtectionHook = createHook(
  'file-protection',
  'File Protection',
  'PreToolUse',
  async (context: HookContext): Promise<HookResult> => {
    if (context.toolName !== 'Write' && context.toolName !== 'Edit') {
      return { allow: true };
    }

    const filePath = (context.toolInput?.file_path as string || '').toLowerCase();

    // Protected files
    const protectedPatterns = [
      /\.git\//,
      /package-lock\.json$/,
      /yarn\.lock$/,
      /pnpm-lock\.yaml$/,
      /\.env\.production$/,
      /id_rsa/,
      /\.pem$/,
    ];

    for (const pattern of protectedPatterns) {
      if (pattern.test(filePath)) {
        return {
          allow: false,
          message: `Protected file: ${filePath} - modification blocked`,
        };
      }
    }

    return { allow: true };
  },
  {
    description: 'Prevents modification of critical files (lock files, keys, .git)',
    enabled: true,
  }
);

/**
 * Large File Warning Hook
 */
const largeFileHook = createHook(
  'large-file-warning',
  'Large File Warning',
  'PreToolUse',
  async (context: HookContext): Promise<HookResult> => {
    if (context.toolName !== 'Write') {
      return { allow: true };
    }

    const content = context.toolInput?.content as string || '';

    if (content.length > 50000) {
      return {
        allow: true,
        message: `Writing large file (${Math.round(content.length / 1024)}KB) - consider splitting`,
      };
    }

    return { allow: true };
  },
  {
    description: 'Warns when writing large files',
    enabled: true,
  }
);

/**
 * Git Commit Hook - Validates commit messages
 */
const gitCommitHook = createHook(
  'git-commit-validation',
  'Git Commit Validation',
  'PreToolUse',
  async (context: HookContext): Promise<HookResult> => {
    if (context.toolName !== 'Bash') {
      return { allow: true };
    }

    const cmd = context.toolInput?.command as string || '';

    // Check for git commit
    if (cmd.includes('git commit') && cmd.includes('-m')) {
      // Extract commit message
      const msgMatch = cmd.match(/-m\s*['"](.*?)['"]/);
      if (msgMatch) {
        const message = msgMatch[1];

        // Check for conventional commit format
        const conventionalPattern = /^(feat|fix|docs|style|refactor|test|chore|perf|ci|build|revert)(\(.+\))?: .+/;
        if (!conventionalPattern.test(message) && message.length > 0) {
          return {
            allow: true,
            message: 'Consider using conventional commit format: type(scope): description',
          };
        }

        // Check for too short messages
        if (message.length < 10) {
          return {
            allow: true,
            message: 'Commit message seems short - consider being more descriptive',
          };
        }
      }
    }

    return { allow: true };
  },
  {
    description: 'Validates git commit messages follow conventions',
    enabled: true,
  }
);

/**
 * Register all built-in hooks
 */
export function registerBuiltinHooks(): void {
  hookRegistry.add(securityHook);
  hookRegistry.add(fileProtectionHook);
  hookRegistry.add(largeFileHook);
  hookRegistry.add(gitCommitHook);
}

// Auto-register on import
registerBuiltinHooks();
