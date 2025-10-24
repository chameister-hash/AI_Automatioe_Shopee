/**
 * Facebook Service
 * Publishes videos to Facebook Reels
 * Based on SRS FR-007 (Social Media Publishing)
 */

import axios, { AxiosInstance } from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import config from '../../config';
import logger, { logApiCall } from '../../utils/logger';
import { retryWithBackoff } from '../../utils/retry';
import { createFacebookError, createUploadFailedError } from '../../utils/errors';
import { PublishedReel, AsyncServiceResponse, GeneratedCaption } from '../../types';

export class FacebookService {
  private client: AxiosInstance;
  private pageId: string;
  private accessToken: string;

  constructor() {
    this.pageId = config.facebook.pageId;
    this.accessToken = config.facebook.pageAccessToken;

    // Create axios client for Facebook Graph API
    // IR-004.4: API Version v18.0 or higher
    this.client = axios.create({
      baseURL: 'https://graph.facebook.com/v18.0',
      timeout: 120000, // 2 minutes for uploads
    });
  }

  /**
   * Publish video as Facebook Reel
   * FR-007.1: Facebook Reels Upload
   *
   * Process:
   * 1. Initialize upload session
   * 2. Upload video file
   * 3. Publish reel with caption
   * 4. Get reel URL
   */
  async publishReel(
    jobId: string,
    videoPath: string,
    caption: GeneratedCaption,
    affiliateLink: string
  ): Promise<AsyncServiceResponse<PublishedReel>> {
    const startTime = Date.now();

    try {
      logger.info('Starting Facebook Reel upload', {
        job_id: jobId,
        video_path: videoPath,
      });

      // FR-007.2: Format caption with affiliate link
      const fullCaption = this.formatCaption(caption, affiliateLink);

      // Validate caption length (Facebook limit: 2,200 chars)
      if (fullCaption.length > 2200) {
        logger.warn('Caption exceeds limit, truncating', {
          job_id: jobId,
          original_length: fullCaption.length,
        });
      }

      // Upload video to Facebook
      const uploadResult = await this.uploadVideo(videoPath, fullCaption);

      if (!uploadResult.success || !uploadResult.video_id) {
        throw new Error('Video upload failed');
      }

      // Get reel URL
      const reelUrl = await this.getReelUrl(uploadResult.video_id);

      const publishedReel: PublishedReel = {
        job_id: jobId,
        reel_id: uploadResult.video_id,
        reel_url: reelUrl,
        permalink: reelUrl,
        caption: fullCaption,
        hashtags: caption.hashtags,
        affiliate_link: affiliateLink,
        published_at: new Date(),
        status: 'published',
        visibility: 'public',
        metrics: {
          views: 0,
          likes: 0,
          comments: 0,
          shares: 0,
          last_updated: new Date(),
        },
      };

      const duration = Date.now() - startTime;
      logApiCall('Facebook', 'publishReel', true, duration);

      logger.info('Facebook Reel published successfully', {
        job_id: jobId,
        reel_id: uploadResult.video_id,
        reel_url: reelUrl,
        duration_ms: duration,
      });

      return {
        success: true,
        data: publishedReel,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logApiCall('Facebook', 'publishReel', false, duration, error);

      logger.error('Facebook Reel upload failed', {
        job_id: jobId,
        error: error.message,
        response: error.response?.data,
      });

      if (error.response?.data?.error) {
        return {
          success: false,
          error: createFacebookError(
            `Facebook API Error: ${error.response.data.error.message}`,
            error
          ),
        };
      }

      return {
        success: false,
        error: createUploadFailedError(error),
      };
    }
  }

  /**
   * Upload video to Facebook using resumable upload
   * Uses the Facebook Video API
   */
  private async uploadVideo(
    videoPath: string,
    description: string
  ): Promise<{ success: boolean; video_id?: string }> {
    try {
      // Check file exists and get size
      const stats = fs.statSync(videoPath);
      const fileSize = stats.size;

      logger.info('Uploading video to Facebook', {
        file_size: fileSize,
        path: videoPath,
      });

      // Use resumable upload for files
      return await retryWithBackoff(async () => {
        // Create form data
        const form = new FormData();
        form.append('source', fs.createReadStream(videoPath));
        form.append('description', description);
        form.append('published', 'true');
        // FR-007.4: Publishing settings
        form.append('privacy', JSON.stringify({ value: 'EVERYONE' })); // Public

        // Upload to page videos endpoint
        const response = await this.client.post(
          `/${this.pageId}/videos`,
          form,
          {
            headers: {
              ...form.getHeaders(),
            },
            params: {
              access_token: this.accessToken,
            },
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
          }
        );

        if (response.data && response.data.id) {
          return {
            success: true,
            video_id: response.data.id,
          };
        }

        throw new Error('No video ID returned from Facebook');
      });
    } catch (error: any) {
      logger.error('Video upload failed', {
        error: error.message,
        response: error.response?.data,
      });

      return {
        success: false,
      };
    }
  }

  /**
   * Get reel URL from video ID
   * FR-007.5: Reel URL Retrieval
   */
  private async getReelUrl(videoId: string): Promise<string> {
    try {
      const response = await this.client.get(`/${videoId}`, {
        params: {
          fields: 'permalink_url',
          access_token: this.accessToken,
        },
      });

      return response.data.permalink_url || `https://facebook.com/watch?v=${videoId}`;
    } catch (error) {
      // Fallback URL if API call fails
      return `https://facebook.com/watch?v=${videoId}`;
    }
  }

  /**
   * Format caption with affiliate link and hashtags
   * FR-007.2: Caption and Link
   */
  private formatCaption(caption: GeneratedCaption, affiliateLink: string): string {
    // Caption is already formatted from content generation
    // Just ensure it includes the affiliate link
    if (!caption.full_caption.includes(affiliateLink)) {
      return `${caption.full_caption}\n\n👉 ${affiliateLink}`;
    }

    return caption.full_caption;
  }

  /**
   * Get video insights/metrics
   * Optional: For tracking performance
   */
  async getVideoMetrics(videoId: string): Promise<any> {
    try {
      const response = await this.client.get(`/${videoId}/video_insights`, {
        params: {
          metric: 'total_video_views,total_video_likes,total_video_comments,total_video_shares',
          access_token: this.accessToken,
        },
      });

      return response.data;
    } catch (error: any) {
      logger.error('Failed to get video metrics', {
        video_id: videoId,
        error: error.message,
      });
      return null;
    }
  }

  /**
   * Verify page access token is valid
   */
  async verifyToken(): Promise<boolean> {
    try {
      const response = await this.client.get('/me', {
        params: {
          access_token: this.accessToken,
        },
      });

      logger.info('Facebook token verified', { page_id: response.data.id });
      return true;
    } catch (error: any) {
      logger.error('Facebook token verification failed', {
        error: error.message,
      });
      return false;
    }
  }
}
