/**
 * BharathBuild API Client
 *
 * This module provides a unified interface for API calls.
 * It can route requests either:
 * 1. Directly to Anthropic API
 * 2. Through your BharathBuild proxy server
 *
 * To use your own proxy:
 * 1. Set USE_PROXY=true in your .env
 * 2. Set BHARATHBUILD_API_URL to your server URL
 * 3. Set BHARATHBUILD_API_KEY to your API key
 *
 * Your proxy server should implement the same API as Anthropic's Messages API
 */

import { config, getApiKey } from '../config/settings';

export interface ProxyRequestOptions {
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: Record<string, unknown>;
  headers?: Record<string, string>;
}

export interface ProxyResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export class BharathBuildProxyClient {
  private baseUrl: string;
  private apiKey: string;

  constructor() {
    this.baseUrl = config.bharathbuildApiUrl;
    this.apiKey = getApiKey();
  }

  async request<T>(options: ProxyRequestOptions): Promise<ProxyResponse<T>> {
    const url = `${this.baseUrl}${options.endpoint}`;

    try {
      const response = await fetch(url, {
        method: options.method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
          'X-BharathBuild-Client': 'cli',
          'X-BharathBuild-Version': '1.0.0',
          ...options.headers,
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });

      if (!response.ok) {
        const errorText = await response.text();
        return {
          success: false,
          error: `HTTP ${response.status}: ${errorText}`,
        };
      }

      const data = await response.json();
      return {
        success: true,
        data: data as T,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Send a chat completion request through the proxy
   */
  async chatCompletion(params: {
    model: string;
    messages: Array<{ role: string; content: string | unknown[] }>;
    max_tokens: number;
    system?: string;
    tools?: unknown[];
  }): Promise<ProxyResponse> {
    return this.request({
      endpoint: '/v1/messages',
      method: 'POST',
      body: params,
    });
  }

  /**
   * Stream a chat completion through the proxy
   * Your proxy should support SSE (Server-Sent Events)
   */
  async *streamChatCompletion(params: {
    model: string;
    messages: Array<{ role: string; content: string | unknown[] }>;
    max_tokens: number;
    system?: string;
    tools?: unknown[];
  }): AsyncGenerator<string> {
    const url = `${this.baseUrl}/v1/messages`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        'X-BharathBuild-Client': 'cli',
        'Accept': 'text/event-stream',
      },
      body: JSON.stringify({
        ...params,
        stream: true,
      }),
    });

    if (!response.ok || !response.body) {
      throw new Error(`HTTP ${response.status}: Failed to stream`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      yield chunk;
    }
  }

  /**
   * Log usage/analytics to your backend
   */
  async logUsage(data: {
    sessionId: string;
    inputTokens: number;
    outputTokens: number;
    model: string;
    toolsUsed: string[];
  }): Promise<void> {
    await this.request({
      endpoint: '/v1/usage',
      method: 'POST',
      body: data,
    });
  }

  /**
   * Check API health
   */
  async healthCheck(): Promise<boolean> {
    const response = await this.request({
      endpoint: '/health',
      method: 'GET',
    });
    return response.success;
  }
}

// Singleton instance
let proxyClientInstance: BharathBuildProxyClient | null = null;

export function getProxyClient(): BharathBuildProxyClient {
  if (!proxyClientInstance) {
    proxyClientInstance = new BharathBuildProxyClient();
  }
  return proxyClientInstance;
}
