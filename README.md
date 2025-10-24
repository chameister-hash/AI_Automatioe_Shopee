# Shopee Affiliate Video Automation System

> Automated video creation system for Shopee Affiliate marketing using AI and Facebook Reels

## Overview

This system automatically creates product promotion videos from Shopee affiliate links and product images, then publishes them as Facebook Reels. Users simply send a Shopee link with a product image via Telegram, and receive a professional video reel ready to share!

### Key Features

- **Telegram Bot Interface** - Easy to use, just send link + image
- **AI-Powered Analysis** - OpenAI Vision analyzes product images
- **Automated Video Generation** - Creates 15-second vertical videos
- **Facebook Reels Publishing** - Automatically posts to your Facebook page
- **Real-time Notifications** - Track progress through Telegram messages

### Technology Stack

- **Runtime:** Node.js 18+ with TypeScript
- **AI Services:** OpenAI GPT-4 Vision & GPT-4 Turbo
- **Video Generation:** FFmpeg (template-based for MVP)
- **Bot Framework:** Telegraf (Telegram)
- **Social Media:** Facebook Graph API v18.0+
- **Logging:** Winston

## System Requirements

### Required Software

1. **Node.js** 18.0 or higher
2. **FFmpeg** - For video generation
   ```bash
   # Ubuntu/Debian
   sudo apt-get install ffmpeg

   # macOS
   brew install ffmpeg

   # Check installation
   ffmpeg -version
   ```

### Required API Keys

