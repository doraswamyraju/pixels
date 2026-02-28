import mongoose from 'mongoose';

const userFrameSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  originalFrameId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Frame',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  imageUrl: {
    type: String,
    required: true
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
    label: String,
    userValue: String,
    fontSize: Number,
    color: String,
    fontFamily: String,
    textAlign: String,
    // New properties added below
    opacity: {
      type: Number,
      min: 0,
      max: 1
    },
    hue: {
      type: Number,
      min: 0,
      max: 360
    },
    cropEffect: {
      type: String,
      enum: ['none', 'circle', 'square'], // Add other effects as needed
      default: 'none'
    },
    isLocked: {
      type: Boolean,
      default: false
    },
    fontWeight: {
      type: String,
      default: 'normal'
    },
    fontStyle: {
      type: String,
      default: 'normal'
    },
    textDecoration: {
      type: String,
      default: 'none'
    },
    autoFitText: {
      type: Boolean,
      default: true // Assuming default is true as per frontend
    },
    outline: {
      width: { type: Number, default: 0 },
      color: { type: String, default: '#000000' }
    },
    shadow: {
      blur: { type: Number, default: 0 },
      opacity: { type: Number, default: 0, min: 0, max: 1 },
      color: { type: String, default: '#000000' }
    }
  }],
  createdAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('UserFrame', userFrameSchema);
