/**
 * BharathBuild Backend Client
 *
 * Connects to BharatBuild_AI backend's agentic endpoint
 * instead of direct Anthropic API calls
 */

import { config } from '../config/settings';

export interface AgenticMessage {
  role: 'user' | 'assistant';
  content: string | AgenticContent[];
}

export interface AgenticContent {
  type: 'text' | 'tool_use' | 'tool_result';
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string;
}

export interface AgenticRequest {
  messages: AgenticMessage[];
  tool_results?: ToolResultInput[];
  working_directory?: string;
  model?: string;
  max_tokens?: number;
}

export interface ToolResultInput {
  tool_use_id: string;
  content: string;
  is_error?: boolean;
}

export interface AgenticResponse {
  id: string;
  content: AgenticContent[];
  stop_reason: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

export class BackendClient {
  private baseUrl: string;
  private token: string | null = null;

  constructor() {
    this.baseUrl = config.bharathbuildApiUrl || 'http://localhost:8000/api/v1';
  }

  /**
   * Set auth token for requests
   */
  setToken(token: string): void {
    this.token = token;
  }

  /**
   * Login with email and password
   */
  async login(email: string, password: string): Promise<{ success: boolean; token?: string; error?: string }> {
    try {
      const response = await fetch(`${this.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const errorData = await response.json() as { detail?: string };
        return { success: false, error: errorData.detail || 'Login failed' };
      }

      const data = await response.json() as { access_token: string };
      this.token = data.access_token;
      return { success: true, token: data.access_token };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Login failed' };
    }
  }

  /**
   * Check if authenticated
   */
  isAuthenticated(): boolean {
    return !!this.token;
  }

  /**
   * Send agentic chat request to backend
   */
  async chat(request: AgenticRequest): Promise<AgenticResponse> {
    const url = `${this.baseUrl}/agentic/chat`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        messages: request.messages,
        tool_results: request.tool_results,
        working_directory: request.working_directory || process.cwd(),
        model: request.model || config.defaultModel,
        max_tokens: request.max_tokens || config.maxTokens,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Backend error ${response.status}: ${errorText}`);
    }

    return await response.json() as AgenticResponse;
  }

  /**
   * Stream agentic chat (SSE)
   */
  async *streamChat(request: AgenticRequest): AsyncGenerator<AgenticContent> {
    const url = `${this.baseUrl}/agentic/stream`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream',
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        messages: request.messages,
        tool_results: request.tool_results,
        working_directory: request.working_directory || process.cwd(),
        model: request.model || config.defaultModel,
        max_tokens: request.max_tokens || config.maxTokens,
      }),
    });

    if (!response.ok || !response.body) {
      const errorText = await response.text();
      throw new Error(`Backend error ${response.status}: ${errorText}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') return;

          try {
            const parsed = JSON.parse(data);
            yield parsed;
          } catch {
            // Skip invalid JSON
          }
        }
      }
    }
  }

  /**
   * Simple chat without tools
   */
  async simpleChat(prompt: string): Promise<string> {
    const response = await this.chat({
      messages: [{ role: 'user', content: prompt }],
    });

    const textContent = response.content.find((c) => c.type === 'text');
    return textContent?.text || '';
  }

  /**
   * Check if backend is available
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl.replace('/api/v1', '')}/health`);
      return response.ok;
    } catch {
      return false;
    }
  }
}

// Singleton
let backendClientInstance: BackendClient | null = null;

export function getBackendClient(): BackendClient {
  if (!backendClientInstance) {
    backendClientInstance = new BackendClient();
  }
  return backendClientInstance;
}
