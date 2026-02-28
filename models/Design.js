//backend/models/Design.js
import mongoose from 'mongoose';

const designSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  imageUrl: {
    type: String,
    required: true
  },
  templateId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Template'
  },
  frameId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Frame'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('Design', designSchema);
