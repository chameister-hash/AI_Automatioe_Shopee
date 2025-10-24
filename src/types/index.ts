/**
 * Type definitions based on SRS Document
 * Shopee Affiliate Video Automation System
 */

// ============================================================================
// Workflow States (Section 7)
// ============================================================================

export type JobState =
  | 'RECEIVED'
  | 'VALIDATING'
  | 'ANALYZING'
  | 'GENERATING_PROMPT'
  | 'CREATING_VIDEO'
  | 'WAITING_VIDEO'
  | 'DOWNLOADING_VIDEO'
  | 'UPLOADING_REEL'
  | 'PUBLISHING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CLEANUP';

export interface StateTransition {
  from: JobState;
  to: JobState;
  timestamp: Date;
  reason?: string;
}

// ============================================================================
// Input Data (DR-001)
// ============================================================================

export interface TelegramImage {
  file_id: string;
  file_unique_id: string;
  file_size: number;
  width: number;
  height: number;
  mime_type: string;
  file_path?: string;
}

export interface UserRequest {
  user_id: string;
  chat_id: string;
  message_id: number;
  timestamp: Date;
  shopee_link: string;
  image: TelegramImage;
}

// ============================================================================
// Product Analysis (DR-002)
// ============================================================================

export interface ProductAnalysis {
  job_id: string;
  product_name: string;
  category: string;
  subcategory?: string;
  features: string[];
  colors: string[];
  price: number | null;
  original_price: number | null;
  discount: string | null;
  brand: string | null;
  selling_points: string[];
  target_audience?: string;
  analysis_timestamp: Date;
}

// ============================================================================
// Video Generation (DR-003)
// ============================================================================

export type VideoProvider = 'sora' | 'runway' | 'pika' | 'stability' | 'template';

export type VideoGenerationStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface VideoGenerationStatusHistory {
  status: VideoGenerationStatus;
  timestamp: Date;
}

export interface VideoGeneration {
  provider: VideoProvider;
  model: string;
  prompt: string;
  external_job_id: string;
  status_history: VideoGenerationStatusHistory[];
}

export interface VideoMetadata {
  url: string;
  duration: number;
  resolution: string;
  format: string;
  codec: string;
  file_size: number;
  bitrate: number;
  frame_rate: number;
}

export interface VideoJob {
  job_id: string;
  user_id: string;
  status: VideoGenerationStatus;
  video_generation: VideoGeneration;
  video?: VideoMetadata;
  created_at: Date;
  completed_at?: Date;
  processing_time_seconds?: number;
}

// ============================================================================
// Published Reel (DR-004)
// ============================================================================

export interface ReelMetrics {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  last_updated: Date;
}

export interface PublishedReel {
  job_id: string;
  reel_id: string;
  reel_url: string;
  permalink: string;
  caption: string;
  hashtags: string[];
  affiliate_link: string;
  published_at: Date;
  status: 'published' | 'failed';
  visibility: 'public' | 'private';
  metrics?: ReelMetrics;
}

// ============================================================================
// AI Content Generation
// ============================================================================

export interface VideoPrompt {
  main_prompt: string;
  style: string;
  aspect_ratio: string;
  duration: number;
  additional_instructions?: string;
}

export interface GeneratedCaption {
  text: string;
  hashtags: string[];
  call_to_action: string;
  full_caption: string;
}

// ============================================================================
// Job Processing
// ============================================================================

export interface Job {
  job_id: string;
  user_id: string;
  chat_id: string;
  state: JobState;
  shopee_link: string;
  image_path: string;
  product_analysis?: ProductAnalysis;
  video_prompt?: VideoPrompt;
  caption?: GeneratedCaption;
  video_job?: VideoJob;
  published_reel?: PublishedReel;
  state_history: StateTransition[];
  created_at: Date;
  updated_at: Date;
  error?: ApplicationError;
}

// ============================================================================
// Error Types (Section 8)
// ============================================================================

