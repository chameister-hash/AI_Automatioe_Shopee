#!/bin/bash

# Shopee Affiliate Video Automation System
# Setup Script

echo "================================================"
echo "Shopee Affiliate Video Automation Setup"
echo "================================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check Node.js version
echo "Checking Node.js version..."
if ! command -v node &> /dev/null; then
    echo -e "${RED}Error: Node.js is not installed${NC}"
    echo "Please install Node.js 18.0 or higher"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo -e "${RED}Error: Node.js version must be 18 or higher${NC}"
    echo "Current version: $(node -v)"
    exit 1
fi

echo -e "${GREEN}✓ Node.js $(node -v) detected${NC}"

# Check FFmpeg
echo ""
echo "Checking FFmpeg installation..."
if ! command -v ffmpeg &> /dev/null; then
    echo -e "${YELLOW}Warning: FFmpeg is not installed${NC}"
    echo "FFmpeg is required for video generation"
    echo ""
    echo "Install FFmpeg:"
    echo "  Ubuntu/Debian: sudo apt-get install ffmpeg"
    echo "  macOS: brew install ffmpeg"
    echo ""
    read -p "Continue without FFmpeg? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
else
    echo -e "${GREEN}✓ FFmpeg $(ffmpeg -version | head -n1 | cut -d' ' -f3) detected${NC}"
fi

# Create required directories
echo ""
echo "Creating required directories..."
mkdir -p tmp/images tmp/videos logs
echo -e "${GREEN}✓ Directories created${NC}"

# Check if .env exists
echo ""
if [ ! -f .env ]; then
    echo "Creating .env file from template..."
    cp .env.example .env
    echo -e "${GREEN}✓ .env file created${NC}"
    echo -e "${YELLOW}⚠ Please edit .env file and add your API keys${NC}"
else
    echo -e "${YELLOW}⚠ .env file already exists, skipping${NC}"
fi

# Install dependencies
echo ""
echo "Installing dependencies..."
npm install

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Dependencies installed successfully${NC}"
else
    echo -e "${RED}Error: Failed to install dependencies${NC}"
    exit 1
fi

# Build project
echo ""
echo "Building project..."
npm run build

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Project built successfully${NC}"
else
    echo -e "${RED}Error: Failed to build project${NC}"
    exit 1
fi

# Setup complete
echo ""
echo "================================================"
echo -e "${GREEN}Setup completed successfully!${NC}"
echo "================================================"
echo ""
echo "Next steps:"
echo "1. Edit .env file and add your API keys:"
echo "   - TELEGRAM_BOT_TOKEN"
echo "   - OPENAI_API_KEY"
echo "   - FACEBOOK_APP_ID, FACEBOOK_APP_SECRET"
echo "   - FACEBOOK_PAGE_ACCESS_TOKEN, FACEBOOK_PAGE_ID"
echo ""
echo "2. Start the application:"
echo "   npm run dev    # Development mode"
echo "   npm start      # Production mode"
echo ""
echo "3. Send a message to your Telegram bot!"
echo ""
echo "For more information, see README.md"
echo "================================================"
