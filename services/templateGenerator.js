// backend/services/templateGenerator.js
import puppeteer from 'puppeteer';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class TemplateGenerator {
  constructor() {
    this.browser = null;
  }

  async initialize() {
    if (!this.browser) {
      this.browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });
    }
  }

  async generateTemplateImage(templateData) {
    try {
      await this.initialize();

      const { frameId, templateId, regions, userData } = templateData;

      // Create HTML content similar to FrameEditorPage export functionality
      const htmlContent = this.createHTMLTemplate(templateData);

      const page = await this.browser.newPage();
      await page.setContent(htmlContent);

      // Set viewport to match frame dimensions
      await page.setViewport({
        width: 1023, // FRAME_WIDTH from FrameEditorPage
        height: 1280, // FRAME_HEIGHT from FrameEditorPage
        deviceScaleFactor: 3 // High quality
      });

      // Wait for images to load
      await page.waitForLoadState('networkidle');

      // Take screenshot
      const screenshotBuffer = await page.screenshot({
        type: 'png',
        clip: {
          x: 0,
          y: 0,
          width: 1023,
          height: 1280
        }
      });

      await page.close();

      // Save to scheduled posts directory
      const fileName = `template-${Date.now()}-${Math.random().toString(36).substr(2, 9)}.png`;
      const filePath = path.join(__dirname, '../uploads/scheduled-posts', fileName);

      // Ensure directory exists
      await fs.mkdir(path.dirname(filePath), { recursive: true });

      // Save file
      await fs.writeFile(filePath, screenshotBuffer);

      return {
        fileName,
        filePath,
        fullPath: `/uploads/scheduled-posts/${fileName}`
      };

    } catch (error) {
      console.error('Template generation error:', error);
      throw new Error('Failed to generate template image');
    }
  }

  createHTMLTemplate(templateData) {
    const { frameImageUrl, templateImageUrl, regions, userData } = templateData;

    // Similar to FrameEditorPage export logic
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { margin: 0; padding: 0; font-family: Arial, sans-serif; }
          .frame-container {
            position: relative;
            width: 1023px;
            height: 1280px;
            background: white;
          }
          .template-bg {
            position: absolute;
            width: 100%;
            height: 100%;
            object-fit: cover;
          }
          .frame-bg {
            position: absolute;
            width: 100%;
            height: 100%;
            object-fit: cover;
          }
          .region { position: absolute; }
          .region-text {
            display: flex;
            align-items: center;
            justify-content: center;
            word-wrap: break-word;
            overflow: hidden;
          }
          .region-image {
            width: 100%;
            height: 100%;
            object-fit: contain;
          }
        </style>
      </head>
      <body>
        <div class="frame-container">
          ${templateImageUrl ? `<img src="${templateImageUrl}" class="template-bg" crossorigin="anonymous">` : ''}
          ${frameImageUrl ? `<img src="${frameImageUrl}" class="frame-bg" crossorigin="anonymous">` : ''}

          ${regions.map(region => {
            if (region.type === 'text') {
              return `
                <div class="region region-text" style="
                  left: ${region.x}px;
                  top: ${region.y}px;
                  width: ${region.width}px;
                  height: ${region.height}px;
                  font-size: ${region.fontSize}px;
                  color: ${region.color};
                  font-family: ${region.fontFamily};
                  text-align: ${region.textAlign};
                  font-weight: ${region.fontWeight};
                  font-style: ${region.fontStyle};
                  text-decoration: ${region.textDecoration};
                  opacity: ${region.opacity || 1};
                  ${region.shadow?.blur > 0 ? `text-shadow: ${region.shadow.color} 0px 0px ${region.shadow.blur}px;` : ''}
                  ${region.outline?.width > 0 ? `-webkit-text-stroke: ${region.outline.width}px ${region.outline.color};` : ''}
                ">
                  ${region.userValue || region.label || ''}
                </div>
              `;
            } else if (['logo', 'photo', 'qr'].includes(region.type) && region.userValue) {
              return `
                <div class="region" style="
                  left: ${region.x}px;
                  top: ${region.y}px;
                  width: ${region.width}px;
                  height: ${region.height}px;
                  opacity: ${region.opacity || 1};
                ">
                  <img src="${region.userValue}" class="region-image" crossorigin="anonymous">
                </div>
              `;
            }
            return '';
          }).join('')}
        </div>
      </body>
      </html>
    `;
  }

  async cleanup() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}

export default new TemplateGenerator();