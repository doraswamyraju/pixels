// models/Template.js
import mongoose from 'mongoose';

const templateSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Title is required'],
    trim: true
  },
  imageUrl: {
    type: String,
    required: [true, 'Image URL is required']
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
  categoryType: {
    type: String,
    enum: ['business', 'general'],
    required: [true, 'Category type is required']
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: [true, 'Category ID is required']
  },
  isPremium: {
    type: Boolean,
    default: false
  },
  // NEW FIELD: Date for when the template should be displayed/featured
  displayDate: {
    type: Date,
    required: false // Make it optional if not all templates will have a specific date
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: Date
});

templateSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

export default mongoose.model('Template', templateSchema);