1. **Telegram Bot Token**
   - Create bot via [@BotFather](https://t.me/botfather)
   - Get your bot token

2. **OpenAI API Key**
   - Sign up at [OpenAI Platform](https://platform.openai.com)
   - Create API key
   - Ensure you have credits for GPT-4 Vision

3. **Facebook Credentials**
   - Facebook App ID & Secret
   - Long-lived Page Access Token
   - Facebook Page ID
   - Required permissions: `pages_manage_posts`, `pages_read_engagement`

## Installation

### 1. Clone the Repository

```bash
git clone <repository-url>
cd AI_Automatioe_Shopee
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy the example environment file and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env` and set the following required variables:

```env
# Telegram Bot
TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here

# OpenAI
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL_VISION=gpt-4-vision-preview
OPENAI_MODEL_TEXT=gpt-4-turbo

# Facebook
FACEBOOK_APP_ID=your_facebook_app_id_here
FACEBOOK_APP_SECRET=your_facebook_app_secret_here
FACEBOOK_PAGE_ACCESS_TOKEN=your_long_lived_page_access_token_here
FACEBOOK_PAGE_ID=your_facebook_page_id_here

# Video Provider (use 'template' for MVP)
VIDEO_PROVIDER=template

# Storage
STORAGE_TYPE=local

# Environment
NODE_ENV=production
LOG_LEVEL=info
```

### 4. Create Required Directories

```bash
mkdir -p tmp/images tmp/videos logs
```

### 5. Build the Project

```bash
npm run build
```

## Usage

### Starting the Application

**Development mode** (with auto-reload):
```bash
npm run dev
```

**Production mode**:
```bash
npm start
```

### Using the Telegram Bot

1. **Start a conversation** with your bot on Telegram
   - Send `/start` to see welcome message
   - Send `/help` for instructions

2. **Send a product request**
   - Copy a Shopee affiliate link
   - Take or upload a product image
   - Send them together in one message:
     ```
     https://shopee.co.th/product/xxxxx?af_siteid=...
     [Attach product image]
     ```

3. **Wait for processing**
   - You'll receive status updates via Telegram
   - Video generation takes approximately 15-20 minutes
   - You'll get a Facebook Reel link when complete

### Example Workflow

```
User: [Sends Shopee link with product image]

Bot: ✅ รับข้อมูลแล้ว!
     กำลังวิเคราะห์สินค้า...
     รอสักครู่นะครับ

Bot: ✅ วิเคราะห์รูปภาพเสร็จแล้ว
     สินค้า: เสื้อยืดคอกลมผู้ชาย BASIC TEE

     🎬 กำลังสร้างวีดีโอ (ใช้เวลา ~15-20 นาที)

Bot: 📤 กำลังอัพโหลดไปยัง Facebook...
     ใกล้เสร็จแล้วครับ

Bot: 🎉 สร้างวีดีโอเสร็จแล้ว!

     📹 ดูวีดีโอได้ที่:
     https://facebook.com/reel/xxxxx

     🔗 Link สินค้า:
     https://shopee.co.th/...

     💡 Tips: แชร์ในกลุ่มขายของหรือหน้าตัวเองเพื่อเพิ่มยอดขาย!

     ⏱ เวลาที่ใช้: 5 นาที
```

## Configuration

### Video Specifications

Default video settings (can be customized in `.env`):

```env
VIDEO_DURATION_SECONDS=15
VIDEO_ASPECT_RATIO=9:16
VIDEO_RESOLUTION=1080x1920
VIDEO_FRAME_RATE=30
VIDEO_BITRATE_MBPS=5
```

### File Limits

```env
MAX_IMAGE_SIZE_MB=10
MIN_IMAGE_RESOLUTION=800
```

### Processing Configuration

```env
MAX_CONCURRENT_JOBS=10
VIDEO_GENERATION_TIMEOUT_MINUTES=20
POLL_INTERVAL_SECONDS=60
MAX_POLL_ATTEMPTS=20
```

### Retry Configuration

```env
MAX_RETRY_ATTEMPTS=3
RETRY_DELAY_MS=1000
```

## Architecture

### System Components

```
┌─────────────────┐
│  Telegram Bot   │ ← User sends link + image
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Job Processor  │ ← Orchestrates workflow
└────────┬────────┘
         │
    ┌────┼────┬────────┬──────────┐
    │    │    │        │          │
    ▼    ▼    ▼        ▼          ▼
┌──────┐ ┌────┐ ┌────────┐ ┌─────────┐
│Vision│ │GPT4│ │ Video  │ │Facebook │
│ API  │ │API │ │Service │ │   API   │
└──────┘ └────┘ └────────┘ └─────────┘
```

### Workflow States

```
RECEIVED → VALIDATING → ANALYZING → GENERATING_PROMPT
→ CREATING_VIDEO → DOWNLOADING_VIDEO → UPLOADING_REEL
→ PUBLISHING → COMPLETED → CLEANUP
```

### Directory Structure

```
AI_Automatioe_Shopee/
├── src/
│   ├── bot/              # Telegram bot
│   ├── services/         # Core services
│   │   ├── ai/          # OpenAI services
│   │   ├── video/       # Video generation
│   │   ├── facebook/    # Facebook API
│   │   └── storage/     # File storage
│   ├── utils/           # Utilities
│   ├── types/           # TypeScript types
│   ├── config/          # Configuration
│   └── index.ts         # Main entry point
├── tmp/                 # Temporary files
├── logs/                # Application logs
├── .env                 # Environment variables
├── package.json
├── tsconfig.json
└── README.md
```

## API Integration Details

### OpenAI API

**Image Analysis (FR-003)**
- Model: `gpt-4-vision-preview`
- Cost: ~$0.01 per image
- Timeout: 60 seconds

**Content Generation (FR-004)**
- Model: `gpt-4-turbo`
- Cost: ~$0.01 per 1K tokens
- Timeout: 30 seconds

### Facebook Graph API

**Reel Publishing (FR-007)**
- API Version: v18.0+
- Endpoint: `/{page-id}/videos`
- Required Permissions:
  - `pages_manage_posts`
  - `pages_read_engagement`
  - `pages_show_list`

### Telegram Bot API

**Bot Interface (FR-001)**
- Communication Method: Long Polling
- Rate Limits:
  - 30 messages/second per bot
  - 1 message/second per chat

## Error Handling

The system includes comprehensive error handling with user-friendly Thai messages:

### Common Errors

| Error Code | Description | User Message |
|-----------|-------------|--------------|
| ERR_NO_LINK | Missing Shopee link | ❌ ไม่พบ link Shopee |
| ERR_INVALID_LINK | Invalid link format | ❌ Link ไม่ถูกต้อง |
| ERR_NO_IMAGE | Missing product image | ❌ ไม่พบรูปสินค้า |
| ERR_IMAGE_TOO_LARGE | Image exceeds 10MB | ❌ รูปภาพใหญ่เกินไป |
| ERR_OPENAI_RATE_LIMIT | OpenAI rate limit | ❌ ระบบกำลังประมวลผลหนาแน่นมาก |

All errors include:
- Clear description in Thai
- Suggested solution
- Retry instructions when applicable

## Logging

Logs are stored in `logs/` directory:

- `combined.log` - All logs
- `error.log` - Error logs only

Log levels:
- **ERROR** - System failures, exceptions
- **WARN** - Degraded performance, retry attempts
- **INFO** - Job lifecycle events
- **DEBUG** - Detailed execution flow (dev only)

View logs:
```bash
tail -f logs/combined.log
```

## Troubleshooting

### Bot not responding

1. Check bot token is correct
2. Verify bot is running: `ps aux | grep node`
3. Check logs: `tail -f logs/error.log`

### Video generation fails

1. Verify FFmpeg is installed: `ffmpeg -version`
2. Check video generation logs
3. Verify image file is accessible

### Facebook upload fails

1. Verify page access token is valid and not expired
2. Check token permissions include `pages_manage_posts`
3. Verify video meets Facebook specs (9:16, <1GB, <60s)

### OpenAI API errors

1. Check API key is valid
2. Verify you have sufficient credits
3. Check rate limits (see logs)

## Performance

### Expected Processing Times

| Step | Duration |
|------|----------|
| Image Analysis | 10-30 seconds |
| Prompt Generation | 5-15 seconds |
| Video Creation | 30-60 seconds |
| Facebook Upload | 1-3 minutes |
| **Total** | **2-5 minutes** |

### Resource Usage

- **Memory**: ~200-500 MB per active job
- **CPU**: Moderate (FFmpeg encoding)
- **Storage**: ~50-100 MB per video (temporary)
- **Network**: 10-50 MB per job (API calls + uploads)

### Scalability

- **Concurrent Jobs**: 10 (configurable)
- **Daily Capacity**: 100-200 videos
- **Max Users**: 50+ concurrent users

## Development

### Scripts

```bash
# Development with auto-reload
npm run dev

# Build TypeScript
npm run build

# Run production build
npm start

# Lint code
npm run lint

# Format code
npm run format
```

### Adding New Features

1. Create service in `src/services/`
2. Add types in `src/types/`
3. Update job processor if needed
4. Add tests
5. Update documentation

## Testing

### Manual Testing

1. Start bot in dev mode: `npm run dev`
2. Send test message via Telegram
3. Monitor logs: `tail -f logs/combined.log`
4. Verify video output and Facebook post

### Test with Sample Data

```bash
# Create test image
curl -o tmp/images/test.jpg https://example.com/product.jpg

# Run analysis only
npm run dev
# Then test via Telegram
```

## Production Deployment

### Prerequisites

1. Server with Node.js 18+
2. FFmpeg installed
3. Process manager (PM2 recommended)
4. Reverse proxy (optional, for webhooks)

### Using PM2

```bash
# Install PM2
npm install -g pm2

# Start application
pm2 start dist/index.js --name shopee-automation

# View logs
pm2 logs shopee-automation

# Monitor
pm2 monit

# Restart
pm2 restart shopee-automation

# Stop
pm2 stop shopee-automation
```

### Environment Setup

```bash
# Production environment
NODE_ENV=production
LOG_LEVEL=info

# Use webhook instead of polling (optional)
TELEGRAM_WEBHOOK_URL=https://your-domain.com/webhook
```

## Security

### Best Practices

1. **API Keys**: Store in environment variables, never commit to git
2. **Tokens**: Rotate Facebook tokens regularly (every 60 days)
3. **Access**: Limit server access to authorized personnel
4. **Logs**: Don't log sensitive data (tokens, user messages)
5. **Updates**: Keep dependencies updated

### Data Privacy

- User messages are not stored permanently
- Temporary files deleted after 24 hours
- Complies with PDPA (Thailand)

## Cost Estimation

### Per Video

| Service | Cost |
|---------|------|
| OpenAI Vision | ~$0.01 |
| OpenAI GPT-4 | ~$0.01 |
| Video Generation (Template) | ~$0.00 |
| Facebook API | Free |
| **Total** | **~$0.02** |

### Monthly (100 videos)

- OpenAI: ~$2.00
- Server: $5-20 (depending on provider)
- **Total**: ~$7-22/month

## Support

### Documentation

- [Telegram Bot API](https://core.telegram.org/bots/api)
- [OpenAI API](https://platform.openai.com/docs)
- [Facebook Graph API](https://developers.facebook.com/docs/graph-api)
- [FFmpeg Documentation](https://ffmpeg.org/documentation.html)

### Getting Help

1. Check logs first: `tail -f logs/error.log`
2. Review this README
3. Check SRS document for requirements
4. Create an issue on GitHub

## License

MIT

## Contributors

- Product Team
- Development Team

---

**Version**: 1.0
**Last Updated**: October 24, 2025
**Status**: MVP Ready
