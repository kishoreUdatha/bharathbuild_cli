/**
 * BharathBuild - Authentication Types
 */

export interface BharathBuildCredentials {
  email?: string;
  apiKey?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
}

export interface AuthConfig {
  credentials?: BharathBuildCredentials;
  isLoggedIn: boolean;
  lastLogin?: string;
}

export interface LoginResponse {
  success: boolean;
  message?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  user?: {
    email: string;
    name?: string;
    plan?: string;
  };
}

export interface AuthProvider {
  login(email: string, password: string): Promise<LoginResponse>;
  loginWithApiKey(apiKey: string): Promise<LoginResponse>;
  logout(): Promise<void>;
  refreshToken(): Promise<LoginResponse>;
  isAuthenticated(): boolean;
  getAccessToken(): string | null;
}
