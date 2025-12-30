/**
 * BharathBuild - Plugin Registry
 *
 * Manages plugin discovery, loading, and lifecycle
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  Plugin,
  PluginManifest,
  PluginRegistry,
  PluginCommand,
} from './types';
import { Tool } from '../tools/types';
import { Hook } from '../hooks/types';
import { AgentDefinition } from '../agents/types';
import { theme, printError, printSuccess, printInfo } from '../cli/ui/theme';

class PluginRegistryImpl implements PluginRegistry {
  plugins: Map<string, Plugin> = new Map();

  private pluginSearchPaths: string[] = [];
  private configDir: string;

  constructor() {
    // Default plugin directories
    const homeDir = process.env.HOME || process.env.USERPROFILE || '';
    this.configDir = path.join(homeDir, '.bharathbuild');

    this.pluginSearchPaths = [
      path.join(this.configDir, 'plugins'),        // User plugins
      path.join(process.cwd(), '.bharathbuild', 'plugins'), // Project plugins
      path.join(__dirname, '..', '..', 'plugins'), // Built-in plugins
    ];
  }

  /**
   * Discover plugins in search paths
   */
  async discover(searchPaths?: string[]): Promise<PluginManifest[]> {
    const paths = searchPaths || this.pluginSearchPaths;
    const manifests: PluginManifest[] = [];

    for (const searchPath of paths) {
      if (!fs.existsSync(searchPath)) continue;

      const entries = fs.readdirSync(searchPath, { withFileTypes: true });

      for (const entry of entries) {
        if (!entry.isDirectory()) continue;

        const pluginDir = path.join(searchPath, entry.name);
        const manifestPath = path.join(pluginDir, 'plugin.json');

        if (fs.existsSync(manifestPath)) {
          try {
            const manifestContent = fs.readFileSync(manifestPath, 'utf-8');
            const manifest = JSON.parse(manifestContent) as PluginManifest;
            manifests.push(manifest);
          } catch (error) {
            console.log(theme.warning(`  ⚠ Invalid plugin manifest: ${manifestPath}`));
          }
        }
      }
    }

    return manifests;
  }

  /**
   * Load a plugin from path
   */
  async load(pluginPath: string): Promise<Plugin> {
    // Read manifest
    const manifestPath = path.join(pluginPath, 'plugin.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Plugin manifest not found: ${manifestPath}`);
    }

    const manifestContent = fs.readFileSync(manifestPath, 'utf-8');
    const manifest = JSON.parse(manifestContent) as PluginManifest;

    // Check if already loaded
    if (this.plugins.has(manifest.name)) {
      throw new Error(`Plugin already loaded: ${manifest.name}`);
    }

    // Load the plugin module
    const mainPath = path.join(pluginPath, manifest.main);
    if (!fs.existsSync(mainPath)) {
      throw new Error(`Plugin entry point not found: ${mainPath}`);
    }

    // Dynamic import the plugin
    const pluginModule = await import(mainPath);

    // Create plugin instance
    const plugin: Plugin = {
      id: manifest.name,
      manifest,
      path: pluginPath,
      enabled: true,
      config: manifest.config?.defaults || {},
      tools: pluginModule.tools || [],
      hooks: pluginModule.hooks || [],
      agents: pluginModule.agents || [],
      commands: pluginModule.commands || [],
      onLoad: pluginModule.onLoad,
      onUnload: pluginModule.onUnload,
      onEnable: pluginModule.onEnable,
      onDisable: pluginModule.onDisable,
    };

    // Call onLoad lifecycle
    if (plugin.onLoad) {
      await plugin.onLoad();
    }

    // Register plugin
    this.plugins.set(plugin.id, plugin);

    printSuccess(`Plugin loaded: ${manifest.name} v${manifest.version}`);
    return plugin;
  }

  /**
   * Unload a plugin
   */
  async unload(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin not found: ${pluginId}`);
    }

    // Call onUnload lifecycle
    if (plugin.onUnload) {
      await plugin.onUnload();
    }

    this.plugins.delete(pluginId);
    printInfo(`Plugin unloaded: ${pluginId}`);
  }

  /**
   * Enable a plugin
   */
  enable(pluginId: string): void {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin not found: ${pluginId}`);
    }

    plugin.enabled = true;
    if (plugin.onEnable) {
      plugin.onEnable();
    }
    printSuccess(`Plugin enabled: ${pluginId}`);
  }

  /**
   * Disable a plugin
   */
  disable(pluginId: string): void {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin not found: ${pluginId}`);
    }

    plugin.enabled = false;
    if (plugin.onDisable) {
      plugin.onDisable();
    }
    printInfo(`Plugin disabled: ${pluginId}`);
  }

  /**
   * Install plugin from source (npm, git, or local path)
   */
  async install(source: string): Promise<Plugin> {
    const targetDir = path.join(this.configDir, 'plugins');

    // Ensure plugins directory exists
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // Handle different source types
    if (source.startsWith('npm:')) {
      // Install from npm
      const packageName = source.slice(4);
      printInfo(`Installing from npm: ${packageName}`);
      // TODO: Use child_process to run npm install
      throw new Error('npm plugin installation not yet implemented');
    } else if (source.startsWith('git:') || source.startsWith('https://github.com')) {
      // Clone from git
      printInfo(`Installing from git: ${source}`);
      // TODO: Use child_process to run git clone
      throw new Error('git plugin installation not yet implemented');
    } else if (fs.existsSync(source)) {
      // Install from local path
      const pluginName = path.basename(source);
      const destPath = path.join(targetDir, pluginName);

      // Copy plugin to plugins directory
      this.copyDir(source, destPath);

      return this.load(destPath);
    } else {
      throw new Error(`Invalid plugin source: ${source}`);
    }
  }

  /**
   * Get a plugin by ID
   */
  getPlugin(id: string): Plugin | undefined {
    return this.plugins.get(id);
  }

  /**
   * Get all plugins
   */
  getAllPlugins(): Plugin[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Get enabled plugins
   */
  getEnabledPlugins(): Plugin[] {
    return Array.from(this.plugins.values()).filter((p) => p.enabled);
  }

  /**
   * Get all tools from enabled plugins
   */
  getAllTools(): Tool[] {
    return this.getEnabledPlugins().flatMap((p) => p.tools || []);
  }

  /**
   * Get all hooks from enabled plugins
   */
  getAllHooks(): Hook[] {
    return this.getEnabledPlugins().flatMap((p) => p.hooks || []);
  }

  /**
   * Get all agents from enabled plugins
   */
  getAllAgents(): AgentDefinition[] {
    return this.getEnabledPlugins().flatMap((p) => p.agents || []);
  }

  /**
   * Get all commands from enabled plugins
   */
  getAllCommands(): PluginCommand[] {
    return this.getEnabledPlugins().flatMap((p) => p.commands || []);
  }

  /**
   * Load all discovered plugins
   */
  async loadAll(): Promise<void> {
    const manifests = await this.discover();

    for (const manifest of manifests) {
      const pluginPath = this.findPluginPath(manifest.name);
      if (pluginPath) {
        try {
          await this.load(pluginPath);
        } catch (error) {
          printError(`Failed to load plugin ${manifest.name}: ${error}`);
        }
      }
    }
  }

  /**
   * Find plugin path by name
   */
  private findPluginPath(name: string): string | null {
    for (const searchPath of this.pluginSearchPaths) {
      const pluginPath = path.join(searchPath, name);
      if (fs.existsSync(pluginPath)) {
        return pluginPath;
      }
    }
    return null;
  }

  /**
   * Copy directory recursively
   */
  private copyDir(src: string, dest: string): void {
    fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src, { withFileTypes: true });

    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);

      if (entry.isDirectory()) {
        this.copyDir(srcPath, destPath);
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }

  /**
   * Print plugin list
   */
  printPlugins(): void {
    const plugins = this.getAllPlugins();

    console.log();
    console.log(theme.brand('  Installed Plugins'));
    console.log();

    if (plugins.length === 0) {
      printInfo('No plugins installed');
      console.log(theme.textDim('  Install plugins with: bharathbuild plugin install <source>'));
      return;
    }

    plugins.forEach((plugin) => {
      const status = plugin.enabled ? theme.success('✓') : theme.textDim('○');
      console.log(`  ${status} ${theme.highlight(plugin.id)} ${theme.textDim(`v${plugin.manifest.version}`)}`);
      if (plugin.manifest.description) {
        console.log(theme.textDim(`    ${plugin.manifest.description}`));
      }

      // Show what the plugin provides
      const provides: string[] = [];
      if (plugin.tools?.length) provides.push(`${plugin.tools.length} tools`);
      if (plugin.hooks?.length) provides.push(`${plugin.hooks.length} hooks`);
      if (plugin.agents?.length) provides.push(`${plugin.agents.length} agents`);
      if (plugin.commands?.length) provides.push(`${plugin.commands.length} commands`);

      if (provides.length > 0) {
        console.log(theme.textDim(`    Provides: ${provides.join(', ')}`));
      }
      console.log();
    });
  }
}

// Singleton
export const pluginRegistry = new PluginRegistryImpl();
