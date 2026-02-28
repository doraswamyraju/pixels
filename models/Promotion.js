// models/Promotion.js
import mongoose from 'mongoose';

const promotionSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Promotion title is required'],
    trim: true,
  },
  description: {
    type: String,
    trim: true,
    default: '',
  },
  imageUrl: {
    type: String,
    required: [true, 'Promotion image URL is required'],
  },
  linkUrl: {
    type: String,
    trim: true,
    default: '#', // Default to a hash if no specific link
  },
  isActive: {
    type: Boolean,
    default: true, // Determines if the promotion is currently displayed
  },
  startDate: {
    type: Date,
    required: false, // Optional: if you want time-bound promotions
  },
  endDate: {
    type: Date,
    required: false, // Optional: if you want time-bound promotions
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: Date,
});

// Update `updatedAt` on save
promotionSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

export default mongoose.model('Promotion', promotionSchema);