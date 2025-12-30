/**
 * BharathBuild - Hook System Types
 *
 * Event-driven automation like Claude Code
 */

export type HookEvent =
  | 'PreToolUse'      // Before a tool executes
  | 'PostToolUse'     // After a tool executes
  | 'SessionStart'    // When session begins
  | 'SessionEnd'      // When session ends
  | 'Stop'            // When AI tries to stop/exit
  | 'UserPromptSubmit'; // Before user message is sent

export interface HookContext {
  event: HookEvent;
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolOutput?: string;
  userMessage?: string;
  sessionId?: string;
  workingDirectory: string;
}

export interface HookResult {
  allow: boolean;           // Whether to proceed
  message?: string;         // Message to show user
  modifiedInput?: Record<string, unknown>; // Modified tool input
  additionalContext?: string; // Context to add to system prompt
}

export interface Hook {
  id: string;
  name: string;
  description: string;
  event: HookEvent;
  enabled: boolean;

  // Matcher - when should this hook run?
  matcher?: {
    toolNames?: string[];           // Match specific tools
    toolInputPattern?: RegExp;      // Match tool input
    filePattern?: RegExp;           // Match file paths
    commandPattern?: RegExp;        // Match bash commands
  };

  // Handler function
  handler: (context: HookContext) => Promise<HookResult> | HookResult;
}

export interface HookRegistry {
  hooks: Map<string, Hook>;
  add(hook: Hook): void;
  remove(hookId: string): void;
  getByEvent(event: HookEvent): Hook[];
  execute(context: HookContext): Promise<HookResult>;
}
