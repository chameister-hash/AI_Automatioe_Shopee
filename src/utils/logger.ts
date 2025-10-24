/**
 * Logger Utility
 * Structured logging with Winston
 * Based on SRS NFR-002.4 (Logging Requirements)
 */

import winston from 'winston';
import config from '../config';

/**
 * Log format
 * Includes: timestamp, level, message, metadata
 */
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let log = `${timestamp} [${level.toUpperCase()}]: ${message}`;

    // Add metadata if present
    if (Object.keys(meta).length > 0) {
      log += ` ${JSON.stringify(meta)}`;
    }

    return log;
  })
);

/**
 * Create logger instance
 *
 * Log Levels (NFR-002.4):
 * - ERROR: System failures, exceptions
 * - WARN: Degraded performance, retry attempts
 * - INFO: Job lifecycle events
 * - DEBUG: Detailed execution flow (dev only)
 */
const logger = winston.createLogger({
  level: config.logLevel,
  format: logFormat,
  defaultMeta: { service: 'shopee-affiliate-automation' },
  transports: [
    // Console transport for all environments
    new winston.transports.Console({
      format: winston.format.combine(winston.format.colorize(), logFormat),
    }),
    // File transport for errors (30 day retention)
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      maxsize: 5242880, // 5MB
      maxFiles: 30,
    }),
    // File transport for all logs
    new winston.transports.File({
      filename: 'logs/combined.log',
      maxsize: 5242880, // 5MB
      maxFiles: 30,
    }),
  ],
});

/**
 * Log job event with structured metadata
 */
export function logJobEvent(
  level: 'info' | 'error' | 'warn' | 'debug',
  action: string,
  jobId: string,
  userId: string,
  metadata?: Record<string, any>
): void {
  logger.log(level, `Job ${action}`, {
    job_id: jobId,
    user_id: userId,
    action,
    ...metadata,
  });
}

/**
 * Log API call
 */
export function logApiCall(
  service: string,
  method: string,
  success: boolean,
  duration?: number,
  error?: Error
): void {
  const level = success ? 'info' : 'error';
  logger.log(level, `API Call: ${service}.${method}`, {
    service,
    method,
    success,
    duration_ms: duration,
    error: error?.message,
  });
}

/**
 * Log state transition
 */
export function logStateTransition(
  jobId: string,
  fromState: string,
  toState: string,
  reason?: string
): void {
  logger.info('State Transition', {
    job_id: jobId,
    from_state: fromState,
    to_state: toState,
    reason,
  });
}

export default logger;
