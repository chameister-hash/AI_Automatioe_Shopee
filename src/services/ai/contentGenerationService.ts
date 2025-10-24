/**
 * AI Content Generation Service
 * Generates video prompts and captions using GPT-4
 * Based on SRS FR-004 (AI Content Generation)
 */

import OpenAI from 'openai';
import config from '../../config';
import logger, { logApiCall } from '../../utils/logger';
import { retryWithBackoff } from '../../utils/retry';
import {
  createOpenAIError,
  createOpenAIRateLimitError,
  createUnknownError,
} from '../../utils/errors';
import {
  ProductAnalysis,
  VideoPrompt,
  GeneratedCaption,
  AsyncServiceResponse,
} from '../../types';

export class ContentGenerationService {
  private openai: OpenAI;

  constructor() {
    this.openai = new OpenAI({
      apiKey: config.openai.apiKey,
    });
  }

  /**
   * Generate video prompt based on product analysis
   * FR-004.1: Video Prompt Generation
   */
  async generateVideoPrompt(
    analysis: ProductAnalysis
  ): Promise<AsyncServiceResponse<VideoPrompt>> {
    const startTime = Date.now();

    try {
      logger.info('Generating video prompt', { job_id: analysis.job_id });

      // FR-004.4: Style Selection based on category
      const style = this.selectStyleForCategory(analysis.category);

      // Create prompt for video generation
      const systemPrompt = `คุณเป็นผู้เชี่ยวชาญในการสร้าง prompt สำหรับ AI video generation เพื่อทำวีดีโอขายสินค้า Shopee Affiliate`;

      const userPrompt = `สร้าง video generation prompt สำหรับสินค้านี้:

สินค้า: ${analysis.product_name}
หมวดหมู่: ${analysis.category}
จุดเด่น: ${analysis.features.join(', ')}
สี: ${analysis.colors.join(', ')}
${analysis.price ? `ราคา: ${analysis.price} บาท` : ''}
${analysis.discount ? `ส่วนลด: ${analysis.discount}` : ''}

สไตล์วีดีโอ: ${style}

กรุณาสร้าง prompt สำหรับ AI video generator โดย:
1. บรรยายสินค้าและการนำเสนอที่น่าสนใจ
2. ใช้สไตล์ ${style}
3. ระยะเวลา 15 วินาที
4. Aspect ratio 9:16 (vertical/portrait สำหรับ Reels)
5. แสดงสินค้าในมุมที่สวยงาม ซูมเข้าที่จุดเด่น
6. พื้นหลังสดใส เหมาะกับหมวดหมู่สินค้า
7. มี text overlay แสดงชื่อสินค้าและราคา

ตอบกลับในรูปแบบ JSON:
{
  "main_prompt": "คำบรรยาย prompt หลักสำหรับสร้างวีดีโอ (ภาษาอังกฤษ)",
  "additional_instructions": "คำแนะนำเพิ่มเติม"
}`;

      const response = await retryWithBackoff(async () => {
        return await this.openai.chat.completions.create({
          model: config.openai.modelText,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          max_tokens: 500,
          temperature: 0.7,
          response_format: { type: 'json_object' },
        });
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('No content in OpenAI response');
      }

      const promptData = JSON.parse(content);

      const videoPrompt: VideoPrompt = {
        main_prompt: promptData.main_prompt || '',
        style,
        aspect_ratio: '9:16',
        duration: config.videoSpecs.durationSeconds,
        additional_instructions: promptData.additional_instructions,
      };

      const duration = Date.now() - startTime;
      logApiCall('OpenAI GPT-4', 'generateVideoPrompt', true, duration);

      logger.info('Video prompt generated', {
        job_id: analysis.job_id,
        style,
        duration_ms: duration,
      });

      return {
        success: true,
        data: videoPrompt,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logApiCall('OpenAI GPT-4', 'generateVideoPrompt', false, duration, error);

      logger.error('Video prompt generation failed', {
        job_id: analysis.job_id,
        error: error.message,
      });

      if (error.status === 429) {
        return { success: false, error: createOpenAIRateLimitError() };
      }

      if (error.status) {
        return { success: false, error: createOpenAIError(error.message, error) };
      }

      return { success: false, error: createUnknownError(error) };
    }
  }

  /**
   * Generate caption for Facebook post
   * FR-004.2: Caption Generation
   */
  async generateCaption(
    analysis: ProductAnalysis,
    shopeeLink: string
  ): Promise<AsyncServiceResponse<GeneratedCaption>> {
    const startTime = Date.now();

    try {
      logger.info('Generating caption', { job_id: analysis.job_id });

      const systemPrompt = `คุณเป็นนักเขียนคอนเทนต์ที่เชี่ยวชาญในการขายสินค้าออนไลน์ผ่าน Facebook และ Instagram`;

      const userPrompt = `สร้างแคปชั่นขายสินค้าสำหรับ Facebook Reel:

สินค้า: ${analysis.product_name}
หมวดหมู่: ${analysis.category}
จุดเด่น: ${analysis.features.join(', ')}
จุดขาย: ${analysis.selling_points.join(', ')}
${analysis.price ? `ราคา: ${analysis.price} บาท` : ''}
${analysis.discount ? `ส่วนลด: ${analysis.discount}` : ''}
${analysis.brand ? `แบรนด์: ${analysis.brand}` : ''}

สร้างแคปชั่นโดยใช้รูปแบบนี้:
- เริ่มด้วย emoji และ hook ที่น่าสนใจ
- แนะนำสินค้าและจุดเด่น (3 bullet points)
- ราคาและโปรโมชั่น
- Call-to-action ชัดเจน
- hashtags ที่เกี่ยวข้อง (3-5 แฮชแท็ก)

ตอบกลับในรูปแบบ JSON:
{
  "hook": "ประโยคเริ่มต้นที่น่าสนใจพร้อม emoji",
  "bullets": ["จุดเด่น 1", "จุดเด่น 2", "จุดเด่น 3"],
  "call_to_action": "คำกระตุ้นการตัดสินใจ",
  "hashtags": ["แฮชแท็ก1", "แฮชแท็ก2", "แฮชแท็ก3"]
}`;

      const response = await retryWithBackoff(async () => {
        return await this.openai.chat.completions.create({
          model: config.openai.modelText,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          max_tokens: 500,
          temperature: 0.8,
          response_format: { type: 'json_object' },
        });
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('No content in OpenAI response');
      }

      const captionData = JSON.parse(content);

      // Format full caption
      const bulletPoints = captionData.bullets
        .map((bullet: string) => `✨ ${bullet}`)
        .join('\n');

      const priceInfo = analysis.price
        ? `💰 ราคา: ${analysis.price} บาท${analysis.discount ? ` (${analysis.discount})` : ''}`
        : '';

      const fullCaption = `${captionData.hook}

${bulletPoints}
${priceInfo}

${captionData.call_to_action}

👉 สั่งเลย: ${shopeeLink}

${captionData.hashtags.map((tag: string) => `#${tag.replace('#', '')}`).join(' ')}`;

      const generatedCaption: GeneratedCaption = {
        text: fullCaption,
        hashtags: captionData.hashtags,
        call_to_action: captionData.call_to_action,
        full_caption: fullCaption,
      };

      const duration = Date.now() - startTime;
      logApiCall('OpenAI GPT-4', 'generateCaption', true, duration);

      logger.info('Caption generated', {
        job_id: analysis.job_id,
        length: fullCaption.length,
        duration_ms: duration,
      });

      return {
        success: true,
        data: generatedCaption,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;
      logApiCall('OpenAI GPT-4', 'generateCaption', false, duration, error);

      logger.error('Caption generation failed', {
        job_id: analysis.job_id,
        error: error.message,
      });

      if (error.status === 429) {
        return { success: false, error: createOpenAIRateLimitError() };
      }

      if (error.status) {
        return { success: false, error: createOpenAIError(error.message, error) };
      }

      return { success: false, error: createUnknownError(error) };
    }
  }

  /**
   * FR-004.4: Style Selection based on category
   */
  private selectStyleForCategory(category: string): string {
    const categoryLower = category.toLowerCase();

    if (categoryLower.includes('fashion') || categoryLower.includes('แฟชั่น')) {
      return 'elegant, trendy, fashionable';
    }

    if (
      categoryLower.includes('electronics') ||
      categoryLower.includes('tech') ||
      categoryLower.includes('อิเล็กทรอนิกส์')
    ) {
      return 'modern, tech, futuristic';
    }

    if (categoryLower.includes('beauty') || categoryLower.includes('ความงาม')) {
      return 'soft, glamorous, elegant';
    }

    if (
      categoryLower.includes('home') ||
      categoryLower.includes('living') ||
      categoryLower.includes('บ้าน')
    ) {
      return 'cozy, warm, inviting';
    }

    if (categoryLower.includes('food') || categoryLower.includes('อาหาร')) {
      return 'appetizing, vibrant, fresh';
    }

    if (categoryLower.includes('sports') || categoryLower.includes('กีฬา')) {
      return 'dynamic, energetic, active';
    }

    // Default style
    return 'clean, modern, professional';
  }
}
