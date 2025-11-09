#!/bin/bash
# Quick script to create simple placeholder icons using ImageMagick or sips

echo "Creating simple placeholder icons..."

mkdir -p icons

# Try ImageMagick first
if command -v convert &> /dev/null; then
    echo "Using ImageMagick..."
    for size in 16 48 128; do
        convert -size ${size}x${size} xc:'#667eea' \
            -pointsize $((size/2)) \
            -fill white \
            -gravity center \
            -annotate +0+0 'S' \
            icons/icon${size}.png
        echo "Created icons/icon${size}.png"
    done
    exit 0
fi

# Try macOS sips
if command -v sips &> /dev/null; then
    echo "Using macOS sips..."
    # Create a temporary colored image
    convert -size 128x128 xc:'#667eea' /tmp/temp_icon.png 2>/dev/null || \
    python3 -c "
from PIL import Image, ImageDraw
import os
os.makedirs('icons', exist_ok=True)
for size in [16, 48, 128]:
    img = Image.new('RGB', (size, size), '#667eea')
    draw = ImageDraw.Draw(img)
    # Draw white 'S'
    try:
        font_size = int(size * 0.6)
        from PIL import ImageFont
        font = ImageFont.load_default()
    except:
        font = None
    bbox = draw.textbbox((0, 0), 'S', font=font) if font else (0, 0, size*0.4, size*0.6)
    text_width = bbox[2] - bbox[0]
    x = (size - text_width) // 2
    y = (size - (bbox[3] - bbox[1])) // 2
    draw.text((x, y), 'S', fill='white', font=font)
    img.save(f'icons/icon{size}.png')
    print(f'Created icons/icon{size}.png')
" 2>/dev/null && exit 0
fi

# Fallback: Use Python with PIL
if python3 -c "from PIL import Image" 2>/dev/null; then
    echo "Using Python PIL..."
    python3 << 'PYTHON'
from PIL import Image, ImageDraw
import os

os.makedirs('icons', exist_ok=True)

for size in [16, 48, 128]:
    img = Image.new('RGB', (size, size), '#667eea')
    draw = ImageDraw.Draw(img)
    
    # Try to use a font
    try:
        font_size = int(size * 0.6)
        from PIL import ImageFont
        # Try to load default font
        font = ImageFont.load_default()
    except:
        font = None
    
    # Calculate text position
    if font:
        bbox = draw.textbbox((0, 0), 'S', font=font)
        text_width = bbox[2] - bbox[0]
        text_height = bbox[3] - bbox[1]
    else:
        text_width = size * 0.4
        text_height = size * 0.6
    
    x = (size - text_width) // 2
    y = (size - text_height) // 2
    
    draw.text((x, y), 'S', fill='white', font=font)
    img.save(f'icons/icon{size}.png')
    print(f'Created icons/icon{size}.png ({size}x{size})')
PYTHON
    exit 0
fi

echo "Error: No suitable tool found to create icons."
echo "Please install one of:"
echo "  - ImageMagick (brew install imagemagick)"
echo "  - Pillow for Python (pip install Pillow)"
echo "Or use create-icons.html in your browser"
exit 1

