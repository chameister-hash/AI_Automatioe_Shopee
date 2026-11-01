/**
 * Job Processor
 * Orchestrates the entire workflow from receiving a request to publishing a reel
 * Based on SRS Section 7 (Workflow States)
 */

import path from 'path';
import { TelegramBot } from '../bot/telegram';
import { NotificationService } from './notificationService';
import { ImageAnalysisService } from './ai/imageAnalysisService';
import { ContentGenerationService } from './ai/contentGenerationService';
import { TemplateVideoService } from './video/templateVideoService';
import { FacebookService } from './facebook/facebookService';
import _config from '../config';
import logger, { logJobEvent, logStateTransition } from '../utils/logger';
import { formatErrorForUser } from '../utils/errors';
import { Job, UserRequest, JobState, StateTransition } from '../types';

export class JobProcessor {
  private notificationService: NotificationService;
  private imageAnalysisService: ImageAnalysisService;
  private contentGenerationService: ContentGenerationService;
  private videoService: TemplateVideoService;
  private facebookService: FacebookService;

  // Active jobs tracking
  private activeJobs: Map<string, Job> = new Map();

  constructor(bot: TelegramBot) {
    this.notificationService = new NotificationService(bot);
    this.imageAnalysisService = new ImageAnalysisService();
    this.contentGenerationService = new ContentGenerationService();
    this.videoService = new TemplateVideoService();
    this.facebookService = new FacebookService();
  }

  /**
   * Process user request through the entire workflow
   * Section 7.1: State Machine
   */
  async processRequest(request: UserRequest): Promise<void> {
    // Generate unique job ID
    const jobId = this.generateJobId(request.user_id);

    // Create job
    const job: Job = {
      job_id: jobId,
      user_id: request.user_id,
      chat_id: request.chat_id,
      state: 'RECEIVED',
      shopee_link: request.shopee_link,
      image_path: '', // Will be set after download
      state_history: [],
      created_at: new Date(),
      updated_at: new Date(),
    };

    // Track active job
    this.activeJobs.set(jobId, job);

    logJobEvent('info', 'created', jobId, request.user_id);

    try {
      // Execute workflow
      await this.executeWorkflow(job, request);
    } catch (error: any) {
      logger.error('Job processing failed', {
        job_id: jobId,
        error: error.message,
      });

      // Transition to FAILED state
      await this.transitionState(job, 'FAILED');
      job.error = error;

      // Send error notification
      await this.notificationService.sendError(
        job.chat_id,
        formatErrorForUser(error),
        jobId
      );

      // Cleanup
      await this.cleanup(job);
    } finally {
      // Remove from active jobs
      this.activeJobs.delete(jobId);
    }
  }

