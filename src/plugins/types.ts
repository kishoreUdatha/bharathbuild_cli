/**
 * BharathBuild - Plugin System Types
 *
 * Plugin architecture similar to Claude Code's plugin.json manifest
 */

import { Tool, ToolResult } from '../tools/types';
import { Hook } from '../hooks/types';
import { AgentDefinition } from '../agents/types';

/**
 * Plugin manifest format (plugin.json)
 */
export interface PluginManifest {
  name: string;
  version: string;
  description: string;
  author?: string;
  homepage?: string;
  repository?: string;
  license?: string;
  main: string;              // Entry point file

  // What the plugin provides
  provides?: {
    tools?: string[];        // Tool names
    hooks?: string[];        // Hook names
    agents?: string[];       // Agent names
    commands?: string[];     // Slash commands
  };

  // Plugin requirements
  requires?: {
    bharathbuild?: string;   // Min version
    node?: string;           // Node version
    dependencies?: Record<string, string>;
  };

  // Plugin configuration schema
  config?: {
    schema: Record<string, PluginConfigField>;
    defaults: Record<string, unknown>;
  };
}

export interface PluginConfigField {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;
  required?: boolean;
  default?: unknown;
  enum?: unknown[];
}

/**
 * Loaded plugin instance
 */
export interface Plugin {
  id: string;
  manifest: PluginManifest;
  path: string;
  enabled: boolean;
  config: Record<string, unknown>;

  // Plugin exports
  tools?: Tool[];
  hooks?: Hook[];
  agents?: AgentDefinition[];
  commands?: PluginCommand[];

  // Lifecycle
  onLoad?: () => Promise<void> | void;
  onUnload?: () => Promise<void> | void;
  onEnable?: () => Promise<void> | void;
  onDisable?: () => Promise<void> | void;
}

/**
 * Plugin-provided slash command
 */
export interface PluginCommand {
  name: string;              // Command name (without /)
  description: string;
  usage?: string;
  aliases?: string[];
  handler: (args: string[], context: CommandContext) => Promise<void> | void;
}

export interface CommandContext {
  workingDirectory: string;
  config: Record<string, unknown>;
  session: {
    sendMessage: (message: string) => Promise<void>;
    print: (message: string) => void;
    askPermission: (question: string, description?: string) => Promise<boolean>;
  };
}

/**
 * Plugin registry interface
 */
export interface PluginRegistry {
  plugins: Map<string, Plugin>;

  // Plugin management
  load(pluginPath: string): Promise<Plugin>;
  unload(pluginId: string): Promise<void>;
  enable(pluginId: string): void;
  disable(pluginId: string): void;

  // Discovery
  discover(searchPaths: string[]): Promise<PluginManifest[]>;
  install(source: string): Promise<Plugin>;

  // Getters
  getPlugin(id: string): Plugin | undefined;
  getAllPlugins(): Plugin[];
  getEnabledPlugins(): Plugin[];

  // Aggregate plugin exports
  getAllTools(): Tool[];
  getAllHooks(): Hook[];
  getAllAgents(): AgentDefinition[];
  getAllCommands(): PluginCommand[];
}

/**
 * Plugin event types
 */
export type PluginEvent =
  | 'plugin:loaded'
  | 'plugin:unloaded'
  | 'plugin:enabled'
  | 'plugin:disabled'
  | 'plugin:error';

export interface PluginEventData {
  pluginId: string;
  event: PluginEvent;
  error?: Error;
  timestamp: Date;
}
