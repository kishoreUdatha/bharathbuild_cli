# BharathBuild CLI

AI-Powered Coding Assistant - Your intelligent terminal companion for software development.

## Features

- **Interactive Chat**: Real-time conversation with AI assistant
- **Specialized Agents**: Pre-built agents for code review, testing, docs, and more
- **Task Management**: Built-in todo list for tracking complex tasks
- **File Operations**: Read, write, and edit files
- **Command Execution**: Run bash/shell commands
- **Code Search**: Search files with glob patterns and grep
- **Web Fetch**: Fetch content from URLs
- **Streaming Responses**: Real-time AI responses
- **Proxy Support**: Route API calls through your own backend

## Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd bharathbuild

# Install dependencies
npm install

# Build the project
npm run build

# Link globally (optional)
npm link
```

## Quick Start

```bash
# Set your API key
export ANTHROPIC_API_KEY=your-key-here

# Start interactive chat
bharathbuild

# Or use the short alias
bb
```

## Configuration

### Environment Variables

Create a `.env` file in your project root:

```env
# Direct Anthropic API (default)
ANTHROPIC_API_KEY=your-anthropic-api-key

# OR use BharathBuild Proxy
USE_PROXY=true
BHARATHBUILD_API_URL=https://your-api-server.com
BHARATHBUILD_API_KEY=your-api-key

# Optional settings
DEFAULT_MODEL=claude-sonnet-4-20250514
MAX_TOKENS=8192
```

## Usage

### Interactive Mode

```bash
# Start interactive chat
bharathbuild

# With verbose output
bharathbuild --verbose
bharathbuild -v
```

### Single Message Mode

```bash
# Send a single message
bharathbuild -m "Explain this codebase structure"
```

### Commands in Chat

| Command    | Description                    |
|------------|--------------------------------|
| `/help`    | Show available commands        |
| `/clear`   | Clear conversation history     |
| `/history` | Show conversation history      |
| `/config`  | Show current configuration     |
| `/verbose` | Enable verbose mode            |
| `/exit`    | Exit the CLI                   |

## Specialized Agents

BharathBuild includes pre-built agents for common tasks:

### List Agents

```bash
bharathbuild agents
```

### Run an Agent

```bash
# Code review
bharathbuild agent code-reviewer "Review src/index.ts for bugs"

# Explain code
bharathbuild agent code-explainer "Explain how the authentication flow works"

# Generate tests
bharathbuild agent test-generator "Generate tests for src/utils/helpers.ts"

# Hunt bugs
bharathbuild agent bug-hunter "Investigate why login fails on mobile"

# Refactor code
bharathbuild agent refactor-assistant "Simplify the UserService class"

# Write docs
bharathbuild agent documentation-writer "Document the API endpoints"

# Analyze performance
bharathbuild agent performance-analyzer "Find performance issues in src/"
```

### Interactive Agent Selection

```bash
bharathbuild agent -i
```

### Available Agents

| Agent ID              | Description                              |
|-----------------------|------------------------------------------|
| `code-reviewer`       | Reviews code for bugs and best practices |
| `code-explainer`      | Explains code architecture and flow      |
| `test-generator`      | Generates unit tests                     |
| `refactor-assistant`  | Suggests and implements refactoring      |
| `documentation-writer`| Generates documentation                  |
| `bug-hunter`          | Investigates and diagnoses bugs          |
| `performance-analyzer`| Finds performance bottlenecks            |

## Available Tools

BharathBuild AI has access to these tools:

```bash
bharathbuild tools
```

| Tool        | Description                              |
|-------------|------------------------------------------|
| `Read`      | Read file contents with line numbers     |
| `Write`     | Create or overwrite files                |
| `Edit`      | Replace text in existing files           |
| `Bash`      | Execute shell commands                   |
| `Glob`      | Find files by pattern                    |
| `Grep`      | Search file contents                     |
| `ListDir`   | List directory contents                  |
| `Tree`      | Display directory structure              |
| `WebFetch`  | Fetch content from URLs                  |
| `Diff`      | Compare files                            |
| `Environment`| Get environment information             |
| `TaskWrite` | Create/update task list                  |
| `TaskRead`  | Read current task list                   |

## Examples

```
You: Read the package.json file
AI: [Uses Read tool to display package.json]

You: Find all TypeScript files in src/
AI: [Uses Glob tool to list *.ts files]

You: Search for "TODO" comments in the codebase
AI: [Uses Grep tool to find TODO comments]

You: Run npm test
AI: [Uses Bash tool to execute npm test]

You: Create a todo list for implementing user auth
AI: [Uses TaskWrite to create a structured task list]

You: Show me the project structure
AI: [Uses Tree tool to display directory tree]
```

## Proxy Server

BharathBuild includes a sample proxy server for routing API calls through your backend.

### Setup Proxy Server

```bash
cd proxy-server
npm install
cp .env.example .env
# Edit .env with your settings
npm run dev
```

### Features

- Custom authentication
- Rate limiting
- Usage tracking
- Request logging
- Custom system prompts

See [proxy-server/README.md](proxy-server/README.md) for details.

## Project Structure

```
bharathbuild/
├── src/
│   ├── index.ts              # CLI entry point
│   ├── api/
│   │   ├── anthropic.ts      # Anthropic SDK client
│   │   └── client.ts         # Proxy client
│   ├── agents/
│   │   ├── definitions.ts    # Agent definitions
│   │   ├── runner.ts         # Agent execution
│   │   └── types.ts          # Agent types
│   ├── cli/
│   │   ├── commands/
│   │   │   ├── chat.ts       # Interactive chat
│   │   │   └── agents.ts     # Agent commands
│   │   ├── ui/
│   │   │   ├── colors.ts     # Terminal colors
│   │   │   └── spinner.ts    # Loading spinners
│   │   └── conversation.ts   # Conversation manager
│   ├── config/
│   │   └── settings.ts       # Configuration
│   └── tools/
│       ├── index.ts          # Tool registry
│       ├── types.ts          # Type definitions
│       ├── file-read.ts      # Read tool
│       ├── file-write.ts     # Write/Edit tools
│       ├── bash.ts           # Bash tool
│       ├── search.ts         # Glob/Grep tools
│       ├── task-manager.ts   # Task management
│       └── advanced-tools.ts # Additional tools
├── proxy-server/             # Proxy server
│   ├── src/server.ts
│   └── README.md
├── package.json
├── tsconfig.json
└── README.md
```

## CLI Commands Reference

```bash
# Interactive chat
bharathbuild
bharathbuild -v              # Verbose mode

# Single message
bharathbuild -m "your question"

# Agents
bharathbuild agents          # List agents
bharathbuild agent -i        # Interactive selection
bharathbuild agent <id> "prompt"

# Tools
bharathbuild tools           # List tools

# Configuration
bharathbuild config          # Show config
bharathbuild version         # Show version

# Help
bharathbuild --help
bharathbuild agent --help
```

## Development

```bash
# Run in development mode
npm run dev

# Build for production
npm run build

# Watch mode
npm run watch
```

## Creating Custom Agents

Add new agents in `src/agents/definitions.ts`:

```typescript
{
  id: 'my-custom-agent',
  name: 'My Custom Agent',
  description: 'Does something specific',
  systemPrompt: `You are a specialist in...`,
  tools: ['Read', 'Write', 'Bash'],
  temperature: 0.3,
}
```

## License

MIT

---

Built with ❤️ by BharathBuild
