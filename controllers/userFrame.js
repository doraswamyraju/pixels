import asyncHandler from 'express-async-handler';
import UserFrame from '../models/UserFrame.js';
import Frame from '../models/Frame.js';

export const createOrUpdateUserFrame = asyncHandler(async (req, res) => {
  console.log('createOrUpdateUserFrame called');
  console.log('User ID:', req.user.id);
  console.log('Request Body:', req.body);

  const { originalFrameId, name, imageUrl, regions } = req.body;
  const userId = req.user.id;

  // Validate request body
  if (!originalFrameId || !name || !imageUrl || !regions) {
    console.error('Missing required fields');
    return res.status(400).json({
      status: 'error',
      message: 'Missing required fields in request body'
    });
  }

  try {
    console.log('Checking original frame exists:', originalFrameId);
    const originalFrame = await Frame.findById(originalFrameId);
    
    if (!originalFrame) {
      console.warn('Original frame not found:', originalFrameId);
      return res.status(404).json({ 
        status: 'error',
        message: 'Original frame not found' 
      });
    }

    console.log('Searching for existing user frame...');
    let userFrame = await UserFrame.findOne({ userId, originalFrameId });

    if (userFrame) {
      console.log('Updating existing user frame:', userFrame._id);
      userFrame.name = name;
      userFrame.imageUrl = imageUrl;
      userFrame.regions = regions;
      await userFrame.save();
    } else {
      console.log('Creating new user frame');
      userFrame = await UserFrame.create({
        userId,
        originalFrameId,
        name,
        imageUrl,
        regions
      });
    }

    console.log('Operation successful. Returning:', userFrame);
    res.status(200).json({
      status: 'success',
      data: userFrame
    });
  } catch (error) {
    console.error('Database error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Database operation failed',
      error: error.message
    });
  }
});

export const getUserFrames = asyncHandler(async (req, res) => {
  try {
    const userId = req.user.id;
    const { originalFrameId } = req.query;
    
    let query = { userId };
    if (originalFrameId) {
      query.originalFrameId = originalFrameId;
    }
    
    // Populate the originalFrameId as a Frame document
    const userFrames = await UserFrame.find(query)
      .populate({
        path: 'originalFrameId',
        model: 'Frame'
      });

    res.status(200).json({ 
      status: 'success', 
      data: userFrames 
    });
  } catch (error) {
    console.error('User frames query error:', error);
    res.status(500).json({
      status: 'error',
      message: 'Failed to fetch user frames',
      error: error.message
    });
  }
});
