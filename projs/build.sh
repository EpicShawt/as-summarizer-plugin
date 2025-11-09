#!/bin/bash
# Build script for Chrome Extension Production Package

set -e  # Exit on error

echo "🚀 Building Chrome Extension for Production..."
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Configuration
VERSION=$(grep -o '"version": "[^"]*"' manifest.json | cut -d'"' -f4)
BUILD_DIR="build"
ZIP_NAME="extension-v${VERSION}.zip"

# Clean previous build
if [ -d "$BUILD_DIR" ]; then
    echo -e "${YELLOW}Cleaning previous build...${NC}"
    rm -rf "$BUILD_DIR"
fi

# Create build directory
mkdir -p "$BUILD_DIR"
mkdir -p "$BUILD_DIR/icons"

# Check if icons exist
if [ ! -f "icons/icon16.png" ] || [ ! -f "icons/icon48.png" ] || [ ! -f "icons/icon128.png" ]; then
    echo -e "${RED}⚠️  WARNING: Icons are missing!${NC}"
    echo "Please create icons before building:"
    echo "  - icons/icon16.png (16x16)"
    echo "  - icons/icon48.png (48x48)"
    echo "  - icons/icon128.png (128x128)"
    echo ""
    echo "You can use:"
    echo "  - create-icons.html (browser tool)"
    echo "  - generate-icons.py (Python script)"
    echo ""
    read -p "Continue anyway? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Copy required files
echo -e "${GREEN}Copying files...${NC}"
cp manifest.json "$BUILD_DIR/"
cp background.js "$BUILD_DIR/"
cp content.js "$BUILD_DIR/"
cp popup.html "$BUILD_DIR/"
cp popup.js "$BUILD_DIR/"
cp styles.css "$BUILD_DIR/"
cp config.json "$BUILD_DIR/"

# Copy icons if they exist
if [ -d "icons" ]; then
    cp -r icons/* "$BUILD_DIR/icons/" 2>/dev/null || true
fi

# Validate manifest.json
echo -e "${GREEN}Validating manifest.json...${NC}"
if ! python3 -m json.tool "$BUILD_DIR/manifest.json" > /dev/null 2>&1; then
    echo -e "${RED}❌ Error: manifest.json is invalid JSON${NC}"
    exit 1
fi

# Validate config.json
echo -e "${GREEN}Validating config.json...${NC}"
if ! python3 -m json.tool "$BUILD_DIR/config.json" > /dev/null 2>&1; then
    echo -e "${RED}❌ Error: config.json is invalid JSON${NC}"
    exit 1
fi

# Check file sizes
echo -e "${GREEN}Checking file sizes...${NC}"
TOTAL_SIZE=$(du -sk "$BUILD_DIR" | cut -f1)
if [ "$TOTAL_SIZE" -gt 10240 ]; then
    echo -e "${YELLOW}⚠️  Warning: Extension size is large (${TOTAL_SIZE}KB)${NC}"
    echo "Chrome Web Store limit is 10MB uncompressed"
fi

# Create ZIP file
echo -e "${GREEN}Creating ZIP package...${NC}"
cd "$BUILD_DIR"
zip -r "../$ZIP_NAME" . -q
cd ..

# Get ZIP size
ZIP_SIZE=$(du -h "$ZIP_NAME" | cut -f1)

echo ""
echo -e "${GREEN}✅ Build complete!${NC}"
echo ""
echo "📦 Package: $ZIP_NAME ($ZIP_SIZE)"
echo "📁 Build directory: $BUILD_DIR/"
echo ""
echo "Next steps:"
echo "1. Test the extension:"
echo "   - Go to chrome://extensions/"
echo "   - Enable 'Developer mode'"
echo "   - Click 'Load unpacked'"
echo "   - Select the '$BUILD_DIR' folder"
echo ""
echo "2. If everything works, upload $ZIP_NAME to Chrome Web Store"
echo ""
echo "3. Required before publishing:"
echo "   - Create store listing description"
echo "   - Take screenshots (1280x800 or 640x400)"
echo "   - Create privacy policy"
echo "   - Set up Chrome Web Store developer account ($5 one-time fee)"
echo ""

