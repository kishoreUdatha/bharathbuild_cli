/**
 * BharathBuild - Authentication Manager
 *
 * Handles login, logout, and token management
 */

import * as readline from 'readline';
import {
  saveCredentials,
  clearCredentials,
  isLoggedIn,
  getAuthToken,
  getCredentials,
} from './storage';
import { LoginResponse, BharathBuildCredentials } from './types';
import { theme, printSuccess, printError, printInfo } from '../cli/ui/theme';

/**
 * BharathBuild Auth Manager
 */
export class AuthManager {
  private backendUrl: string;

  constructor(backendUrl?: string) {
    // Your BharathBuild backend URL
    this.backendUrl = backendUrl || process.env.BHARATHBUILD_API_URL || 'https://api.bharathbuild.com';
  }

  /**
   * Interactive login flow
   */
  async loginInteractive(): Promise<boolean> {
    console.log();
    console.log(theme.brand('  BharathBuild Login'));
    console.log();

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const question = (prompt: string): Promise<string> => {
      return new Promise((resolve) => {
        rl.question(prompt, (answer) => {
          resolve(answer);
        });
      });
    };

    try {
      console.log(theme.textDim('  Choose login method:'));
      console.log(theme.textDim('  1. API Key'));
      console.log(theme.textDim('  2. Email & Password'));
      console.log();

      const choice = await question(theme.primary('  Choice (1 or 2): '));

      if (choice === '1') {
        // API Key login
        console.log();
        console.log(theme.textDim('  Get your API key from: https://bharathbuild.com/settings/api'));
        const apiKey = await question(theme.primary('  API Key: '));

        if (!apiKey.trim()) {
          printError('API key is required');
          rl.close();
          return false;
        }

        return await this.loginWithApiKey(apiKey.trim());
      } else if (choice === '2') {
        // Email/Password login
        const email = await question(theme.primary('  Email: '));
        const password = await question(theme.primary('  Password: '));

        if (!email.trim() || !password.trim()) {
          printError('Email and password are required');
          rl.close();
          return false;
        }

        return await this.loginWithEmail(email.trim(), password);
      } else {
        printError('Invalid choice');
        rl.close();
        return false;
      }
    } finally {
      rl.close();
    }
  }

  /**
   * Login with API key
   */
  async loginWithApiKey(apiKey: string): Promise<boolean> {
    console.log();
    console.log(theme.textDim('  Validating API key...'));

    try {
      // Validate the API key with your backend
      const response = await this.validateApiKey(apiKey);

      if (response.success) {
        const credentials: BharathBuildCredentials = {
          apiKey: apiKey,
          email: response.user?.email,
        };

        saveCredentials(credentials);
        console.log();
        printSuccess(`Logged in as ${response.user?.email || 'BharathBuild User'}`);

        if (response.user?.plan) {
          printInfo(`Plan: ${response.user.plan}`);
        }

        return true;
      } else {
        printError(response.message || 'Invalid API key');
        return false;
      }
    } catch (error) {
      // For now, accept any API key format for local development
      // In production, this should validate against your backend
      if (apiKey.startsWith('bb_') || apiKey.startsWith('bharath_')) {
        const credentials: BharathBuildCredentials = {
          apiKey: apiKey,
        };
        saveCredentials(credentials);
        console.log();
        printSuccess('Logged in successfully');
        return true;
      }

      printError(`Login failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return false;
    }
  }

  /**
   * Login with email and password
   */
  async loginWithEmail(email: string, password: string): Promise<boolean> {
    console.log();
    console.log(theme.textDim('  Logging in...'));

    try {
      const response = await fetch(`${this.backendUrl}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json() as LoginResponse;

      if (data.success && data.accessToken) {
        const credentials: BharathBuildCredentials = {
          email: email,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          expiresAt: data.expiresIn ? Date.now() + data.expiresIn * 1000 : undefined,
        };

        saveCredentials(credentials);
        console.log();
        printSuccess(`Logged in as ${email}`);
        return true;
      } else {
        printError(data.message || 'Login failed');
        return false;
      }
    } catch (error) {
      printError(`Login failed: ${error instanceof Error ? error.message : 'Could not connect to server'}`);
      return false;
    }
  }

  /**
   * Validate API key with backend
   */
  private async validateApiKey(apiKey: string): Promise<LoginResponse> {
    try {
      const response = await fetch(`${this.backendUrl}/auth/validate-key`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
      });

      return await response.json() as LoginResponse;
    } catch {
      // If backend is not available, accept specific key formats
      if (apiKey.startsWith('bb_') || apiKey.startsWith('bharath_')) {
        return { success: true };
      }
      throw new Error('Could not validate API key');
    }
  }

  /**
   * Logout
   */
  logout(): void {
    clearCredentials();
    printSuccess('Logged out successfully');
  }

  /**
   * Check if authenticated
   */
  isAuthenticated(): boolean {
    return isLoggedIn();
  }

  /**
   * Get current auth token
   */
  getToken(): string | null {
    return getAuthToken();
  }

  /**
   * Get current user info
   */
  getCurrentUser(): { email?: string } | null {
    const creds = getCredentials();
    if (!creds) return null;

    return {
      email: creds.email,
    };
  }

  /**
   * Show login status
   */
  showStatus(): void {
    console.log();
    console.log(theme.brand('  Authentication Status'));
    console.log();

    if (this.isAuthenticated()) {
      const user = this.getCurrentUser();
      printSuccess('Logged in');
      if (user?.email) {
        console.log(theme.textDim(`  Email: ${user.email}`));
      }
    } else {
      printInfo('Not logged in');
      console.log(theme.textDim('  Run /login to authenticate'));
    }
    console.log();
  }
}

// Singleton
let authManager: AuthManager | null = null;

export function getAuthManager(): AuthManager {
  if (!authManager) {
    authManager = new AuthManager();
  }
  return authManager;
}
