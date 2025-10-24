/**
 * Error Handling Utilities
 * Create and format application errors
 * Based on SRS Section 8 (Error Handling)
 */

import { ApplicationError, ErrorCode } from '../types';

/**
 * Create application error with user-friendly message
 */
export function createError(
  code: ErrorCode,
  message: string,
  userMessage: string,
  suggestedSolution?: string,
  originalError?: Error
): ApplicationError {
  return {
    code,
    message,
    user_message: userMessage,
    suggested_solution: suggestedSolution,
    original_error: originalError,
    timestamp: new Date(),
  };
}

/**
 * Error factory functions based on SRS Section 8.1
 */

// EH-001.1: Missing Shopee Link
export function createNoLinkError(): ApplicationError {
  return createError(
    'ERR_NO_LINK',
    'No Shopee link found in message',
    '❌ ไม่พบ link Shopee\n\n💡 กรุณาส่ง link สินค้าจาก Shopee พร้อมรูปภาพ\n\nตัวอย่าง:\nhttps://shopee.co.th/product/xxxxx\nพร้อมแนบรูปสินค้า'
  );
}

// EH-001.2: Invalid Shopee Link
export function createInvalidLinkError(): ApplicationError {
  return createError(
    'ERR_INVALID_LINK',
    'Invalid Shopee link',
    '❌ Link ไม่ถูกต้อง\n\n💡 กรุณาส่ง link จาก Shopee เท่านั้น\n✅ ถูกต้อง: https://shopee.co.th/...\n❌ ไม่ถูก: https://lazada.co.th/...\n\nลองใหม่อีกครั้งนะครับ'
  );
}

// EH-001.3: Missing Image
export function createNoImageError(): ApplicationError {
  return createError(
    'ERR_NO_IMAGE',
    'No image found in message',
    '❌ ไม่พบรูปสินค้า\n\n💡 กรุณาส่งรูปสินค้า\n\nคุณสามารถส่ง:\n- รูปสินค้า\n- Screenshot หน้าสินค้า\n- รูปจากร้านค้า'
  );
}

// EH-001.4: Invalid Image Format
export function createInvalidImageFormatError(format: string): ApplicationError {
  return createError(
    'ERR_INVALID_IMAGE_FORMAT',
    `Invalid image format: ${format}`,
    `❌ รูปภาพไม่ถูกต้อง\n\n💡 รองรับเฉพาะไฟล์ JPG, PNG, หรือ WEBP\n\nรูปภาพของคุณเป็น: ${format}\n\nลองส่งรูปใหม่อีกครั้งนะครับ`
  );
}

// EH-001.5: Image Too Large
export function createImageTooLargeError(sizeMB: number, maxSizeMB: number): ApplicationError {
  return createError(
    'ERR_IMAGE_TOO_LARGE',
    `Image too large: ${sizeMB}MB`,
    `❌ รูปภาพใหญ่เกินไป\n\n💡 ขนาดรูป: ${sizeMB.toFixed(2)} MB\nขนาดสูงสุด: ${maxSizeMB} MB\n\nลด้ขนาดรูปหรือส่งรูปใหม่ที่เล็กกว่านะครับ`
  );
}

// EH-001.6: Image Resolution Too Low
export function createImageTooSmallError(width: number, height: number, minRes: number): ApplicationError {
  return createError(
    'ERR_IMAGE_TOO_SMALL',
    `Image resolution too low: ${width}x${height}`,
    `❌ รูปภาพความละเอียดต่ำเกินไป\n\n💡 ความละเอียดรูป: ${width}x${height}\nความละเอียดขั้นต่ำ: ${minRes}x${minRes}\n\nส่งรูปที่ชัดกว่านี้นะครับ`
  );
}

