//backend/models/Frame.js
import mongoose from 'mongoose';

const frameSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Frame name is required'],
    trim: true
  },
  imageUrl: {
    type: String,
    required: true
  },
  originalWidth: {
    type: Number,
    required: [true, 'Original width is required'],
    min: 1
  },
  originalHeight: {
    type: Number,
    required: [true, 'Original height is required'],
    min: 1
  },
  regions: [{
    type: {
      type: String,
      enum: ['photo', 'logo', 'text', 'qr'],
      required: true
    },
    x: Number,
    y: Number,
    width: Number,
    height: Number,
    label: String
  }],
  tags: [String],
  // NEW FIELD: categoryType
  categoryType: {
    type: String,
    enum: ['personal', 'business', 'both'], // Added 'both' for flexibility
    default: 'both', // Default to 'both' if not specified
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, { versionKey: false });

export default mongoose.model('Frame', frameSchema);