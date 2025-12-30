/**
 * BharathBuild - Hook Registry
 *
 * Manages and executes hooks for event-driven automation
 */

import { Hook, HookEvent, HookContext, HookResult, HookRegistry } from './types';
import { theme } from '../cli/ui/theme';

class HookRegistryImpl implements HookRegistry {
  hooks: Map<string, Hook> = new Map();

  add(hook: Hook): void {
    this.hooks.set(hook.id, hook);
  }

  remove(hookId: string): void {
    this.hooks.delete(hookId);
  }

  getByEvent(event: HookEvent): Hook[] {
    return Array.from(this.hooks.values())
      .filter((hook) => hook.event === event && hook.enabled);
  }

  async execute(context: HookContext): Promise<HookResult> {
    const hooks = this.getByEvent(context.event);

    if (hooks.length === 0) {
      return { allow: true };
    }

    for (const hook of hooks) {
      // Check matcher conditions
      if (!this.matchesConditions(hook, context)) {
        continue;
      }

      try {
        const result = await hook.handler(context);

        // If any hook blocks, stop execution
        if (!result.allow) {
          console.log(theme.warning(`\n  ⚠ Hook "${hook.name}" blocked this action`));
          if (result.message) {
            console.log(theme.textDim(`    ${result.message}`));
          }
          return result;
        }

        // Apply any modifications
        if (result.modifiedInput && context.toolInput) {
          Object.assign(context.toolInput, result.modifiedInput);
        }

        // Show messages
        if (result.message) {
          console.log(theme.info(`\n  ℹ ${hook.name}: ${result.message}`));
        }
      } catch (error) {
        console.log(theme.error(`\n  ✗ Hook "${hook.name}" failed: ${error}`));
      }
    }

    return { allow: true };
  }

  private matchesConditions(hook: Hook, context: HookContext): boolean {
    const matcher = hook.matcher;
    if (!matcher) return true;

    // Match tool names
    if (matcher.toolNames && context.toolName) {
      if (!matcher.toolNames.includes(context.toolName)) {
        return false;
      }
    }

    // Match tool input patterns
    if (matcher.toolInputPattern && context.toolInput) {
      const inputStr = JSON.stringify(context.toolInput);
      if (!matcher.toolInputPattern.test(inputStr)) {
        return false;
      }
    }

    // Match file patterns
    if (matcher.filePattern && context.toolInput) {
      const filePath = context.toolInput.file_path as string;
      if (filePath && !matcher.filePattern.test(filePath)) {
        return false;
      }
    }

    // Match command patterns
    if (matcher.commandPattern && context.toolInput) {
      const command = context.toolInput.command as string;
      if (command && !matcher.commandPattern.test(command)) {
        return false;
      }
    }

    return true;
  }
}

// Singleton registry
export const hookRegistry = new HookRegistryImpl();

// Helper to create hooks
export function createHook(
  id: string,
  name: string,
  event: HookEvent,
  handler: Hook['handler'],
  options?: Partial<Hook>
): Hook {
  return {
    id,
    name,
    description: options?.description || '',
    event,
    enabled: options?.enabled ?? true,
    matcher: options?.matcher,
    handler,
  };
}
