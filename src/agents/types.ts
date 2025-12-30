/**
 * BharathBuild - Agent System Types
 */

export interface AgentDefinition {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  tools: string[];  // List of tool names this agent can use
  temperature?: number;
  maxTokens?: number;
}

export interface AgentContext {
  workingDirectory: string;
  parentConversation?: string[];
  variables?: Record<string, string>;
}

export interface AgentResult {
  success: boolean;
  output: string;
  error?: string;
  toolsUsed?: string[];
  tokensUsed?: {
    input: number;
    output: number;
  };

  // Confidence scoring (0-100)
  confidence?: ConfidenceScore;
}

/**
 * Confidence Score for agent responses
 * Like Claude Code's confidence indicators
 */
export interface ConfidenceScore {
  overall: number;           // 0-100 overall confidence

  // Breakdown by category
  breakdown?: {
    codeQuality?: number;    // Confidence in code correctness
    completeness?: number;   // How complete is the solution
    testCoverage?: number;   // Are tests adequate
    bestPractices?: number;  // Following best practices
    security?: number;       // Security considerations
  };

  // Explanation
  reasoning?: string;        // Why this confidence level

  // Recommendations if low confidence
  suggestions?: string[];    // What could improve confidence
}

export interface AgentTask {
  id: string;
  agentId: string;
  prompt: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  result?: AgentResult;
  startedAt?: string;
  completedAt?: string;
}
