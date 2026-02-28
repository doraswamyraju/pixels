// backend/services/errorLogger.js
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class ErrorLogger {
  constructor() {
    this.logDir = path.join(__dirname, '../logs');
    this.ensureLogDir();
  }

  async ensureLogDir() {
    try {
      await fs.mkdir(this.logDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create logs directory:', error);
    }
  }

  async logError(type, error, context = {}) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      type,
      error: {
        message: error.message,
        stack: error.stack,
        name: error.name
      },
      context
    };

    const logFile = path.join(this.logDir, `${type}-${new Date().toISOString().split('T')[0]}.log`);

    try {
      await fs.appendFile(logFile, JSON.stringify(logEntry) + '\n');
    } catch (writeError) {
      console.error('Failed to write error log:', writeError);
    }

    // Also log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error(`[${type.toUpperCase()}] ${timestamp}:`, error.message);
      if (Object.keys(context).length > 0) {
        console.error('Context:', context);
      }
    }
  }

  async logSocialMediaError(platform, action, error, userId = null, postId = null) {
    await this.logError('social-media', error, {
      platform,
      action,
      userId,
      postId
    });
  }

  async logTemplateGenerationError(error, templateData = null, userId = null) {
    await this.logError('template-generation', error, {
      templateData,
      userId
    });
  }

  async logAnalyticsError(platform, error, postId = null, userId = null) {
    await this.logError('analytics', error, {
      platform,
      postId,
      userId
    });
  }
}

export default new ErrorLogger();