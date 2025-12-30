# BharathBuild Proxy Server

A customizable proxy server that sits between BharathBuild CLI and the Anthropic API.

## Features

- **Custom Authentication**: Use your own API keys
- **Rate Limiting**: Control request rates per API key
- **Usage Tracking**: Monitor token usage per user
- **Request Logging**: Full audit trail of all requests
- **Streaming Support**: Full support for streaming responses
- **Custom System Prompts**: Inject custom instructions

## Setup

```bash
# Navigate to proxy server directory
cd proxy-server

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your settings
# Set ANTHROPIC_API_KEY and BHARATHBUILD_API_KEYS

# Build
npm run build

# Start server
npm start

# Or run in development mode
npm run dev
```

## Configuration

Edit `.env` file:

```env
# Server settings
PORT=3000
HOST=0.0.0.0

# Your Anthropic API Key
ANTHROPIC_API_KEY=sk-ant-...

# Valid BharathBuild API keys (comma-separated)
BHARATHBUILD_API_KEYS=key1,key2,key3

# Rate limit (requests per minute)
RATE_LIMIT_RPM=60
```

## API Endpoints

### POST /v1/messages
Main chat completion endpoint. Compatible with Anthropic API format.

**Headers:**
- `Authorization: Bearer <your-bharathbuild-api-key>`
- `Content-Type: application/json`

**Body:**
```json
{
  "model": "claude-sonnet-4-20250514",
  "max_tokens": 4096,
  "messages": [
    { "role": "user", "content": "Hello!" }
  ],
  "stream": false
}
```

### GET /v1/models
List available models.

### GET /v1/usage
Get usage statistics for your API key.

### GET /health
Health check endpoint.

## Using with BharathBuild CLI

Configure BharathBuild CLI to use your proxy:

```bash
# Set environment variables
export USE_PROXY=true
export BHARATHBUILD_API_URL=http://localhost:3000
export BHARATHBUILD_API_KEY=your-key-here

# Start BharathBuild CLI
bharathbuild
```

Or create a `.env` file in your project:

```env
USE_PROXY=true
BHARATHBUILD_API_URL=http://localhost:3000
BHARATHBUILD_API_KEY=your-key-here
```

## Customization

### Adding Custom System Prompts

Edit `src/server.ts` to modify the system prompt prefix:

```typescript
const customSystemPrefix = `
[BharathBuild Enterprise]
Company: Your Company Name
User: ${apiKey}
Session: ${requestId}

Additional Instructions:
- Follow company coding standards
- Use approved libraries only
`;
```

### Adding Usage Limits

Implement token limits per API key:

```typescript
const tokenLimits = new Map<string, number>();
tokenLimits.set('basic-key', 100000);  // 100k tokens/month
tokenLimits.set('premium-key', 1000000);  // 1M tokens/month
```

### Database Integration

Replace in-memory storage with a database:

```typescript
// Example with PostgreSQL
import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function recordUsage(record: UsageRecord) {
  await pool.query(
    'INSERT INTO usage (id, api_key, model, input_tokens, output_tokens) VALUES ($1, $2, $3, $4, $5)',
    [record.id, record.apiKey, record.model, record.inputTokens, record.outputTokens]
  );
}
```

## Production Deployment

### Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY dist ./dist
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

### Environment Variables for Production

```env
NODE_ENV=production
PORT=3000
ANTHROPIC_API_KEY=sk-ant-...
BHARATHBUILD_API_KEYS=...
RATE_LIMIT_RPM=60
LOG_LEVEL=info
```

## Security Considerations

1. **API Keys**: Store in environment variables, never in code
2. **HTTPS**: Use a reverse proxy (nginx) for TLS termination
3. **Rate Limiting**: Adjust based on your needs
4. **Logging**: Don't log sensitive message content in production
5. **Validation**: Always validate input data

## License

MIT
