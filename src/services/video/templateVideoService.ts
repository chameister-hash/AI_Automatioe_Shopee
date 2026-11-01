/**
 * Template-Based Video Generation Service
 * Creates videos using pre-designed templates with dynamic content
 * Based on SRS IR-003.5 (Alternative C - Template-Based)
 *
 * This is the MVP fallback approach that doesn't require expensive AI video generation APIs
 */

import path from 'path';
import fs from 'fs/promises';
import config from '../../config';
import logger from '../../utils/logger';
import { ProductAnalysis, VideoMetadata, VideoPrompt, AsyncServiceResponse } from '../../types';
import { createVideoGenerationError } from '../../utils/errors';

export class TemplateVideoService {
  private outputDir: string;

  constructor() {
    this.outputDir = path.join(process.cwd(), 'tmp', 'videos');
  }

  /**
   * Generate video using template approach
   * FR-005: Video Generation
   *
   * For MVP, this creates a simple video with:
   * - Product image as background
   * - Text overlays for product info
   * - Simple transitions
   * - Music background (optional)
   *
   * Note: This requires FFmpeg to be installed on the system
   */
  async generateVideo(
    jobId: string,
    analysis: ProductAnalysis,
    _prompt: VideoPrompt,
    imagePath: string
  ): Promise<AsyncServiceResponse<VideoMetadata>> {
    try {
      logger.info('Starting template video generation', { job_id: jobId });

      // Ensure output directory exists
      await fs.mkdir(this.outputDir, { recursive: true });

      // Generate unique filename
      const timestamp = Date.now();
      const outputPath = path.join(this.outputDir, `${jobId}_${timestamp}.mp4`);

      // Create video using FFmpeg
      const success = await this.createVideoWithFFmpeg(
        imagePath,
        analysis,
        outputPath
      );

      if (!success) {
        throw new Error('FFmpeg video creation failed');
      }

      // Get video metadata
      const stats = await fs.stat(outputPath);
      const metadata: VideoMetadata = {
        url: outputPath,
        duration: config.videoSpecs.durationSeconds,
        resolution: config.videoSpecs.resolution,
        format: 'mp4',
        codec: 'h264',
        file_size: stats.size,
        bitrate: config.videoSpecs.bitrateMbps * 1000000,
        frame_rate: config.videoSpecs.frameRate,
      };

      logger.info('Template video generation completed', {
        job_id: jobId,
        file_size: stats.size,
        output_path: outputPath,
      });

      return {
        success: true,
        data: metadata,
      };
    } catch (error: any) {
      logger.error('Template video generation failed', {
        job_id: jobId,
        error: error.message,
      });

      return {
        success: false,
        error: createVideoGenerationError(error.message),
      };
    }
  }

  /**
   * Create video using FFmpeg
   * This is a simplified version for MVP
   *
   * FFmpeg command structure:
   * - Input: static image
   * - Filters: scale to 1080x1920, add text overlays
   * - Duration: 15 seconds
   * - Output: MP4 with H.264 codec
   */
  private async createVideoWithFFmpeg(
    imagePath: string,
    analysis: ProductAnalysis,
    outputPath: string
  ): Promise<boolean> {
    try {
      const { exec } = require('child_process');
      const { promisify } = require('util');
      const execAsync = promisify(exec);

      // Prepare text for overlay
      const productName = this.escapeFFmpegText(analysis.product_name);
      const priceText = analysis.price
        ? this.escapeFFmpegText(`฿${analysis.price}`)
        : '';
      const discountText = analysis.discount
        ? this.escapeFFmpegText(analysis.discount)
        : '';

      // Build FFmpeg filter complex
      // 1. Scale image to 1080x1920 (9:16)
      // 2. Add zoom effect for dynamism
      // 3. Add text overlays
      const filterComplex = [
        // Scale and pad to 9:16 aspect ratio
        '[0:v]scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1',
        // Add subtle zoom effect
        'zoompan=z=\'min(zoom+0.0015,1.5)\':d=375:x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)\':s=1080x1920[v]',
      ].join(',');

      // Text overlays (simplified for MVP)
      let textFilter = '';

      // Product name overlay (top)
      textFilter += `,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='${productName}':fontcolor=white:fontsize=60:box=1:boxcolor=black@0.5:boxborderw=10:x=(w-text_w)/2:y=100`;

      // Price overlay (bottom)
      if (priceText) {
        textFilter += `,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='${priceText}':fontcolor=white:fontsize=80:box=1:boxcolor=red@0.7:boxborderw=15:x=(w-text_w)/2:y=h-200`;
      }

      // Discount badge (if available)
      if (discountText) {
        textFilter += `,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:text='${discountText}':fontcolor=white:fontsize=50:box=1:boxcolor=red@0.8:boxborderw=10:x=50:y=50`;
      }

      // FFmpeg command
      const duration = config.videoSpecs.durationSeconds;
      const ffmpegCommand = `ffmpeg -loop 1 -i "${imagePath}" -filter_complex "${filterComplex}${textFilter}" -map "[v]" -c:v libx264 -t ${duration} -pix_fmt yuv420p -r ${config.videoSpecs.frameRate} -b:v ${config.videoSpecs.bitrateMbps}M -y "${outputPath}"`;

      logger.debug('FFmpeg command', { command: ffmpegCommand });

      // Execute FFmpeg
      await execAsync(ffmpegCommand, {
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      });

      // Verify output file exists
      const exists = await fs
        .access(outputPath)
        .then(() => true)
        .catch(() => false);

      return exists;
    } catch (error: any) {
      logger.error('FFmpeg execution failed', {
        error: error.message,
        stderr: error.stderr,
      });
      return false;
    }
  }

  /**
   * Escape text for FFmpeg drawtext filter
   */
  private escapeFFmpegText(text: string): string {
    return text
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/:/g, '\\:')
      .replace(/\[/g, '\\[')
      .replace(/\]/g, '\\]');
  }

  /**
   * Check if FFmpeg is installed
   */
  async checkFFmpegInstalled(): Promise<boolean> {
    try {
      const { exec } = require('child_process');
      const { promisify } = require('util');
      const execAsync = promisify(exec);

      await execAsync('ffmpeg -version');
      return true;
    } catch (error) {
      logger.warn('FFmpeg is not installed');
      return false;
    }
  }

  /**
   * Clean up video file
   */
  async deleteVideo(videoPath: string): Promise<void> {
    try {
      await fs.unlink(videoPath);
      logger.info('Video file deleted', { path: videoPath });
    } catch (error: any) {
      logger.warn('Failed to delete video file', {
        path: videoPath,
        error: error.message,
      });
    }
  }
}
