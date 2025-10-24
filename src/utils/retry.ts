/**
 * Retry Utility
 * Implements retry mechanism with exponential backoff
 * Based on SRS NFR-002.2 (Retry Mechanism)
 */

import pRetry, { AbortError } from 'p-retry';
import logger from './logger';
import config from '../config';

export interface RetryOptions {
  retries?: number;
  minTimeout?: number;
  maxTimeout?: number;
  factor?: number;
  onFailedAttempt?: (error: any) => void | Promise<void>;
}

/**
 * Retry function with exponential backoff
 *
 * NFR-002.2 Requirements:
 * - Max retries: 3
 * - Backoff: Exponential (1s, 2s, 4s)
 * - Retry conditions: Network errors, 5xx responses, timeouts
 * - No retry: 4xx client errors (except 429 rate limit)
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    retries = config.retry.maxAttempts,
    minTimeout = config.retry.delayMs,
    maxTimeout = 10000,
    factor = 2,
    onFailedAttempt,
  } = options;

  return pRetry(
    async () => {
      try {
        return await fn();
      } catch (error: any) {
        // Don't retry on client errors (4xx) except rate limit (429)
        if (error.response?.status >= 400 && error.response?.status < 500) {
          if (error.response.status !== 429) {
            throw new AbortError(error.message);
          }
        }

        // Don't retry on specific errors
        if (error.code === 'ERR_INVALID_LINK' || error.code === 'ERR_NO_LINK') {
          throw new AbortError(error.message);
        }

        throw error;
      }
    },
    {
      retries,
      minTimeout,
      maxTimeout,
      factor,
      onFailedAttempt: (error) => {
        logger.warn('Retry attempt failed', {
          attempt: error.attemptNumber,
          retriesLeft: error.retriesLeft,
          error: error.message,
        });

        if (onFailedAttempt) {
          onFailedAttempt(error);
        }
      },
    }
  );
}

/**
 * Check if error is retryable
 */
export function isRetryableError(error: any): boolean {
  // Network errors
  if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
    return true;
  }

  // 5xx server errors
  if (error.response?.status >= 500) {
    return true;
  }

  // Rate limit errors (429)
  if (error.response?.status === 429) {
    return true;
  }

  return false;
}

/**
 * Sleep utility for delays
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
