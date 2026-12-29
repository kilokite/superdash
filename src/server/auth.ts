import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ConnectionMode, PromptConfig } from './types.js';

const COOKIE_NAME = 'superdash_session';
const SCRYPT_KEYLEN = 64;

export const DEFAULT_PROMPT_CONFIG: PromptConfig = {
  connectionMode: 'ssh',
  hostAlias: '',
  sshUser: '',
  mcpServerName: '',
  customConnectText: '',
  extraInstructions: '',
  customTemplate: '',
};

const VALID_MODES = new Set<ConnectionMode>(['ssh', 'ssh-mcp', 'local', 'custom']);

export function sanitizePromptConfig(input: Partial<PromptConfig> | undefined): PromptConfig {
  const mode = input?.connectionMode && VALID_MODES.has(input.connectionMode) ? input.connectionMode : 'ssh';
  const clamp = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  return {
    connectionMode: mode,
    hostAlias: clamp(input?.hostAlias, 120),
    sshUser: clamp(input?.sshUser, 64),
    mcpServerName: clamp(input?.mcpServerName, 80),
    customConnectText: clamp(input?.customConnectText, 400),
    extraInstructions: clamp(input?.extraInstructions, 800),
    customTemplate: clamp(input?.customTemplate, 2000),
  };
}

export interface SuperDashConfig {
  auth?: {
    passwordHash?: string;
    sessionSecret?: string;
  };
  prompt?: Partial<PromptConfig>;
}

interface ConfigCache {
  configPath: string;
  mtimeMs: number;
  data: SuperDashConfig;
}

let cache: ConfigCache | null = null;
let fallbackEphemeralSecret = crypto.randomBytes(32).toString('hex');

// Simple in-memory login rate limiter (10 failed attempts / 5 min per IP)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 5 * 60 * 1000;

export function getConfigPath(rootDir: string): string {
  return path.resolve(process.env.SUPERDASH_CONFIG || path.join(rootDir, 'config.json'));
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function readConfig(configPath: string): SuperDashConfig {
  try {
    if (!fs.existsSync(configPath)) {
      cache = { configPath, mtimeMs: -1, data: {} };
      return {};
    }
    const stat = fs.statSync(configPath);
    if (cache && cache.configPath === configPath && cache.mtimeMs === stat.mtimeMs) {
      return cache.data;
    }
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as SuperDashConfig;
    cache = { configPath, mtimeMs: stat.mtimeMs, data: parsed || {} };
    return cache.data;
  } catch {
    return {};
  }
}

export function writePasswordToConfig(configPath: string, newPassword: string | null): void {
  let existing: SuperDashConfig = {};
  try {
    if (fs.existsSync(configPath)) {
      existing = JSON.parse(fs.readFileSync(configPath, 'utf8')) as SuperDashConfig;
    }
  } catch {
    existing = {};
  }

  const nextSecret = crypto.randomBytes(32).toString('hex');
  if (newPassword && newPassword.length > 0) {
    existing.auth = {
      passwordHash: hashPassword(newPassword),
      sessionSecret: nextSecret,
    };
  } else {
    existing.auth = {
      passwordHash: '',
      sessionSecret: nextSecret,
    };
  }

  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(existing, null, 2) + '\n', {
    encoding: 'utf8',
    mode: 0o600,
  });
  try {
    fs.chmodSync(configPath, 0o600);
  } catch {
    // ignore on Windows
  }
  cache = null;
}

export function readPromptConfig(configPath: string): PromptConfig {
  const cfg = readConfig(configPath);
  return sanitizePromptConfig(cfg.prompt);
}

export function writePromptConfig(configPath: string, input: Partial<PromptConfig>): PromptConfig {
  let existing: SuperDashConfig = {};
  try {
    if (fs.existsSync(configPath)) {
      existing = JSON.parse(fs.readFileSync(configPath, 'utf8')) as SuperDashConfig;
    }
  } catch {
    existing = {};
  }
  const clean = sanitizePromptConfig(input);
  existing.prompt = clean;
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(existing, null, 2) + '\n', {
    encoding: 'utf8',
    mode: 0o600,
  });
  try {
    fs.chmodSync(configPath, 0o600);
  } catch {
    // ignore on Windows
  }
  cache = null;
  return clean;
}

