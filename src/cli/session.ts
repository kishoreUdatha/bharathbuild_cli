/**
 * BharathBuild CLI - Session Manager (Claude Code Style)
 *
 * Main conversation loop with Claude Code-like experience
 * Connects to BharatBuild_AI backend for AI responses
 */

import Anthropic from '@anthropic-ai/sdk';
import { config, getApiKey, validateConfig } from '../config/settings';
import { tools, executeTool } from '../tools';
import { loadProjectConfig, getProjectInstructions, ProjectConfig } from './project-config';
import { hookRegistry } from '../hooks';
import { pluginRegistry } from '../plugins';
import { getAuthManager } from '../auth';
import { getBackendClient, BackendClient, AgenticMessage } from '../api/backend-client';
import { smartCommit, commitPushPR } from './commands/commit';
import {
  theme,
  printWelcomeBanner,
  printCompactWelcome,
  printHelp,
  printDivider,
  printError,
  printSuccess,
  printInfo,
  printTokenSummary,
  printGitStatus,
  printWorkingDir,
} from './ui/theme';
import { InputHandler, askPermission, getAbortController } from './ui/input';
import { getStreamingOutput } from './ui/stream';

interface SessionStats {
  totalInputTokens: number;
  totalOutputTokens: number;
  messageCount: number;
  startTime: Date;
}

export interface SessionOptions {
  verbose?: boolean;
  compact?: boolean;
  model?: string;
}

export class Session {
  private client: Anthropic;
  private backendClient: BackendClient;
  private useBackend: boolean;
  private messages: Anthropic.MessageParam[] = [];
  private backendMessages: AgenticMessage[] = [];
  private projectConfig: ProjectConfig;
  private input: InputHandler;
  private stream = getStreamingOutput();
  private stats: SessionStats;
  private options: SessionOptions;
  private isRunning: boolean = false;
  private model: string;

  constructor(options: SessionOptions = {}) {
    this.options = options;
    this.model = options.model || config.defaultModel;
    this.client = new Anthropic({ apiKey: getApiKey() || 'dummy-key' });
    this.backendClient = getBackendClient();
    // Use backend if URL points to localhost (BharatBuild_AI backend)
    this.useBackend = config.bharathbuildApiUrl.includes('localhost');
    this.projectConfig = loadProjectConfig(process.cwd());
    this.input = new InputHandler();
    this.stats = {
      totalInputTokens: 0,
      totalOutputTokens: 0,
      messageCount: 0,
      startTime: new Date(),
    };
  }

  /**
   * Get the system prompt
   */
  private getSystemPrompt(): string {
    const projectInstructions = getProjectInstructions(this.projectConfig);

    return `You are BharathBuild, an AI-powered coding assistant. You help developers with software engineering tasks directly in their terminal.

## Your Capabilities

You have access to tools that allow you to:
- Read, write, and edit files
- Execute shell commands
- Search codebases with glob patterns and grep
- Manage tasks and track progress

## Guidelines

1. **Be concise**: Give short, direct answers. Avoid unnecessary explanations.
2. **Use tools effectively**: Read files before modifying. Verify before executing.
3. **Be safe**: Ask permission for destructive operations.
4. **Stay focused**: Complete the user's request efficiently.

## Working Directory

Current directory: ${process.cwd()}
${this.projectConfig.gitBranch ? `Git branch: ${this.projectConfig.gitBranch}` : ''}

${projectInstructions}

## Response Style

- Keep responses brief and actionable
- Use code blocks for code
- Reference file paths with \`backticks\`
- Don't repeat back what the user said
- Get straight to the point`;
  }

