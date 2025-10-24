# Quick Start Guide

Get your Shopee Affiliate Video Automation system up and running in 5 minutes!

## Prerequisites

- Node.js 18+ installed
- FFmpeg installed
- Telegram bot token
- OpenAI API key
- Facebook page with access token

## Step-by-Step Setup

### 1. Run Setup Script

```bash
./setup.sh
```

This will:
- Check system requirements
- Create necessary directories
- Install dependencies
- Build the project
- Create `.env` file

### 2. Configure API Keys

Edit `.env` file and add your credentials:

```bash
nano .env  # or use your preferred editor
```

**Required variables:**

```env
# Get from @BotFather on Telegram
TELEGRAM_BOT_TOKEN=1234567890:ABCdefGHIjklMNOpqrsTUVwxyz

# Get from platform.openai.com
OPENAI_API_KEY=sk-...

# Get from developers.facebook.com
FACEBOOK_APP_ID=123456789
FACEBOOK_APP_SECRET=abc123...
FACEBOOK_PAGE_ACCESS_TOKEN=EAABsb...
FACEBOOK_PAGE_ID=987654321
```

### 3. Start the Application

**Development mode** (recommended for first run):
```bash
npm run dev
```

You should see:
```
==========================================================
🚀 Shopee Affiliate Video Automation System is running!
==========================================================
Environment: development
Video Provider: template
Max Concurrent Jobs: 10
Video Duration: 15s
Video Resolution: 1080x1920
==========================================================
📱 Bot is ready to receive messages!
Send a Shopee link with product image to get started.
==========================================================
```

### 4. Test Your Bot

1. Open Telegram and find your bot
2. Send `/start` command
3. Send a test message with:
   - A Shopee product link
   - A product image (attached)

Example:
```
https://shopee.co.th/กระเป๋าสตางค์ผู้ชาย-i.123456789.987654321
[Attach product image]
```

### 5. Watch It Work!

You'll receive progress updates:

1. ✅ รับข้อมูลแล้ว! (Received)
2. ✅ วิเคราะห์รูปภาพเสร็จแล้ว (Analysis complete)
3. 🎬 กำลังสร้างวีดีโอ (Creating video)
4. 📤 กำลังอัพโหลดไปยัง Facebook (Uploading)
5. 🎉 สร้างวีดีโอเสร็จแล้ว! (Complete with link)

## Common Issues

### Bot doesn't respond
- Check `TELEGRAM_BOT_TOKEN` is correct
- Ensure bot is running: `ps aux | grep node`
- Check logs: `tail -f logs/error.log`

### FFmpeg not found
```bash
# Ubuntu/Debian
sudo apt-get install ffmpeg

# macOS
brew install ffmpeg

# Check installation
ffmpeg -version
```

### OpenAI API errors
- Verify API key is valid
- Check you have sufficient credits at platform.openai.com
- Ensure you have access to GPT-4 Vision

### Facebook upload fails
- Check page access token hasn't expired (tokens expire after 60 days)
- Verify permissions: `pages_manage_posts`, `pages_read_engagement`
- Ensure you're using the correct page ID

## Next Steps

- Read [README.md](README.md) for detailed documentation
- Review [SRS Document](docs/SRS.md) for requirements
- Check logs in `logs/` directory for troubleshooting

## Production Deployment

For production deployment with PM2:

```bash
# Install PM2
npm install -g pm2

# Build project
npm run build

# Start with PM2
pm2 start dist/index.js --name shopee-automation

# Save PM2 configuration
pm2 save

# Setup auto-start on server reboot
pm2 startup
```

## Getting Help

- Check logs: `logs/error.log` and `logs/combined.log`
- Review README.md for detailed troubleshooting
- Verify all API keys are correct
- Test each service independently

## System Architecture

```
User → Telegram Bot → Job Processor → Services → Facebook Reel
                           ↓
                    [OpenAI Vision]
                    [GPT-4 Content]
                    [FFmpeg Video]
                    [Facebook API]
```

## Cost Per Video

- OpenAI Analysis: ~$0.01
- OpenAI Content: ~$0.01
- Video Generation: ~$0.00 (template-based)
- Total: ~$0.02 per video

## Performance

- Video creation: 2-5 minutes
- Concurrent jobs: Up to 10
- Daily capacity: 100-200 videos

---

**Need help?** Check logs first, then review README.md for detailed documentation.

**Ready to scale?** See Production Deployment section in README.md
