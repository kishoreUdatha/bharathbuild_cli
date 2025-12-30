/**
 * BharathBuild - Agent Runner
 *
 * Executes agents with their specialized system prompts and tool sets
 */

import Anthropic from '@anthropic-ai/sdk';
import { AgentDefinition, AgentContext, AgentResult, ConfidenceScore } from './types';
import { getAgentById, listAgents } from './definitions';
import { config, getApiKey } from '../config/settings';
import { tools as allTools, executeTool, Tool } from '../tools';
import { colors } from '../cli/ui/colors';

export class AgentRunner {
  private client: Anthropic;

  constructor() {
    this.client = new Anthropic({
      apiKey: getApiKey(),
    });
  }

  /**
   * Run an agent with the given prompt
   */
  async runAgent(
    agentId: string,
    prompt: string,
    context?: AgentContext,
    onProgress?: (message: string) => void
  ): Promise<AgentResult> {
    const agent = getAgentById(agentId);

    if (!agent) {
      return {
        success: false,
        output: '',
        error: `Agent not found: ${agentId}`,
      };
    }

    onProgress?.(`Starting ${agent.name}...`);

    // Get tools available to this agent
    const agentTools = allTools.filter((tool) => agent.tools.includes(tool.name));

    const toolDefinitions = agentTools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.inputSchema as Anthropic.Tool['input_schema'],
    }));

    // Build messages
    const messages: Anthropic.MessageParam[] = [];

    // Add context from parent conversation if available
    if (context?.parentConversation) {
      messages.push({
        role: 'user',
        content: `Context from previous conversation:\n${context.parentConversation.join('\n')}\n\n---\n\nNow, please help with: ${prompt}`,
      });
    } else {
      messages.push({
        role: 'user',
        content: prompt,
      });
    }

    const toolsUsed: string[] = [];
    let totalInputTokens = 0;
    let totalOutputTokens = 0;

    try {
      // Run agent loop
      let iterations = 0;
      const maxIterations = 10;

      while (iterations < maxIterations) {
        iterations++;

        onProgress?.(`Thinking... (iteration ${iterations})`);

        const response = await this.client.messages.create({
          model: config.defaultModel,
          max_tokens: agent.maxTokens || config.maxTokens,
          system: agent.systemPrompt,
          messages,
          tools: toolDefinitions,
        });

        totalInputTokens += response.usage.input_tokens;
        totalOutputTokens += response.usage.output_tokens;

        // Add assistant response to messages
        messages.push({
          role: 'assistant',
          content: response.content,
        });

        // Check if we need to execute tools
        const toolUseBlocks = response.content.filter(
          (block) => block.type === 'tool_use'
        ) as Anthropic.ToolUseBlock[];

        if (toolUseBlocks.length === 0 || response.stop_reason !== 'tool_use') {
          // Agent is done, extract final text response
          const textBlocks = response.content.filter(
            (block) => block.type === 'text'
          ) as Anthropic.TextBlock[];

          const output = textBlocks.map((b) => b.text).join('\n');

          // Calculate confidence score
          const confidence = await this.calculateConfidence(
            agent,
            prompt,
            output,
            toolsUsed,
            iterations
          );

          return {
            success: true,
            output,
            toolsUsed,
            tokensUsed: {
              input: totalInputTokens,
              output: totalOutputTokens,
            },
            confidence,
          };
        }

        // Execute tools
        const toolResults: Anthropic.ToolResultBlockParam[] = [];

        for (const toolUse of toolUseBlocks) {
          onProgress?.(`Using ${toolUse.name}...`);
          toolsUsed.push(toolUse.name);

          const result = await executeTool(
            toolUse.name,
            toolUse.input as Record<string, unknown>
          );

          toolResults.push({
            type: 'tool_result',
            tool_use_id: toolUse.id,
            content: result.success ? result.output : `Error: ${result.error}`,
          });
        }

        // Add tool results to messages
        messages.push({
          role: 'user',
          content: toolResults,
        });
      }

      return {
        success: false,
        output: '',
        error: 'Agent exceeded maximum iterations',
        toolsUsed,
        tokensUsed: {
          input: totalInputTokens,
          output: totalOutputTokens,
        },
      };
    } catch (error) {
      return {
        success: false,
        output: '',
        error: error instanceof Error ? error.message : 'Unknown error',
        toolsUsed,
        tokensUsed: {
          input: totalInputTokens,
          output: totalOutputTokens,
        },
      };
    }
  }

  /**
   * Calculate confidence score for agent output
   */
  private async calculateConfidence(
    agent: AgentDefinition,
    prompt: string,
    output: string,
    toolsUsed: string[],
    iterations: number
  ): Promise<ConfidenceScore> {
    // Quick confidence estimation based on heuristics
    // For more accuracy, you could use another AI call
    const breakdown: ConfidenceScore['breakdown'] = {};

    // Code quality - based on agent type and output patterns
    if (agent.id === 'code-reviewer' || agent.id === 'bug-hunter') {
      // Check if output contains specific findings
      const hasFindings = output.includes('Issue') ||
        output.includes('Bug') ||
        output.includes('Problem') ||
        output.includes('Warning');
      const hasRecommendations = output.includes('Recommend') ||
        output.includes('Suggest') ||
        output.includes('Should');
      breakdown.codeQuality = hasFindings && hasRecommendations ? 85 : 70;
    }

    // Completeness - based on output length and structure
    const outputLength = output.length;
    if (outputLength > 1000) {
      breakdown.completeness = 90;
    } else if (outputLength > 500) {
      breakdown.completeness = 75;
    } else if (outputLength > 200) {
      breakdown.completeness = 60;
    } else {
      breakdown.completeness = 40;
    }

    // Tools usage indicates thoroughness
    const toolCount = toolsUsed.length;
    if (toolCount >= 5) {
      breakdown.bestPractices = 90;
    } else if (toolCount >= 3) {
      breakdown.bestPractices = 75;
    } else if (toolCount >= 1) {
      breakdown.bestPractices = 60;
    } else {
      breakdown.bestPractices = 50;
    }

    // Check for security mentions
    if (output.toLowerCase().includes('security') ||
      output.toLowerCase().includes('vulnerability') ||
      output.toLowerCase().includes('injection') ||
      output.toLowerCase().includes('xss')) {
      breakdown.security = 85;
    } else {
      breakdown.security = 60;
    }

    // Test coverage indicator
    if (agent.id === 'test-generator') {
      const hasTestCases = output.includes('test(') ||
        output.includes('describe(') ||
        output.includes('it(') ||
        output.includes('expect(');
      breakdown.testCoverage = hasTestCases ? 85 : 50;
    }

    // Calculate overall confidence
    const scores = Object.values(breakdown).filter((v) => v !== undefined) as number[];
    const overall = scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 70;

    // Adjust for iterations (more iterations might mean more complex task)
    const iterationPenalty = Math.max(0, (iterations - 3) * 5);
    const adjustedOverall = Math.max(30, overall - iterationPenalty);

    // Generate suggestions for low confidence areas
    const suggestions: string[] = [];
    if (breakdown.completeness && breakdown.completeness < 70) {
      suggestions.push('Consider providing more detailed analysis');
    }
    if (breakdown.testCoverage && breakdown.testCoverage < 70) {
      suggestions.push('Add more test cases for edge cases');
    }
    if (breakdown.security && breakdown.security < 70) {
      suggestions.push('Review for potential security implications');
    }

    return {
      overall: adjustedOverall,
      breakdown,
      reasoning: this.generateConfidenceReasoning(adjustedOverall, iterations, toolsUsed.length),
      suggestions: suggestions.length > 0 ? suggestions : undefined,
    };
  }

  /**
   * Generate human-readable confidence reasoning
   */
  private generateConfidenceReasoning(
    overall: number,
    iterations: number,
    toolCount: number
  ): string {
    if (overall >= 85) {
      return `High confidence: Thorough analysis with ${toolCount} tools across ${iterations} iteration(s)`;
    } else if (overall >= 70) {
      return `Good confidence: Solid analysis completed in ${iterations} iteration(s)`;
    } else if (overall >= 50) {
      return `Moderate confidence: Basic analysis completed, may benefit from additional review`;
    } else {
      return `Low confidence: Limited analysis, recommend manual verification`;
    }
  }

  /**
   * Run multiple agents in parallel
   */
  async runAgentsParallel(
    tasks: Array<{ agentId: string; prompt: string }>,
    context?: AgentContext,
    onProgress?: (agentId: string, message: string) => void
  ): Promise<Map<string, AgentResult>> {
    const results = new Map<string, AgentResult>();

    const promises = tasks.map(async (task) => {
      const result = await this.runAgent(
        task.agentId,
        task.prompt,
        context,
        (msg) => onProgress?.(task.agentId, msg)
      );
      results.set(task.agentId, result);
    });

    await Promise.all(promises);
    return results;
  }

  /**
   * Get list of available agents
   */
  getAvailableAgents(): AgentDefinition[] {
    return listAgents();
  }
}

// Singleton instance
let runnerInstance: AgentRunner | null = null;

export function getAgentRunner(): AgentRunner {
  if (!runnerInstance) {
    runnerInstance = new AgentRunner();
  }
  return runnerInstance;
}