export type ErrorCode =
  // Input Validation Errors
  | 'ERR_NO_LINK'
  | 'ERR_INVALID_LINK'
  | 'ERR_NO_IMAGE'
  | 'ERR_INVALID_IMAGE_FORMAT'
  | 'ERR_IMAGE_TOO_LARGE'
  | 'ERR_IMAGE_TOO_SMALL'
  // API Errors
  | 'ERR_TELEGRAM_API'
  | 'ERR_OPENAI_API'
  | 'ERR_OPENAI_RATE_LIMIT'
  | 'ERR_VIDEO_API'
  | 'ERR_FACEBOOK_API'
  // Processing Errors
  | 'ERR_ANALYSIS_FAILED'
  | 'ERR_PROMPT_GENERATION_FAILED'
  | 'ERR_VIDEO_GENERATION_FAILED'
  | 'ERR_VIDEO_GENERATION_TIMEOUT'
  | 'ERR_DOWNLOAD_FAILED'
  | 'ERR_UPLOAD_FAILED'
  // System Errors
  | 'ERR_STORAGE'
  | 'ERR_NETWORK'
  | 'ERR_TIMEOUT'
  | 'ERR_UNKNOWN';

export interface ApplicationError {
  code: ErrorCode;
  message: string;
  user_message: string; // Friendly message in Thai for users
  suggested_solution?: string;
  original_error?: Error;
  timestamp: Date;
}

// ============================================================================
// Configuration Types
// ============================================================================

export interface TelegramConfig {
  botToken: string;
}

export interface OpenAIConfig {
  apiKey: string;
  modelVision: string;
  modelText: string;
}

export interface VideoProviderConfig {
  provider: VideoProvider;
  apiKey?: string;
}

export interface FacebookConfig {
  appId: string;
  appSecret: string;
  pageAccessToken: string;
  pageId: string;
}

export interface StorageConfig {
  type: 'local' | 's3' | 'cloudinary';
  localPath?: string;
  s3?: {
    accessKeyId: string;
    secretAccessKey: string;
    region: string;
    bucket: string;
  };
  cloudinary?: {
    cloudName: string;
    apiKey: string;
    apiSecret: string;
  };
}

export interface ProcessingConfig {
  maxConcurrentJobs: number;
  videoGenerationTimeoutMinutes: number;
  pollIntervalSeconds: number;
  maxPollAttempts: number;
}

export interface FileLimits {
  maxImageSizeMB: number;
  minImageResolution: number;
}

export interface VideoSpecs {
  durationSeconds: number;
  aspectRatio: string;
  resolution: string;
  frameRate: number;
  bitrateMbps: number;
}

export interface RetryConfig {
  maxAttempts: number;
  delayMs: number;
}

export interface AppConfig {
  telegram: TelegramConfig;
  openai: OpenAIConfig;
  videoProvider: VideoProviderConfig;
  facebook: FacebookConfig;
  storage: StorageConfig;
  processing: ProcessingConfig;
  fileLimits: FileLimits;
  videoSpecs: VideoSpecs;
  retry: RetryConfig;
  nodeEnv: string;
  logLevel: string;
}

// ============================================================================
// Service Response Types
// ============================================================================

export interface ServiceResponse<T> {
  success: boolean;
  data?: T;
  error?: ApplicationError;
}

export type AsyncServiceResponse<T> = Promise<ServiceResponse<T>>;

// ============================================================================
// Notification Types
// ============================================================================

export type NotificationType =
  | 'ACKNOWLEDGMENT'
  | 'PROCESSING_START'
  | 'PROGRESS_UPDATE'
  | 'VIDEO_GENERATING'
  | 'VIDEO_UPLOADING'
  | 'COMPLETION'
  | 'ERROR';

export interface Notification {
  type: NotificationType;
  chat_id: string;
  message: string;
  reply_to_message_id?: number;
}
