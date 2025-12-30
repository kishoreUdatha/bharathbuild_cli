import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// Load environment variables
dotenv.config();

export interface BharathBuildConfig {
  // API Configuration
  bharathbuildApiUrl: string;

  // Model Configuration
  defaultModel: string;
  maxTokens: number;

  // Paths
  configDir: string;
  historyFile: string;
}

const CONFIG_DIR = path.join(os.homedir(), '.bharathbuild');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
const HISTORY_FILE = path.join(CONFIG_DIR, 'history.json');
const AUTH_FILE = path.join(CONFIG_DIR, 'auth.json');

// Ensure config directory exists
if (!fs.existsSync(CONFIG_DIR)) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
}

function loadConfig(): Partial<BharathBuildConfig> {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const content = fs.readFileSync(CONFIG_FILE, 'utf-8');
      return JSON.parse(content);
    }
  } catch (error) {
    console.error('Error loading config file:', error);
  }
  return {};
}

function saveConfig(config: Partial<BharathBuildConfig>): void {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
  } catch (error) {
    console.error('Error saving config file:', error);
  }
}

const fileConfig = loadConfig();

export const config: BharathBuildConfig = {
  // BharathBuild API URL (your backend that proxies to Anthropic)
  bharathbuildApiUrl: process.env.BHARATHBUILD_API_URL || fileConfig.bharathbuildApiUrl || 'https://api.bharathbuild.com',

  // Model settings
  defaultModel: process.env.DEFAULT_MODEL || fileConfig.defaultModel || 'claude-sonnet-4-20250514',
  maxTokens: parseInt(process.env.MAX_TOKENS || '') || fileConfig.maxTokens || 8192,

  // Paths
  configDir: CONFIG_DIR,
  historyFile: HISTORY_FILE,
};

export function updateConfig(updates: Partial<BharathBuildConfig>): void {
  const currentConfig = loadConfig();
  const newConfig = { ...currentConfig, ...updates };
  saveConfig(newConfig);

  // Update runtime config
  Object.assign(config, updates);
}

/**
 * Check if user is logged in (reads auth file directly)
 */
function checkLoggedIn(): boolean {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const content = fs.readFileSync(AUTH_FILE, 'utf-8');
      const authConfig = JSON.parse(content);

      if (!authConfig.isLoggedIn || !authConfig.credentials) {
        return false;
      }

      // Check if token is expired
      if (authConfig.credentials.expiresAt) {
        if (Date.now() > authConfig.credentials.expiresAt) {
          return false;
        }
      }

      return !!(authConfig.credentials.apiKey || authConfig.credentials.accessToken);
    }
  } catch {
    // Ignore errors
  }
  return false;
}

/**
 * Get auth token from stored credentials
 */
function getStoredToken(): string | null {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const content = fs.readFileSync(AUTH_FILE, 'utf-8');
      const authConfig = JSON.parse(content);
      const creds = authConfig.credentials;

      if (creds) {
        return creds.accessToken || creds.apiKey || null;
      }
    }
  } catch {
    // Ignore errors
  }
  return null;
}

/**
 * Get the API key from stored credentials
 */
export function getApiKey(): string {
  // For testing: allow ANTHROPIC_API_KEY environment variable
  if (process.env.ANTHROPIC_API_KEY) {
    return process.env.ANTHROPIC_API_KEY;
  }

  const token = getStoredToken();
  return token || '';
}

/**
 * Get the API URL for BharathBuild backend
 */
export function getApiUrl(): string {
  return config.bharathbuildApiUrl;
}

/**
 * Validate configuration - checks if user is logged in
 */
export function validateConfig(): { valid: boolean; errors: string[]; needsLogin: boolean } {
  const errors: string[] = [];
  let needsLogin = false;

  if (!checkLoggedIn()) {
    errors.push('You are not logged in');
    needsLogin = true;
  }

  return {
    valid: errors.length === 0,
    errors,
    needsLogin,
  };
}

export default config;
