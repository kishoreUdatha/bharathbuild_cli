/**
 * BharathBuild Proxy Server
 *
 * This server acts as a proxy between BharathBuild CLI and Anthropic API.
 * It allows you to:
 * - Add custom authentication
 * - Track usage and analytics
 * - Rate limit requests
 * - Add custom system prompts
 * - Log all interactions
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import Anthropic from '@anthropic-ai/sdk';
import { v4 as uuidv4 } from 'uuid';
import * as dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

// Anthropic client
const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// Valid API keys (in production, use a database)
const validApiKeys = new Set(
  (process.env.BHARATHBUILD_API_KEYS || '').split(',').filter(Boolean)
);

// Rate limiting storage (in production, use Redis)
const rateLimits = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_RPM = parseInt(process.env.RATE_LIMIT_RPM || '60');

// Usage tracking (in production, use a database)
interface UsageRecord {
  id: string;
  apiKey: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  timestamp: Date;
  endpoint: string;
}
const usageRecords: UsageRecord[] = [];

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Request logging
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// Authentication middleware
function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid authorization header' });
    return;
  }

  const apiKey = authHeader.replace('Bearer ', '');

  // If no keys configured, allow all (development mode)
  if (validApiKeys.size === 0) {
    (req as any).apiKey = 'development';
    next();
    return;
  }

  if (!validApiKeys.has(apiKey)) {
    res.status(401).json({ error: 'Invalid API key' });
    return;
  }

  (req as any).apiKey = apiKey;
  next();
}

// Rate limiting middleware
function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const apiKey = (req as any).apiKey || 'anonymous';
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute

  let limit = rateLimits.get(apiKey);

  if (!limit || now > limit.resetAt) {
    limit = { count: 0, resetAt: now + windowMs };
    rateLimits.set(apiKey, limit);
  }

  limit.count++;

  if (limit.count > RATE_LIMIT_RPM) {
    res.status(429).json({
      error: 'Rate limit exceeded',
      retryAfter: Math.ceil((limit.resetAt - now) / 1000),
    });
    return;
  }

  res.setHeader('X-RateLimit-Limit', RATE_LIMIT_RPM.toString());
  res.setHeader('X-RateLimit-Remaining', (RATE_LIMIT_RPM - limit.count).toString());
  res.setHeader('X-RateLimit-Reset', limit.resetAt.toString());

  next();
}

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    service: 'BharathBuild Proxy Server',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// Usage statistics endpoint
app.get('/v1/usage', authenticate, (req: Request, res: Response) => {
  const apiKey = (req as any).apiKey;
  const userRecords = usageRecords.filter((r) => r.apiKey === apiKey);

  const totalInputTokens = userRecords.reduce((sum, r) => sum + r.inputTokens, 0);
  const totalOutputTokens = userRecords.reduce((sum, r) => sum + r.outputTokens, 0);

  res.json({
    totalRequests: userRecords.length,
    totalInputTokens,
    totalOutputTokens,
    totalTokens: totalInputTokens + totalOutputTokens,
    records: userRecords.slice(-100), // Last 100 records
  });
});

// Main messages endpoint - proxies to Anthropic
app.post('/v1/messages', authenticate, rateLimit, async (req: Request, res: Response) => {
  const apiKey = (req as any).apiKey;
  const requestId = uuidv4();

  try {
    const {
      model,
      max_tokens,
      messages,
      system,
      tools,
      stream,
      temperature,
      top_p,
      top_k,
    } = req.body;

    // Validate required fields
    if (!model || !messages || !max_tokens) {
      res.status(400).json({
        error: 'Missing required fields: model, messages, max_tokens',
      });
      return;
    }

    // Add custom BharathBuild system prompt prefix (optional)
    const customSystemPrefix = `[BharathBuild Session: ${requestId}]\n\n`;
    const enhancedSystem = system ? customSystemPrefix + system : customSystemPrefix;

    console.log(`[${requestId}] Processing request - Model: ${model}, Messages: ${messages.length}`);

    if (stream) {
      // Handle streaming response
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Request-Id', requestId);

      const streamResponse = anthropic.messages.stream({
        model,
        max_tokens,
        messages,
        system: enhancedSystem,
        tools,
        temperature,
        top_p,
        top_k,
      });

      let inputTokens = 0;
      let outputTokens = 0;

      streamResponse.on('message', (message) => {
        inputTokens = message.usage.input_tokens;
        outputTokens = message.usage.output_tokens;
      });

      // Forward stream events to client
      for await (const event of streamResponse) {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      }

      // Record usage
      usageRecords.push({
        id: requestId,
        apiKey,
        model,
        inputTokens,
        outputTokens,
        timestamp: new Date(),
        endpoint: '/v1/messages',
      });

      res.write('data: [DONE]\n\n');
      res.end();
    } else {
      // Handle non-streaming response
      const response = await anthropic.messages.create({
        model,
        max_tokens,
        messages,
        system: enhancedSystem,
        tools,
        temperature,
        top_p,
        top_k,
      });

      // Record usage
      usageRecords.push({
        id: requestId,
        apiKey,
        model,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        timestamp: new Date(),
        endpoint: '/v1/messages',
      });

      console.log(`[${requestId}] Completed - Tokens: ${response.usage.input_tokens}/${response.usage.output_tokens}`);

      res.setHeader('X-Request-Id', requestId);
      res.json(response);
    }
  } catch (error) {
    console.error(`[${requestId}] Error:`, error);

    if (error instanceof Anthropic.APIError) {
      res.status(error.status || 500).json({
        error: error.message,
        type: error.name,
        requestId,
      });
    } else {
      res.status(500).json({
        error: 'Internal server error',
        requestId,
      });
    }
  }
});

// List available models
app.get('/v1/models', authenticate, (req: Request, res: Response) => {
  res.json({
    models: [
      { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4' },
      { id: 'claude-opus-4-20250514', name: 'Claude Opus 4' },
      { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet' },
      { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku' },
    ],
  });
});

// API key management (for admin)
app.post('/admin/keys', (req: Request, res: Response) => {
  const adminKey = req.headers['x-admin-key'];

  if (adminKey !== process.env.ADMIN_KEY) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { action, key } = req.body;

  if (action === 'add' && key) {
    validApiKeys.add(key);
    res.json({ success: true, message: 'Key added' });
  } else if (action === 'remove' && key) {
    validApiKeys.delete(key);
    res.json({ success: true, message: 'Key removed' });
  } else if (action === 'list') {
    res.json({ keys: Array.from(validApiKeys) });
  } else {
    res.status(400).json({ error: 'Invalid action' });
  }
});

// Error handling
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(Number(PORT), HOST, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║         BharathBuild Proxy Server                ║');
  console.log('║                                                  ║');
  console.log(`║  Server running at http://${HOST}:${PORT}          ║`);
  console.log('║                                                  ║');
  console.log('║  Endpoints:                                      ║');
  console.log('║    POST /v1/messages  - Chat completions         ║');
  console.log('║    GET  /v1/models    - List models              ║');
  console.log('║    GET  /v1/usage     - Usage statistics         ║');
  console.log('║    GET  /health       - Health check             ║');
  console.log('║                                                  ║');
  console.log('╚══════════════════════════════════════════════════╝');
  console.log('');
});

export default app;
