//backend/controllers/design.js
import Design from '../models/Design.js';
import asyncHandler from 'express-async-handler';


export const createDesign = asyncHandler(async (req, res) => {
  const design = await Design.create({
    userId: req.user.id,
    imageUrl: `/uploads/designs/${req.file.filename}`,
    templateId: req.body.templateId,
    frameId: req.body.frameId
  });
  res.status(201).json({ status: 'success', data: design });
});

export const getMyDesigns = asyncHandler(async (req, res) => {
  const designs = await Design.find({ userId: req.user.id })
    .populate('templateId frameId')
    .sort('-createdAt');
  res.status(200).json({ status: 'success', data: designs });
});

export const deleteDesign = asyncHandler(async (req, res) => {
  const design = await Design.findById(req.params.id);

  if (!design) {
    res.status(404);
    throw new Error('Design not found');
  }

  // Optional: Check that the user owns the design
  if (design.userId.toString() !== req.user.id) {
    res.status(401);
    throw new Error('Not authorized to delete this design');
  }

  await design.deleteOne();
  res.status(200).json({ message: 'Design deleted successfully' });
});
