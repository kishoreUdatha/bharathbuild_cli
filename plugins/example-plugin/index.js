/**
 * Example Plugin for BharathBuild
 *
 * Demonstrates how to create plugins with tools, hooks, and commands
 */

// Plugin configuration (loaded from plugin.json defaults)
let config = {
  greeting: 'Hello',
};

// Tools provided by this plugin
const tools = [
  {
    name: 'HelloWorld',
    description: 'A simple tool that greets the user',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Name to greet',
        },
      },
      required: ['name'],
    },
    execute: async (input) => {
      const name = input.name || 'World';
      return {
        success: true,
        output: `${config.greeting}, ${name}! Welcome to BharathBuild.`,
      };
    },
  },
];

// Hooks provided by this plugin
const hooks = [
  {
    id: 'example-greeting-hook',
    name: 'Greeting Hook',
    description: 'Logs when HelloWorld tool is used',
    event: 'PostToolUse',
    enabled: true,
    matcher: {
      toolNames: ['HelloWorld'],
    },
    handler: (context) => {
      console.log('  [Example Plugin] HelloWorld was used!');
      return { allow: true };
    },
  },
];

// Commands provided by this plugin
const commands = [
  {
    name: 'greet',
    description: 'Greet someone with a custom message',
    usage: '/greet <name>',
    handler: async (args, context) => {
      const name = args.join(' ') || 'World';
      context.session.print(`${config.greeting}, ${name}!`);
    },
  },
];

// Lifecycle hooks
function onLoad() {
  console.log('  [Example Plugin] Plugin loaded!');
}

function onUnload() {
  console.log('  [Example Plugin] Plugin unloaded!');
}

function onEnable() {
  console.log('  [Example Plugin] Plugin enabled!');
}

function onDisable() {
  console.log('  [Example Plugin] Plugin disabled!');
}

// Configure plugin
function configure(newConfig) {
  config = { ...config, ...newConfig };
}

module.exports = {
  tools,
  hooks,
  commands,
  onLoad,
  onUnload,
  onEnable,
  onDisable,
  configure,
};
