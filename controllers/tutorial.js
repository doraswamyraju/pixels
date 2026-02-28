import asyncHandler from 'express-async-handler';
import Tutorial from '../models/Tutorial.js';
import { tutorialVideoUpload } from '../config/tutorialMulter.js';

export const createTutorial = asyncHandler(async (req, res) => {
  const { title, description } = req.body;
  
  if (!req.file) {
    return res.status(400).json({ message: 'Video file is required' });
  }

  const tutorial = await Tutorial.create({
    title,
    description,
    videoUrl: `/uploads/tutorials/${req.file.filename}`
  });

  res.status(201).json(tutorial);
});

export const getTutorials = asyncHandler(async (req, res) => {
  const tutorials = await Tutorial.find({ isActive: true });
  res.json(tutorials);
});

// Admin-only controllers
export const getAllTutorials = asyncHandler(async (req, res) => {
  const tutorials = await Tutorial.find();
  res.json(tutorials);
});

export const updateTutorialStatus = asyncHandler(async (req, res) => {
  const tutorial = await Tutorial.findByIdAndUpdate(
    req.params.id,
    { isActive: req.body.isActive },
    { new: true }
  );
  res.json(tutorial);
});