  /**
   * Execute complete workflow
   * Follows state machine defined in Section 7.1
   */
  private async executeWorkflow(job: Job, request: UserRequest): Promise<void> {
    const startTime = Date.now();

    // State: RECEIVED → VALIDATING
    await this.transitionState(job, 'VALIDATING');
    // Validation already done by bot, skip

    // State: VALIDATING → ANALYZING
    await this.transitionState(job, 'ANALYZING');

    // Download image from Telegram
    const imagePath = await this.downloadImage(job, request.image.file_path!);
    job.image_path = imagePath;

    // Analyze image with AI
    const analysisResult = await this.imageAnalysisService.analyzeProductImage(
      request.image.file_path!,
      job.job_id
    );

    if (!analysisResult.success || !analysisResult.data) {
      throw analysisResult.error!;
    }

    job.product_analysis = analysisResult.data;

    // Send progress update
    await this.notificationService.sendProgressUpdate(job, 'analysis_complete');

    // State: ANALYZING → GENERATING_PROMPT
    await this.transitionState(job, 'GENERATING_PROMPT');

    // Generate video prompt
    const promptResult = await this.contentGenerationService.generateVideoPrompt(
      job.product_analysis
    );

    if (!promptResult.success || !promptResult.data) {
      throw promptResult.error!;
    }

    job.video_prompt = promptResult.data;

    // Generate caption
    const captionResult = await this.contentGenerationService.generateCaption(
      job.product_analysis,
      job.shopee_link
    );

    if (!captionResult.success || !captionResult.data) {
      throw captionResult.error!;
    }

    job.caption = captionResult.data;

    // State: GENERATING_PROMPT → CREATING_VIDEO
    await this.transitionState(job, 'CREATING_VIDEO');
    await this.notificationService.sendProgressUpdate(job, 'video_creating');

    // Generate video
    const videoResult = await this.videoService.generateVideo(
      job.job_id,
      job.product_analysis,
      job.video_prompt,
      imagePath
    );

    if (!videoResult.success || !videoResult.data) {
      throw videoResult.error!;
    }

    const videoMetadata = videoResult.data;

    // State: CREATING_VIDEO → DOWNLOADING_VIDEO (skipped for local generation)
    // State: DOWNLOADING_VIDEO → UPLOADING_REEL
    await this.transitionState(job, 'UPLOADING_REEL');
    await this.notificationService.sendProgressUpdate(job, 'uploading');

    // Publish to Facebook
    const publishResult = await this.facebookService.publishReel(
      job.job_id,
      videoMetadata.url,
      job.caption,
      job.shopee_link
    );

    if (!publishResult.success || !publishResult.data) {
      throw publishResult.error!;
    }

    job.published_reel = publishResult.data;

    // State: UPLOADING_REEL → PUBLISHING → COMPLETED
    await this.transitionState(job, 'PUBLISHING');
    await this.transitionState(job, 'COMPLETED');

    // Calculate duration
    const durationMs = Date.now() - startTime;
    const durationMinutes = Math.round(durationMs / 60000);

    // Send completion notification
    await this.notificationService.sendCompletion(
      job,
      job.published_reel,
      durationMinutes
    );

    logJobEvent('info', 'completed', job.job_id, job.user_id, {
      duration_ms: durationMs,
      reel_url: job.published_reel.reel_url,
    });

    // State: COMPLETED → CLEANUP
    await this.transitionState(job, 'CLEANUP');
    await this.cleanup(job);
  }

  /**
   * Download image from Telegram
   */
  private async downloadImage(job: Job, imageUrl: string): Promise<string> {
    try {
      const timestamp = Date.now();
      const filename = `${job.job_id}_${timestamp}.jpg`;
      const imagePath = path.join(process.cwd(), 'tmp', 'images', filename);

      await this.imageAnalysisService.downloadImage(imageUrl, imagePath);

      return imagePath;
    } catch (error: any) {
      logger.error('Failed to download image', {
        job_id: job.job_id,
        error: error.message,
      });
      throw error;
    }
  }

  /**
   * Transition job state
   * Section 7.2: State Definitions
   */
  private async transitionState(job: Job, newState: JobState): Promise<void> {
    const oldState = job.state;

    const transition: StateTransition = {
      from: oldState,
      to: newState,
      timestamp: new Date(),
    };

    job.state = newState;
    job.state_history.push(transition);
    job.updated_at = new Date();

    logStateTransition(job.job_id, oldState, newState);
  }

  /**
   * Cleanup temporary files
   * State: CLEANUP
   */
  private async cleanup(job: Job): Promise<void> {
    try {
      logger.info('Starting cleanup', { job_id: job.job_id });

      // Delete image file
      if (job.image_path) {
        await this.deleteFile(job.image_path);
      }

      // Delete video file
      if (job.video_job?.video?.url) {
        await this.videoService.deleteVideo(job.video_job.video.url);
      }

      logger.info('Cleanup completed', { job_id: job.job_id });
    } catch (error: any) {
      logger.warn('Cleanup failed', {
        job_id: job.job_id,
        error: error.message,
      });
    }
  }

  /**
   * Delete file helper
   */
  private async deleteFile(filePath: string): Promise<void> {
    try {
      const fs = require('fs/promises');
      await fs.unlink(filePath);
      logger.debug('File deleted', { path: filePath });
    } catch (error: any) {
      logger.warn('Failed to delete file', {
        path: filePath,
        error: error.message,
      });
    }
  }

  /**
   * Generate unique job ID
   */
  private generateJobId(userId: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `job_${userId}_${timestamp}_${random}`;
  }

  /**
   * Get active job count
   */
  getActiveJobCount(): number {
    return this.activeJobs.size;
  }

  /**
   * Get active job by ID
   */
  getJob(jobId: string): Job | undefined {
    return this.activeJobs.get(jobId);
  }
}
