/**
 * Configuration Management
 * Loads and validates environment variables
 * Based on SRS Section 4.6 (Maintainability) and Integration Requirements
 */

import dotenv from 'dotenv';
import { AppConfig, VideoProvider } from '../types';

// Load environment variables
dotenv.config();

/**
 * Get required environment variable
 * Throws error if not found
 */
function getRequiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Required environment variable ${key} is not set`);
  }
  return value;
}

/**
 * Get optional environment variable with default
 */
function getOptionalEnv(key: string, defaultValue: string): string {
  return process.env[key] || defaultValue;
}

/**
 * Get numeric environment variable with default
 */
function getNumericEnv(key: string, defaultValue: number): number {
  const value = process.env[key];
  return value ? parseInt(value, 10) : defaultValue;
}

/**
 * Application configuration
 * NFR-004.1: API Key Management - all keys loaded from environment variables
 */
export const config: AppConfig = {
  // Telegram Bot API (IR-001)
  telegram: {
    botToken: getRequiredEnv('TELEGRAM_BOT_TOKEN'),
  },

  // OpenAI API (IR-002)
  openai: {
    apiKey: getRequiredEnv('OPENAI_API_KEY'),
    modelVision: getOptionalEnv('OPENAI_MODEL_VISION', 'gpt-4-vision-preview'),
    modelText: getOptionalEnv('OPENAI_MODEL_TEXT', 'gpt-4-turbo'),
  },

  // Video Generation API (IR-003)
  videoProvider: {
    provider: getOptionalEnv('VIDEO_PROVIDER', 'template') as VideoProvider,
    apiKey: process.env.VIDEO_PROVIDER_API_KEY,
  },

  // Facebook Graph API (IR-004)
  facebook: {
    appId: getRequiredEnv('FACEBOOK_APP_ID'),
    appSecret: getRequiredEnv('FACEBOOK_APP_SECRET'),
    pageAccessToken: getRequiredEnv('FACEBOOK_PAGE_ACCESS_TOKEN'),
    pageId: getRequiredEnv('FACEBOOK_PAGE_ID'),
  },

  // Storage Service (IR-005)
  storage: {
    type: getOptionalEnv('STORAGE_TYPE', 'local') as 'local' | 's3' | 'cloudinary',
    localPath: getOptionalEnv('LOCAL_STORAGE_PATH', './tmp'),
    s3: process.env.AWS_ACCESS_KEY_ID
      ? {
          accessKeyId: getRequiredEnv('AWS_ACCESS_KEY_ID'),
          secretAccessKey: getRequiredEnv('AWS_SECRET_ACCESS_KEY'),
          region: getOptionalEnv('AWS_REGION', 'ap-southeast-1'),
          bucket: getRequiredEnv('AWS_S3_BUCKET'),
        }
      : undefined,
    cloudinary: process.env.CLOUDINARY_CLOUD_NAME
      ? {
          cloudName: getRequiredEnv('CLOUDINARY_CLOUD_NAME'),
          apiKey: getRequiredEnv('CLOUDINARY_API_KEY'),
          apiSecret: getRequiredEnv('CLOUDINARY_API_SECRET'),
        }
      : undefined,
  },

  // Processing Configuration (NFR-001.3, NFR-003)
  processing: {
    maxConcurrentJobs: getNumericEnv('MAX_CONCURRENT_JOBS', 10),
    videoGenerationTimeoutMinutes: getNumericEnv('VIDEO_GENERATION_TIMEOUT_MINUTES', 20),
    pollIntervalSeconds: getNumericEnv('POLL_INTERVAL_SECONDS', 60),
    maxPollAttempts: getNumericEnv('MAX_POLL_ATTEMPTS', 20),
  },

  // File Limits (FR-001.3)
  fileLimits: {
    maxImageSizeMB: getNumericEnv('MAX_IMAGE_SIZE_MB', 10),
    minImageResolution: getNumericEnv('MIN_IMAGE_RESOLUTION', 800),
  },

  // Video Specifications (FR-005)
  videoSpecs: {
    durationSeconds: getNumericEnv('VIDEO_DURATION_SECONDS', 15),
    aspectRatio: getOptionalEnv('VIDEO_ASPECT_RATIO', '9:16'),
    resolution: getOptionalEnv('VIDEO_RESOLUTION', '1080x1920'),
    frameRate: getNumericEnv('VIDEO_FRAME_RATE', 30),
    bitrateMbps: getNumericEnv('VIDEO_BITRATE_MBPS', 5),
  },

  // Retry Configuration (NFR-002.2)
  retry: {
    maxAttempts: getNumericEnv('MAX_RETRY_ATTEMPTS', 3),
    delayMs: getNumericEnv('RETRY_DELAY_MS', 1000),
  },

  // General Configuration
  nodeEnv: getOptionalEnv('NODE_ENV', 'development'),
  logLevel: getOptionalEnv('LOG_LEVEL', 'info'),
};

/**
 * Validate configuration
 * Ensures all required settings are present
 */
export function validateConfig(): void {
  const errors: string[] = [];

  // Validate Telegram
  if (!config.telegram.botToken) {
    errors.push('TELEGRAM_BOT_TOKEN is required');
  }

  // Validate OpenAI
  if (!config.openai.apiKey) {
    errors.push('OPENAI_API_KEY is required');
  }

  // Validate Facebook
  if (!config.facebook.appId) errors.push('FACEBOOK_APP_ID is required');
  if (!config.facebook.appSecret) errors.push('FACEBOOK_APP_SECRET is required');
  if (!config.facebook.pageAccessToken) errors.push('FACEBOOK_PAGE_ACCESS_TOKEN is required');
  if (!config.facebook.pageId) errors.push('FACEBOOK_PAGE_ID is required');

  // Validate video provider
  const validProviders: VideoProvider[] = ['sora', 'runway', 'pika', 'stability', 'template'];
  if (!validProviders.includes(config.videoProvider.provider)) {
    errors.push(`Invalid VIDEO_PROVIDER. Must be one of: ${validProviders.join(', ')}`);
  }

  // Validate video provider API key (except for template which doesn't need one)
  if (config.videoProvider.provider !== 'template' && !config.videoProvider.apiKey) {
    errors.push(`VIDEO_PROVIDER_API_KEY is required for provider: ${config.videoProvider.provider}`);
  }

  // Validate storage configuration
  if (config.storage.type === 's3' && !config.storage.s3) {
    errors.push('S3 configuration is incomplete. Set AWS_* environment variables.');
  }
  if (config.storage.type === 'cloudinary' && !config.storage.cloudinary) {
    errors.push('Cloudinary configuration is incomplete. Set CLOUDINARY_* environment variables.');
  }

  if (errors.length > 0) {
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }
}

export default config;