export class AuthService {
  private configPath: string;

  constructor(rootDir: string) {
    this.configPath = getConfigPath(rootDir);
  }

  public getConfigFilePath(): string {
    return this.configPath;
  }

  private getEnvPassword(): string {
    return (process.env.DASH_PASSWORD || '').trim();
  }

  private getConfigHash(): string {
    const cfg = readConfig(this.configPath);
    return (cfg.auth?.passwordHash || '').trim();
  }

  private getSigningSecret(): string {
    const cfg = readConfig(this.configPath);
    if (cfg.auth?.sessionSecret) return cfg.auth.sessionSecret;
    if (process.env.DASH_SECRET) return process.env.DASH_SECRET;
    const hash = this.getConfigHash();
    if (hash) return `superdash:${hash}`;
    const envPass = this.getEnvPassword();
    if (envPass) return `superdash:${envPass}`;
    return fallbackEphemeralSecret;
  }

  public getAuthSource(): 'config' | 'env' | 'none' {
    if (this.getConfigHash()) return 'config';
    if (this.getEnvPassword()) return 'env';
    return 'none';
  }

  public isAuthEnabled(): boolean {
    return this.getAuthSource() !== 'none';
  }

  public verifyPassword(input: string): boolean {
    const configHash = this.getConfigHash();
    if (configHash) {
      return verifyPasswordHash(input, configHash);
    }
    const envPass = this.getEnvPassword();
    if (envPass) {
      const a = Buffer.from(input);
      const b = Buffer.from(envPass);
      if (a.length !== b.length) return false;
      return crypto.timingSafeEqual(a, b);
    }
    return true;
  }

  public setPassword(newPassword: string | null): void {
    writePasswordToConfig(this.configPath, newPassword);
  }

  private signToken(payload: string): string {
    const sig = crypto.createHmac('sha256', this.getSigningSecret()).update(payload).digest('hex');
    return `${payload}.${sig}`;
  }

  private verifyToken(token: string): boolean {
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    const expected = this.signToken(payload).split('.')[1];
    if (!expected || sig.length !== expected.length) return false;
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  }

  private parseCookies(header?: string): Record<string, string> {
    const out: Record<string, string> = {};
    if (!header) return out;
    for (const part of header.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
    return out;
  }

  public isAuthenticated(req: FastifyRequest): boolean {
    if (!this.isAuthEnabled()) return true;
    const cookies = this.parseCookies(req.headers.cookie);
    const token = cookies[COOKIE_NAME];
    if (!token) return false;
    return this.verifyToken(token);
  }

  public setAuthCookie(reply: FastifyReply): void {
    const payload = Buffer.from(`ok:${Date.now()}`).toString('base64url');
    const token = this.signToken(payload);
    reply.header(
      'Set-Cookie',
      `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`
    );
  }

  public clearAuthCookie(reply: FastifyReply): void {
    reply.header(
      'Set-Cookie',
      `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
    );
  }

  public checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
    const now = Date.now();
    const rec = loginAttempts.get(ip);
    if (!rec || now >= rec.resetAt) {
      return { allowed: true };
    }
    if (rec.count >= MAX_ATTEMPTS) {
      return { allowed: false, retryAfterSec: Math.ceil((rec.resetAt - now) / 1000) };
    }
    return { allowed: true };
  }

  public recordFailedAttempt(ip: string): void {
    const now = Date.now();
    const rec = loginAttempts.get(ip);
    if (!rec || now >= rec.resetAt) {
      loginAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      rec.count += 1;
    }
  }

  public clearAttempts(ip: string): void {
    loginAttempts.delete(ip);
  }
}
