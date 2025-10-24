/**
 * Main Application Entry Point
 * Shopee Affiliate Video Automation System
 *
 * Based on Software Requirements Specification (SRS) v1.0
 * Document Date: October 24, 2025
 */

import { TelegramBot } from './bot/telegram';
import { JobProcessor } from './services/jobProcessor';
import { FacebookService } from './services/facebook/facebookService';
import { TemplateVideoService } from './services/video/templateVideoService';
import config, { validateConfig } from './config';
import logger from './utils/logger';

/**
 * Application class
 * Manages the lifecycle of the entire system
 */
class Application {
  private bot: TelegramBot;
  private jobProcessor: JobProcessor;
  private facebookService: FacebookService;
  private videoService: TemplateVideoService;

  constructor() {
    logger.info('Initializing Shopee Affiliate Video Automation System...');

    // Initialize services
    this.bot = new TelegramBot();
    this.jobProcessor = new JobProcessor(this.bot);
    this.facebookService = new FacebookService();
    this.videoService = new TemplateVideoService();

    // Setup message handler
    this.setupMessageHandler();

    logger.info('Application initialized successfully');
  }

  /**
   * Setup message handler for incoming requests
   */
  private setupMessageHandler(): void {
    this.bot.onMessage(async (request) => {
      try {
        // Process request asynchronously
        // NFR-001.3: Concurrent Processing - handle multiple requests
        await this.jobProcessor.processRequest(request);
      } catch (error: any) {
        logger.error('Failed to process request', {
          user_id: request.user_id,
          error: error.message,
        });
      }
    });
  }

  /**
   * Start the application
   */
  async start(): Promise<void> {
    try {
      logger.info('Starting application...');

      // Validate configuration
      logger.info('Validating configuration...');
      validateConfig();
      logger.info('Configuration validated successfully');

      // Verify Facebook token
      logger.info('Verifying Facebook access token...');
      const fbTokenValid = await this.facebookService.verifyToken();
      if (!fbTokenValid) {
        throw new Error(
          'Facebook access token verification failed. Please check your token.'
        );
      }
      logger.info('Facebook token verified successfully');

      // Check FFmpeg installation
      logger.info('Checking FFmpeg installation...');
      const ffmpegInstalled = await this.videoService.checkFFmpegInstalled();
      if (!ffmpegInstalled) {
        logger.warn(
          'FFmpeg is not installed. Video generation will fail. Please install FFmpeg.'
        );
      } else {
        logger.info('FFmpeg is installed');
      }

      // Start Telegram bot
      logger.info('Starting Telegram bot...');
      await this.bot.start();

      logger.info('='.repeat(60));
      logger.info('🚀 Shopee Affiliate Video Automation System is running!');
      logger.info('='.repeat(60));
      logger.info(`Environment: ${config.nodeEnv}`);
      logger.info(`Video Provider: ${config.videoProvider.provider}`);
      logger.info(`Max Concurrent Jobs: ${config.processing.maxConcurrentJobs}`);
      logger.info(`Video Duration: ${config.videoSpecs.durationSeconds}s`);
      logger.info(`Video Resolution: ${config.videoSpecs.resolution}`);
      logger.info('='.repeat(60));
      logger.info('📱 Bot is ready to receive messages!');
      logger.info('Send a Shopee link with product image to get started.');
      logger.info('='.repeat(60));
    } catch (error: any) {
      logger.error('Failed to start application', {
        error: error.message,
        stack: error.stack,
      });
      process.exit(1);
    }
  }

  /**
   * Stop the application gracefully
   */
  async stop(): Promise<void> {
    logger.info('Stopping application...');

    try {
      // Stop bot
      await this.bot.stop();

      // Wait for active jobs to complete (with timeout)
      const activeJobs = this.jobProcessor.getActiveJobCount();
      if (activeJobs > 0) {
        logger.info(`Waiting for ${activeJobs} active jobs to complete...`);
        // In production, you'd want to implement graceful job completion
        // For now, just log a warning
        logger.warn('Active jobs will be terminated');
      }

      logger.info('Application stopped successfully');
      process.exit(0);
    } catch (error: any) {
      logger.error('Error during shutdown', { error: error.message });
      process.exit(1);
    }
  }
}

/**
 * Main function
 * Entry point for the application
 */
async function main() {
  try {
    // Create and start application
    const app = new Application();
    await app.start();

    // Handle graceful shutdown
    process.on('SIGINT', async () => {
      logger.info('Received SIGINT signal');
      await app.stop();
    });

    process.on('SIGTERM', async () => {
      logger.info('Received SIGTERM signal');
      await app.stop();
    });

    // Handle uncaught errors
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught exception', {
        error: error.message,
        stack: error.stack,
      });
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled rejection', {
        reason,
        promise,
      });
    });
  } catch (error: any) {
    logger.error('Fatal error', {
      error: error.message,
      stack: error.stack,
    });
    process.exit(1);
  }
}

// Start the application
if (require.main === module) {
  main();
}

export { Application };
export default Application;
