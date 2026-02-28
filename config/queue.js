// backend/config/queue.js - ENHANCED QUEUE CONFIG
import Queue from 'bull';
import { createBullBoard } from '@bull-board/api';
import { BullAdapter } from '@bull-board/api/bullAdapter.js';
import { ExpressAdapter } from '@bull-board/express';

// Create queues
export const socialMediaQueue = new Queue('social media posts', {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
    // Add connection retry and error handling
    retryDelayOnFailure: 1000,
    maxRetriesPerRequest: 3
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000
    },
    removeOnComplete: 100,
    removeOnFail: 50
  }
});

export const analyticsQueue = new Queue('analytics sync', {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
    retryDelayOnFailure: 1000,
    maxRetriesPerRequest: 3
  },
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: 'fixed',
      delay: 10000
    },
    removeOnComplete: 200,
    removeOnFail: 100
  }
});

// Create Bull Board for monitoring
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');

const { addQueue } = createBullBoard({
  queues: [
    new BullAdapter(socialMediaQueue),
    new BullAdapter(analyticsQueue)
  ],
  serverAdapter: serverAdapter
});

// Queue event logging
socialMediaQueue.on('completed', (job, result) => {
  console.log(`✅ Social media job ${job.id} completed:`, result);
});

socialMediaQueue.on('failed', (job, err) => {
  console.log(`❌ Social media job ${job.id} failed:`, err.message);
});

analyticsQueue.on('completed', (job, result) => {
  console.log(`📊 Analytics job ${job.id} completed`);
});

analyticsQueue.on('failed', (job, err) => {
  console.log(`❌ Analytics job ${job.id} failed:`, err.message);
});

export { serverAdapter };