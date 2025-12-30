/**
 * BharathBuild - Credential Storage
 *
 * Stores credentials securely in user's home directory
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { AuthConfig, BharathBuildCredentials } from './types';

const CONFIG_DIR = path.join(os.homedir(), '.bharathbuild');
const AUTH_FILE = path.join(CONFIG_DIR, 'auth.json');

/**
 * Ensure config directory exists
 */
function ensureConfigDir(): void {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

/**
 * Load auth config from disk
 */
export function loadAuthConfig(): AuthConfig {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const content = fs.readFileSync(AUTH_FILE, 'utf-8');
      return JSON.parse(content);
    }
  } catch (error) {
    // Ignore errors, return default
  }

  return {
    isLoggedIn: false,
  };
}

/**
 * Save auth config to disk
 */
export function saveAuthConfig(config: AuthConfig): void {
  ensureConfigDir();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(config, null, 2), 'utf-8');

  // Set restrictive permissions (owner read/write only)
  try {
    fs.chmodSync(AUTH_FILE, 0o600);
  } catch {
    // Windows may not support chmod
  }
}

/**
 * Save credentials
 */
export function saveCredentials(credentials: BharathBuildCredentials): void {
  const config = loadAuthConfig();
  config.credentials = credentials;
  config.isLoggedIn = true;
  config.lastLogin = new Date().toISOString();
  saveAuthConfig(config);
}

/**
 * Get stored credentials
 */
export function getCredentials(): BharathBuildCredentials | null {
  const config = loadAuthConfig();
  return config.credentials || null;
}

/**
 * Clear credentials (logout)
 */
export function clearCredentials(): void {
  const config: AuthConfig = {
    isLoggedIn: false,
  };
  saveAuthConfig(config);
}

/**
 * Check if user is logged in
 */
export function isLoggedIn(): boolean {
  const config = loadAuthConfig();

  if (!config.isLoggedIn || !config.credentials) {
    return false;
  }

  // Check if token is expired
  if (config.credentials.expiresAt) {
    if (Date.now() > config.credentials.expiresAt) {
      return false;
    }
  }

  // Must have either apiKey or accessToken
  return !!(config.credentials.apiKey || config.credentials.accessToken);
}

/**
 * Get the API key or access token for API calls
 */
export function getAuthToken(): string | null {
  const creds = getCredentials();
  if (!creds) return null;

  return creds.accessToken || creds.apiKey || null;
}
