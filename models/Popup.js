// backend/models/Popup.js
import mongoose from 'mongoose';

const popupSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Popup title is required'],
    trim: true,
  },
  imageUrl: {
    type: String,
    required: [true, 'Popup image URL is required'],
  },
  linkUrl: {
    type: String,
    trim: true,
    default: '',
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  // Delay in milliseconds before the popup appears on the frontend
  displayDelay: {
    type: Number,
    required: [true, 'Display delay in milliseconds is required'],
    min: 0,
    default: 10000, // Default to 10 seconds
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: Date,
});

// Middleware to update `updatedAt` field on save
popupSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

const Popup = mongoose.model('Popup', popupSchema);

export default Popup;