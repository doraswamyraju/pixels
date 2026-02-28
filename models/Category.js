//backend/models/Category.js
import mongoose from 'mongoose';
import slugify from 'slugify';

const categorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Category name is required'],
    unique: true,
    trim: true
  },
  type: {
    type: String,
    enum: ['business', 'general'],
    required: [true, 'Category type is required']
  },
  slug: String,
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: Date
});

// Generate slug before saving
categorySchema.pre('save', function(next) {
  this.slug = slugify(this.name, { lower: true, strict: true });
  next();
});

export default mongoose.model('Category', categorySchema);
