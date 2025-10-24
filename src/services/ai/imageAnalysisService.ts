/**
 * Image Analysis Service
 * Uses OpenAI Vision API to analyze product images
 * Based on SRS FR-003 (Image Analysis)
 */

import OpenAI from 'openai';
import axios from 'axios';
import config from '../../config';
import logger, { logApiCall } from '../../utils/logger';
import { retryWithBackoff } from '../../utils/retry';
import {
  createOpenAIError,
  createOpenAIRateLimitError,
  createUnknownError,
} from '../../utils/errors';
import { ProductAnalysis, AsyncServiceResponse } from '../../types';

export class ImageAnalysisService {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: config.openai.apiKey,
    });
  }

  /**
   * Analyze product image using OpenAI Vision
   * FR-003.2: AI Vision Analysis
   *
   * @param imageUrl URL to the product image
   * @param jobId Job ID for tracking
   * @returns Product analysis data
   */
  async analyzeProductImage(
    imageUrl: string,
    jobId: string
  ): Promise<AsyncServiceResponse<ProductAnalysis>> {
    const startTime = Date.now();

    try {
      logger.info('Starting image analysis', { job_id: jobId, image_url: imageUrl });

      // FR-003.2: Prompt Template
      const prompt = `วิเคราะห์รูปภาพสินค้านี้และให้ข้อมูลดังนี้:

1. ชื่อสินค้า (Product Name) - ชื่อที่ดูน่าสนใจและขายดี
2. หมวดหมู่สินค้า (Category) - หมวดหมู่หลัก
3. หมวดหมู่ย่อย (Subcategory) - ถ้ามี
4. สี/ลักษณะเด่น (Key Features) - จุดเด่นของสินค้า (3-5 ข้อ)
5. สีที่มี (Colors) - สีของสินค้า
6. ราคา (Price) - ถ้าเห็นในภาพ (ตัวเลขอย่างเดียว)
7. ราคาเดิม (Original Price) - ถ้ามีโปรโมชั่น
8. ส่วนลด (Discount) - % หรือจำนวนเงิน
9. แบรนด์ (Brand) - ถ้าระบุในภาพ
10. คำแนะนำในการขาย (Selling Points) - จุดขายที่น่าสนใจ (3-5 ข้อ)
11. กลุ่มเป้าหมาย (Target Audience) - กลุ่มลูกค้าที่เหมาะสม

ตอบกลับในรูปแบบ JSON เท่านั้น:
{
  "product_name": "string",
  "category": "string",
  "subcategory": "string or null",
  "features": ["array of strings"],
  "colors": ["array of strings"],
  "price": number or null,
  "original_price": number or null,
  "discount": "string or null",
  "brand": "string or null",
  "selling_points": ["array of strings"],
  "target_audience": "string"
}

ให้คำตอบเป็นภาษาไทยที่เข้าใจง่ายและน่าสนใจ`;

      // Call OpenAI Vision API with retry
      const response = await retryWithBackoff(async () => {
        return await this.openai.chat.completions.create({
          model: config.openai.modelVision,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: prompt,
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: imageUrl,
                    detail: 'high',
                  },
                },
              ],
            },
          ],
          max_tokens: 1000,
          temperature: 0.7,
        });
      });

      // Extract and parse response
      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('No content in OpenAI response');
      }

      // Parse JSON response
      let analysisData: any;
      try {
        // Remove markdown code blocks if present
        const jsonContent = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
        analysisData = JSON.parse(jsonContent);
      } catch (parseError) {
        logger.error('Failed to parse OpenAI response', {
          job_id: jobId,
          content,
          error: parseError,
        });
        throw new Error('Failed to parse analysis data');
      }

      // FR-003.3: Product Information Extraction
      const productAnalysis: ProductAnalysis = {
        job_id: jobId,
        product_name: analysisData.product_name || 'สินค้าไม่ระบุชื่อ',
        category: analysisData.category || 'ทั่วไป',
        subcategory: analysisData.subcategory || undefined,
        features: Array.isArray(analysisData.features) ? analysisData.features : [],
        colors: Array.isArray(analysisData.colors) ? analysisData.colors : [],
        price: typeof analysisData.price === 'number' ? analysisData.price : null,
        original_price:
          typeof analysisData.original_price === 'number' ? analysisData.original_price : null,
        discount: analysisData.discount || null,
        brand: analysisData.brand || null,
        selling_points: Array.isArray(analysisData.selling_points)
          ? analysisData.selling_points
          : [],
        target_audience: analysisData.target_audience || undefined,
        analysis_timestamp: new Date(),
      };

      const duration = Date.now() - startTime;
      logApiCall('OpenAI Vision', 'analyzeImage', true, duration);

      logger.info('Image analysis completed', {
        job_id: jobId,
        product_name: productAnalysis.product_name,
        category: productAnalysis.category,
        duration_ms: duration,
      });

      return {
        success: true,
        data: productAnalysis,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logApiCall('OpenAI Vision', 'analyzeImage', false, duration, error);

      logger.error('Image analysis failed', {
        job_id: jobId,
        error: error.message,
        code: error.code,
      });

      // Handle rate limit errors
      if (error.status === 429 || error.code === 'rate_limit_exceeded') {
        return {
          success: false,
          error: createOpenAIRateLimitError(),
        };
      }

      // Handle other API errors
      if (error.status || error.code) {
        return {
          success: false,
          error: createOpenAIError(error.message, error),
        };
      }

      return {
        success: false,
        error: createUnknownError(error),
      };
    }
  }

  /**
   * Download image from Telegram
   * Helper method to download image before analysis
   */
  async downloadImage(imageUrl: string, localPath: string): Promise<void> {
    try {
      const response = await axios.get(imageUrl, {
        responseType: 'arraybuffer',
        timeout: 30000,
      });

      const fs = require('fs');
      const path = require('path');

      // Ensure directory exists
      const dir = path.dirname(localPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(localPath, response.data);
      logger.info('Image downloaded', { url: imageUrl, path: localPath });
    } catch (error: any) {
      logger.error('Failed to download image', { url: imageUrl, error: error.message });
      throw error;
    }
  }
}