  /**
   * Get tool definitions for Anthropic API
   */
  private getToolDefinitions(): Anthropic.Tool[] {
    return tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.inputSchema as Anthropic.Tool['input_schema'],
    }));
  }

  private demoMode: boolean = false;

  /**
   * Start the session
   */
  async start(): Promise<void> {
    // Demo mode - skip all auth and API calls for testing UI
    this.demoMode = process.env.DEMO_MODE === 'true';

    if (this.demoMode) {
      printInfo('Running in DEMO MODE - API calls are simulated');
      console.log();
    } else {
      // Skip login validation for testing - just check if API key exists
      const skipLogin = process.env.SKIP_LOGIN === 'true' || process.env.ANTHROPIC_API_KEY;

      if (!skipLogin) {
        const validation = validateConfig();
        if (!validation.valid) {
          if (validation.needsLogin) {
            printError('You are not logged in');
            console.log();
            printInfo('Run /login to authenticate with BharathBuild');
            printInfo('Or set DEMO_MODE=true to test without API');
            console.log();

            // Prompt for login
            const authManager = getAuthManager();
            const loggedIn = await authManager.loginInteractive();

            if (!loggedIn) {
              process.exit(1);
            }

            // Reinitialize client with new credentials
            this.client = new Anthropic({ apiKey: getApiKey() });
          } else {
            printError('Configuration error:');
            validation.errors.forEach((err) => console.log(theme.textDim(`  - ${err}`)));
            process.exit(1);
          }
        }
      }
    }

    // Print welcome
    if (this.options.compact) {
      printCompactWelcome();
    } else {
      printWelcomeBanner();
      printWorkingDir(process.cwd());
      if (this.projectConfig.gitBranch) {
        printGitStatus(this.projectConfig.gitBranch);
      }
      if (this.projectConfig.configPath) {
        printInfo(`Using ${this.projectConfig.configPath}`);
      }
      console.log();
    }

    // Login to backend if using local backend
    if (this.useBackend && !this.backendClient.isAuthenticated()) {
      await this.loginToBackend();
    }

    this.isRunning = true;
    await this.runLoop();
  }

  /**
   * Login to backend with email/password
   */
  private async loginToBackend(): Promise<void> {
    // Check for credentials in environment
    const email = process.env.BHARATHBUILD_EMAIL;
    const password = process.env.BHARATHBUILD_PASSWORD;

    if (email && password) {
      printInfo('Logging in to backend...');
      const result = await this.backendClient.login(email, password);
      if (result.success) {
        printSuccess('Logged in to backend');
      } else {
        printError(`Backend login failed: ${result.error}`);
        printInfo('Set BHARATHBUILD_EMAIL and BHARATHBUILD_PASSWORD in .env');
      }
    } else {
      // Interactive login using existing input handler to avoid duplicate character issue
      console.log();
      printInfo('Backend requires authentication');
      const inputEmail = await this.input.ask('Email');
      const inputPassword = await this.input.ask('Password');

      if (inputEmail && inputPassword) {
        printInfo('Logging in...');
        const result = await this.backendClient.login(inputEmail, inputPassword);
        if (result.success) {
          printSuccess('Logged in successfully');
        } else {
          printError(`Login failed: ${result.error}`);
        }
      }
    }
    console.log();
  }

  /**
   * Main input loop
   */
  private async runLoop(): Promise<void> {
    while (this.isRunning) {
      try {
        const userInput = await this.input.prompt();

        if (!userInput) continue;

        // Handle commands
        if (userInput.startsWith('/')) {
          await this.handleCommand(userInput);
          continue;
        }

        // Send message
        await this.sendMessage(userInput);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ERR_USE_AFTER_CLOSE') {
          break;
        }
        printError(error instanceof Error ? error.message : 'Unknown error');
      }
    }
  }

  /**
   * Handle slash commands
   */
  private async handleCommand(command: string): Promise<void> {
    const [cmd, ...args] = command.slice(1).split(' ');

    switch (cmd.toLowerCase()) {
      case 'help':
      case 'h':
        printHelp();
        break;

      case 'clear':
      case 'c':
        this.messages = [];
        console.clear();
        printCompactWelcome();
        printSuccess('Conversation cleared');
        break;

      case 'exit':
      case 'quit':
      case 'q':
        await this.exit();
        break;

      case 'history':
        this.showHistory();
        break;

      case 'cost':
      case 'tokens':
        printTokenSummary(this.stats.totalInputTokens, this.stats.totalOutputTokens);
        break;

      case 'config':
        this.showConfig();
        break;

      case 'compact':
        this.options.compact = !this.options.compact;
        printSuccess(`Compact mode ${this.options.compact ? 'enabled' : 'disabled'}`);
        break;

      case 'model':
        if (args[0]) {
          this.model = args[0];
          printSuccess(`Model changed to ${this.model}`);
        } else {
          printInfo(`Current model: ${this.model}`);
          console.log(theme.textDim('  Usage: /model <model-name>'));
        }
        break;

      case 'init':
        await this.initProjectConfig();
        break;

      case 'commit':
        await smartCommit();
        break;

      case 'pr':
      case 'push':
        await commitPushPR();
        break;

      case 'hooks':
        this.showHooks();
        break;

      case 'plugins':
        pluginRegistry.printPlugins();
        break;

      case 'plugin':
        await this.handlePluginCommand(args);
        break;

      case 'login':
        await this.handleLogin();
        break;

      case 'logout':
        this.handleLogout();
        break;

      case 'auth':
      case 'whoami':
        getAuthManager().showStatus();
        break;

      default:
        // Check for plugin-provided commands
        const pluginCmd = pluginRegistry.getAllCommands().find(
          (c) => c.name === cmd || c.aliases?.includes(cmd)
        );
        if (pluginCmd) {
          await pluginCmd.handler(args, {
            workingDirectory: process.cwd(),
            config: {},
            session: {
              sendMessage: (msg) => this.sendMessage(msg),
              print: (msg) => console.log(msg),
              askPermission: askPermission,
            },
          });
          break;
        }

        printError(`Unknown command: /${cmd}`);
        printInfo('Type /help for available commands');
    }
  }

  /**
   * Handle plugin subcommands
   */
  private async handlePluginCommand(args: string[]): Promise<void> {
    const [subCmd, ...rest] = args;

    switch (subCmd) {
      case 'list':
        pluginRegistry.printPlugins();
        break;

      case 'install':
        if (!rest[0]) {
          printError('Usage: /plugin install <path|npm:package|git:url>');
          return;
        }
        try {
          await pluginRegistry.install(rest[0]);
        } catch (error) {
          printError(`Failed to install: ${error instanceof Error ? error.message : error}`);
        }
        break;

      case 'enable':
        if (!rest[0]) {
          printError('Usage: /plugin enable <plugin-id>');
          return;
        }
        try {
          pluginRegistry.enable(rest[0]);
        } catch (error) {
          printError(`${error instanceof Error ? error.message : error}`);
        }
        break;

      case 'disable':
        if (!rest[0]) {
          printError('Usage: /plugin disable <plugin-id>');
          return;
        }
        try {
          pluginRegistry.disable(rest[0]);
        } catch (error) {
          printError(`${error instanceof Error ? error.message : error}`);
        }
        break;

      case 'unload':
        if (!rest[0]) {
          printError('Usage: /plugin unload <plugin-id>');
          return;
        }
        try {
          await pluginRegistry.unload(rest[0]);
        } catch (error) {
          printError(`${error instanceof Error ? error.message : error}`);
        }
        break;

      default:
        console.log();
        console.log(theme.brand('  Plugin Commands'));
        console.log();
        console.log(`  ${theme.highlight('/plugins')}           List installed plugins`);
        console.log(`  ${theme.highlight('/plugin install')}    Install a plugin`);
        console.log(`  ${theme.highlight('/plugin enable')}     Enable a plugin`);
        console.log(`  ${theme.highlight('/plugin disable')}    Disable a plugin`);
        console.log(`  ${theme.highlight('/plugin unload')}     Unload a plugin`);
        console.log();
    }
  }

  /**
   * Handle login command
   */
  private async handleLogin(): Promise<void> {
    const authManager = getAuthManager();

    if (authManager.isAuthenticated()) {
      const user = authManager.getCurrentUser();
      printInfo(`Already logged in${user?.email ? ` as ${user.email}` : ''}`);
      console.log(theme.textDim('  Use /logout to sign out first'));
      return;
    }

    const success = await authManager.loginInteractive();
    if (success) {
      // Reinitialize client with new credentials
      this.client = new Anthropic({ apiKey: getApiKey() });
    }
  }

  /**
   * Handle logout command
   */
  private handleLogout(): void {
    const authManager = getAuthManager();

    if (!authManager.isAuthenticated()) {
      printInfo('Not logged in');
      return;
    }

    authManager.logout();
    printInfo('You will need to login again to continue using BharathBuild');
  }

  /**
   * Show registered hooks
   */
  private showHooks(): void {
    console.log();
    console.log(theme.brand('  Registered Hooks'));
    console.log();

    const hooks = Array.from(hookRegistry.hooks.values());
    if (hooks.length === 0) {
      printInfo('No hooks registered');
      return;
    }

    hooks.forEach((hook, i) => {
      const status = hook.enabled ? theme.success('✓') : theme.textDim('○');
      console.log(`  ${status} ${theme.highlight(hook.name)}`);
      console.log(theme.textDim(`    Event: ${hook.event}`));
      if (hook.description) {
        console.log(theme.textDim(`    ${hook.description}`));
      }
      console.log();
    });
  }

  /**
   * Send a message and handle response
   */
  private async sendMessage(userMessage: string): Promise<void> {
    // Demo mode - simulate response
    if (this.demoMode) {
      await this.simulateDemoResponse(userMessage);
      return;
    }

    // Add user message to appropriate message array
    this.messages.push({ role: 'user', content: userMessage });
    this.backendMessages.push({ role: 'user', content: userMessage });
    this.stats.messageCount++;

    // Set processing state for ESC/Ctrl+C handling
    this.input.setProcessing(true);
    this.stream.startThinking();

    try {
      await this.processResponse();
    } catch (error) {
      this.stream.stopThinking();
      // Check if aborted by user
      if (getAbortController().aborted) {
        // Already handled by input handler
      } else {
        printError(error instanceof Error ? error.message : 'Request failed');
      }
    } finally {
      this.input.setProcessing(false);
    }
  }

  /**
   * Process AI response with tool execution loop
   */
  private async processResponse(): Promise<void> {
    // Use backend or direct Anthropic API
    if (this.useBackend) {
      await this.processBackendResponse();
      return;
    }

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: config.maxTokens,
      system: this.getSystemPrompt(),
      messages: this.messages,
      tools: this.getToolDefinitions(),
    });

    this.stats.totalInputTokens += response.usage.input_tokens;
    this.stats.totalOutputTokens += response.usage.output_tokens;

    this.stream.stopThinking();

    // Process response content
    const assistantContent: Anthropic.ContentBlockParam[] = [];

    for (const block of response.content) {
      if (block.type === 'text') {
        console.log();
        console.log('  ' + block.text.split('\n').join('\n  '));
        assistantContent.push({ type: 'text', text: block.text });
      } else if (block.type === 'tool_use') {
        assistantContent.push({
          type: 'tool_use',
          id: block.id,
          name: block.name,
          input: block.input as Record<string, unknown>,
        });
      }
    }

    // Add assistant message
    this.messages.push({
      role: 'assistant',
      content: assistantContent,
    });

    // Check for tool use
    const toolUses = response.content.filter(
      (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use'
    );

    if (toolUses.length > 0 && response.stop_reason === 'tool_use') {
      await this.executeTools(toolUses);
    } else {
      console.log();
    }

    // Show token summary if verbose
    if (this.options.verbose) {
      printTokenSummary(this.stats.totalInputTokens, this.stats.totalOutputTokens);
    }
  }

  /**
   * Process response from BharatBuild_AI backend
   */
  private async processBackendResponse(): Promise<void> {
    try {
      const response = await this.backendClient.chat({
        messages: this.backendMessages,
        working_directory: process.cwd(),
        model: this.model,
        max_tokens: config.maxTokens,
      });

      this.stats.totalInputTokens += response.usage.input_tokens;
      this.stats.totalOutputTokens += response.usage.output_tokens;

      this.stream.stopThinking();

      // Process response content
      const toolUses: Array<{ id: string; name: string; input: Record<string, unknown> }> = [];

      for (const block of response.content) {
        if (block.type === 'text' && block.text) {
          console.log();
          console.log('  ' + block.text.split('\n').join('\n  '));
        } else if (block.type === 'tool_use' && block.id && block.name) {
          toolUses.push({
            id: block.id,
            name: block.name,
            input: block.input || {},
          });
        }
      }

      // Add assistant message to history
      this.backendMessages.push({
        role: 'assistant',
        content: response.content,
      });

      // Execute tools if any
      if (toolUses.length > 0 && response.stop_reason === 'tool_use') {
        await this.executeBackendTools(toolUses);
      } else {
        console.log();
      }

      // Show token summary if verbose
      if (this.options.verbose) {
        printTokenSummary(this.stats.totalInputTokens, this.stats.totalOutputTokens);
      }
    } catch (error) {
      this.stream.stopThinking();
      throw error;
    }
  }

  /**
   * Execute tools for backend flow
   */
  private async executeBackendTools(
    toolUses: Array<{ id: string; name: string; input: Record<string, unknown> }>
  ): Promise<void> {
    const toolResults: Array<{ tool_use_id: string; content: string; is_error?: boolean }> = [];

    for (const toolUse of toolUses) {
      this.stream.writeTool(toolUse.name, toolUse.input);

      // Execute tool locally
      const result = await executeTool(toolUse.name, toolUse.input);

      this.stream.writeToolResult(result.success, result.output);

      toolResults.push({
        tool_use_id: toolUse.id,
        content: result.success ? result.output : `Error: ${result.error}`,
        is_error: !result.success,
      });
    }

    // Send tool results back to backend
    this.stream.continueThinking();

    const response = await this.backendClient.chat({
      messages: this.backendMessages,
      tool_results: toolResults,
      working_directory: process.cwd(),
      model: this.model,
    });

    this.stats.totalInputTokens += response.usage.input_tokens;
    this.stats.totalOutputTokens += response.usage.output_tokens;

    this.stream.stopThinking();

    // Process the continued response
    const newToolUses: Array<{ id: string; name: string; input: Record<string, unknown> }> = [];

    for (const block of response.content) {
      if (block.type === 'text' && block.text) {
        console.log();
        console.log('  ' + block.text.split('\n').join('\n  '));
      } else if (block.type === 'tool_use' && block.id && block.name) {
        newToolUses.push({
          id: block.id,
          name: block.name,
          input: block.input || {},
        });
      }
    }

    // Add to history
    this.backendMessages.push({
      role: 'assistant',
      content: response.content,
    });

    // Continue if more tools
    if (newToolUses.length > 0 && response.stop_reason === 'tool_use') {
      await this.executeBackendTools(newToolUses);
    } else {
      console.log();
    }
  }

  /**
   * Execute tools and continue conversation
   */
  private async executeTools(toolUses: Anthropic.ToolUseBlock[]): Promise<void> {
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const toolUse of toolUses) {
      const toolInput = toolUse.input as Record<string, unknown>;

      // Run PreToolUse hooks
      const hookResult = await hookRegistry.execute({
        event: 'PreToolUse',
        toolName: toolUse.name,
        toolInput: toolInput,
        workingDirectory: process.cwd(),
      });

      if (!hookResult.allow) {
        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: `Blocked by hook: ${hookResult.message || 'Operation not allowed'}`,
        });
        continue;
      }

      this.stream.writeTool(toolUse.name, toolInput);

      // Check for dangerous operations
      if (this.requiresPermission(toolUse)) {
        const allowed = await askPermission(
          `Execute ${toolUse.name}?`,
          this.getToolDescription(toolUse)
        );
        if (!allowed) {
          toolResults.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            content: 'User denied permission for this operation.',
          });
          continue;
        }
      }

      // Execute tool
      const result = await executeTool(toolUse.name, toolInput);

      // Run PostToolUse hooks
      await hookRegistry.execute({
        event: 'PostToolUse',
        toolName: toolUse.name,
        toolInput: toolInput,
        toolOutput: result.output,
        workingDirectory: process.cwd(),
      });

      this.stream.writeToolResult(result.success, result.output);

      toolResults.push({
        type: 'tool_result',
        tool_use_id: toolUse.id,
        content: result.success ? result.output : `Error: ${result.error}`,
      });
    }

    // Add tool results
    this.messages.push({
      role: 'user',
      content: toolResults,
    });

    // Continue processing
    this.stream.continueThinking();
    await this.processResponse();
  }

  /**
   * Simulate a demo response (no API calls)
   */
  private async simulateDemoResponse(userMessage: string): Promise<void> {
    // Set processing state for ESC/Ctrl+C handling
    this.input.setProcessing(true);
    this.stream.startThinking();

    // Simulate thinking delay
    await new Promise((resolve) => setTimeout(resolve, 1000));

    this.stream.stopThinking();

    console.log();

    // Generate demo responses based on input
    const lowerMsg = userMessage.toLowerCase();

    if (lowerMsg.includes('hello') || lowerMsg.includes('hi')) {
      console.log('  Hello! I\'m BharathBuild, your AI coding assistant.');
      console.log('  I\'m running in demo mode, so I can\'t make real API calls.');
      console.log('  But you can test the UI and commands!');
    } else if (lowerMsg.includes('help')) {
      console.log('  Here are some things you can try in demo mode:');
      console.log('  - Type /help to see available commands');
      console.log('  - Type /config to see configuration');
      console.log('  - Type /tools to see available tools');
      console.log('  - Type /agents to see available agents');
    } else if (lowerMsg.includes('read') || lowerMsg.includes('file')) {
      console.log('  [DEMO] I would read the file for you.');
      this.stream.writeTool('Read', { file_path: '/example/file.ts' });
      this.stream.writeToolResult(true, 'File contents would appear here...');
    } else if (lowerMsg.includes('search') || lowerMsg.includes('find')) {
      console.log('  [DEMO] I would search your codebase.');
      this.stream.writeTool('Glob', { pattern: '**/*.ts' });
      this.stream.writeToolResult(true, 'Found 42 files');
    } else if (lowerMsg.includes('run') || lowerMsg.includes('command')) {
      console.log('  [DEMO] I would run the command for you.');
      this.stream.writeTool('Bash', { command: 'echo "Hello from BharathBuild"' });
      this.stream.writeToolResult(true, 'Hello from BharathBuild');
    } else {
      console.log('  [DEMO MODE] This is a simulated response.');
      console.log('  In production, I would process your request: "' + userMessage.slice(0, 50) + '..."');
      console.log();
      console.log('  To use real AI responses, set your ANTHROPIC_API_KEY or login with /login');
    }

    console.log();

    // Update demo stats
    this.stats.messageCount++;
    this.stats.totalInputTokens += userMessage.length;
    this.stats.totalOutputTokens += 100;
  }

  /**
   * Check if operation requires permission
   */
  private requiresPermission(toolUse: Anthropic.ToolUseBlock): boolean {
    const input = toolUse.input as Record<string, unknown>;

    // Dangerous bash commands
    if (toolUse.name === 'Bash') {
      const cmd = (input.command as string || '').toLowerCase();
      if (
        cmd.includes('rm ') ||
        cmd.includes('delete') ||
        cmd.includes('drop ') ||
        cmd.includes('format') ||
        cmd.includes('sudo')
      ) {
        return true;
      }
    }

    // Writing to important files
    if (toolUse.name === 'Write' || toolUse.name === 'Edit') {
      const filePath = (input.file_path as string || '').toLowerCase();
      if (
        filePath.includes('.env') ||
        filePath.includes('config') ||
        filePath.includes('package.json') ||
        filePath.includes('.git')
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Get tool description for permission prompt
   */
  private getToolDescription(toolUse: Anthropic.ToolUseBlock): string {
    const input = toolUse.input as Record<string, unknown>;

    switch (toolUse.name) {
      case 'Bash':
        return input.command as string;
      case 'Write':
      case 'Edit':
        return `File: ${input.file_path}`;
      default:
        return JSON.stringify(input).slice(0, 100);
    }
  }

  /**
   * Show conversation history
   */
  private showHistory(): void {
    console.log();
    console.log(theme.brand('  Conversation History'));
    console.log();

    this.messages.forEach((msg, i) => {
      const role = msg.role === 'user' ? theme.info('You') : theme.success('AI');
      const preview = typeof msg.content === 'string'
        ? msg.content.slice(0, 60)
        : '[complex content]';
      console.log(theme.textDim(`  ${i + 1}. `) + role + theme.textDim(`: ${preview}...`));
    });

    console.log();
  }

  /**
   * Show configuration
   */
  private showConfig(): void {
    console.log();
    console.log(theme.brand('  Configuration'));
    console.log();
    console.log(`  ${theme.highlight('Model:')}         ${this.model}`);
    console.log(`  ${theme.highlight('Max Tokens:')}    ${config.maxTokens}`);
    console.log(`  ${theme.highlight('Working Dir:')}   ${process.cwd()}`);
    console.log(`  ${theme.highlight('Project Config:')} ${this.projectConfig.configPath || 'None'}`);
    console.log(`  ${theme.highlight('Git Branch:')}    ${this.projectConfig.gitBranch || 'N/A'}`);
    console.log();
  }

  /**
   * Initialize project config file
   */
  private async initProjectConfig(): Promise<void> {
    const { createDefaultConfig } = await import('./project-config');
    const filePath = createDefaultConfig(process.cwd());
    printSuccess(`Created ${filePath}`);
    printInfo('Edit this file to customize BharathBuild for your project');
  }

  /**
   * Exit the session
   */
  private async exit(): Promise<void> {
    this.isRunning = false;
    this.input.close();

    console.log();
    printDivider();
    printTokenSummary(this.stats.totalInputTokens, this.stats.totalOutputTokens);
    console.log();
    printSuccess('Goodbye!');
    console.log();

    process.exit(0);
  }
}