// OpenAI API Errors
export function createOpenAIError(message: string, originalError?: Error): ApplicationError {
  return createError(
    'ERR_OPENAI_API',
    message,
    '❌ เกิดข้อผิดพลาดในการวิเคราะห์สินค้า\n\n💡 กรุณาลองใหม่อีกครั้ง หรือติดต่อ @support',
    'ตรวจสอบ OpenAI API key และ quota',
    originalError
  );
}

// OpenAI Rate Limit
export function createOpenAIRateLimitError(): ApplicationError {
  return createError(
    'ERR_OPENAI_RATE_LIMIT',
    'OpenAI rate limit exceeded',
    '❌ ระบบกำลังประมวลผลหนาแน่นมาก\n\n💡 กรุณารอสักครู่แล้วลองใหม่อีกครั้งนะครับ (ประมาณ 1-2 นาที)',
    'Wait and retry after 1-2 minutes'
  );
}

// Video Generation Errors
export function createVideoGenerationError(message: string): ApplicationError {
  return createError(
    'ERR_VIDEO_GENERATION_FAILED',
    message,
    '❌ ไม่สามารถสร้างวีดีโอได้\n\n💡 กรุณาลองใหม่อีกครั้ง หรือเปลี่ยนรูปสินค้า\n\nถ้ายังไม่ได้ ติดต่อ @support นะครับ'
  );
}

// Video Generation Timeout
export function createVideoTimeoutError(minutes: number): ApplicationError {
  return createError(
    'ERR_VIDEO_GENERATION_TIMEOUT',
    `Video generation timeout after ${minutes} minutes`,
    `❌ การสร้างวีดีโอใช้เวลานานเกินไป\n\n💡 หมดเวลารอหลังจาก ${minutes} นาที\n\nกรุณาลองใหม่อีกครั้งนะครับ`
  );
}

// Facebook API Errors
export function createFacebookError(message: string, originalError?: Error): ApplicationError {
  return createError(
    'ERR_FACEBOOK_API',
    message,
    '❌ ไม่สามารถอัพโหลดไป Facebook ได้\n\n💡 กรุณาตรวจสอบ:\n- สิทธิ์การเข้าถึงเพจ\n- Token ยังไม่หมดอายุ\n\nหรือติดต่อ @support',
    'Check Facebook page access token and permissions',
    originalError
  );
}

// Upload Failed
export function createUploadFailedError(originalError?: Error): ApplicationError {
  return createError(
    'ERR_UPLOAD_FAILED',
    'Failed to upload video to Facebook',
    '❌ อัพโหลดวีดีโอไม่สำเร็จ\n\n💡 กรุณาลองใหม่อีกครั้ง\n\nถ้ายังไม่ได้ ติดต่อ @support นะครับ',
    'Retry upload or check network connection',
    originalError
  );
}

// Network Errors
export function createNetworkError(originalError?: Error): ApplicationError {
  return createError(
    'ERR_NETWORK',
    'Network error',
    '❌ เกิดปัญหาการเชื่อมต่ออินเทอร์เน็ต\n\n💡 กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้งนะครับ',
    'Check internet connection and retry',
    originalError
  );
}

// Timeout Error
export function createTimeoutError(): ApplicationError {
  return createError(
    'ERR_TIMEOUT',
    'Operation timeout',
    '❌ หมดเวลาการประมวลผล\n\n💡 กรุณาลองใหม่อีกครั้งนะครับ',
    'Retry the operation'
  );
}

// Unknown Error
export function createUnknownError(originalError?: Error): ApplicationError {
  return createError(
    'ERR_UNKNOWN',
    originalError?.message || 'Unknown error',
    '❌ เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ\n\n💡 กรุณาติดต่อ @support พร้อมแจ้งรายละเอียดที่คุณทำนะครับ',
    'Contact support with details',
    originalError
  );
}

/**
 * Format error message for user notification
 */
export function formatErrorForUser(error: ApplicationError): string {
  let message = error.user_message;

  if (error.suggested_solution) {
    message += `\n\n🔄 ${error.suggested_solution}`;
  }

  return message;
}
