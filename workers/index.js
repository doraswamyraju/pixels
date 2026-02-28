// backend/workers/index.js - COMPLETE WORKER SETUP
import { socialMediaQueue, analyticsQueue } from '../config/queue.js';
import { processPost, retryFailedPost, processBulkPosts } from './socialMediaWorker.js';
import { syncAnalytics, syncAccountAnalytics } from './analyticsWorker.js';

console.log('🔄 Initializing queue workers...');

// Social Media Queue Workers
socialMediaQueue.process('process-post', 5, async (job) => {
  return await processPost(job);
});

socialMediaQueue.process('retry-post', 2, async (job) => {
  return await retryFailedPost(job);
});

socialMediaQueue.process('bulk-posts', 1, async (job) => {
  return await processBulkPosts(job);
});

// Analytics Queue Workers
analyticsQueue.process('sync-analytics', 3, async (job) => {
  return await syncAnalytics(job);
});

analyticsQueue.process('sync-account-analytics', 1, async (job) => {
  return await syncAccountAnalytics(job);
});

// Queue health monitoring
socialMediaQueue.on('error', (error) => {
  console.error('❌ Social Media Queue Error:', error);
});

analyticsQueue.on('error', (error) => {
  console.error('❌ Analytics Queue Error:', error);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('🔄 Shutting down workers...');
  await socialMediaQueue.close();
  await analyticsQueue.close();
  console.log('✅ Workers shut down gracefully');
});

console.log('🚀 Queue workers initialized');