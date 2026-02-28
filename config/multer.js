//backend/config/multer.js - Updated with better limits and error handling
import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Ensure the upload directory exists
const uploadDir = 'uploads/templates/';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename with timestamp and random number
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const sanitizedOriginalName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    cb(null, file.fieldname + '-' + uniqueSuffix + '-' + sanitizedOriginalName);
  }
});

// Enhanced file filter with better validation
const fileFilter = (req, file, cb) => {
  console.log(`Processing file: ${file.originalname}, Size: ${file.size || 'unknown'}, Type: ${file.mimetype}`);

  const filetypes = /jpeg|jpg|png|webp/;
  const mimetype = filetypes.test(file.mimetype);
  const extname = filetypes.test(path.extname(file.originalname).toLowerCase());

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error(`Invalid file type for ${file.originalname}. Only JPEG, JPG, PNG, and WebP are allowed.`));
  }
};

// Updated upload configuration with better limits
const uploadConfig = {
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024,  // Increased to 10MB per file
    files: 50,                   // Maximum 50 files at once
    fieldSize: 100 * 1024 * 1024, // 100MB for field data
    fieldNameSize: 500,          // Field name size
    fields: 100                  // Number of non-file fields
  },
  fileFilter: fileFilter
};

// Create multer instance
const upload = multer(uploadConfig);

// Enhanced error handling middleware
export const handleMulterError = (error, req, res, next) => {
  console.error('Multer Error:', error);

  if (error instanceof multer.MulterError) {
    switch (error.code) {
      case 'LIMIT_FILE_SIZE':
        return res.status(413).json({
          status: 'error',
          message: 'File too large. Maximum size is 10MB per file.',
          code: 'FILE_TOO_LARGE',
          details: error.message
        });
      case 'LIMIT_FILE_COUNT':
        return res.status(413).json({
          status: 'error',
          message: 'Too many files. Maximum is 50 files per upload.',
          code: 'TOO_MANY_FILES',
          details: error.message
        });
      case 'LIMIT_UNEXPECTED_FILE':
        return res.status(400).json({
          status: 'error',
          message: 'Unexpected field name or too many files.',
          code: 'UNEXPECTED_FILE',
          details: error.message
        });
      case 'LIMIT_FIELD_VALUE':
        return res.status(413).json({
          status: 'error',
          message: 'Field value too large.',
          code: 'FIELD_TOO_LARGE',
          details: error.message
        });
      default:
        return res.status(400).json({
          status: 'error',
          message: 'Upload error occurred.',
          code: 'UPLOAD_ERROR',
          details: error.message
        });
    }
  }

  // Custom validation errors (from fileFilter)
  if (error.message.includes('Invalid file type')) {
    return res.status(400).json({
      status: 'error',
      message: error.message,
      code: 'INVALID_FILE_TYPE'
    });
  }

  next(error);
};

// Universal upload handler - supports both single and multiple files
export const templateUpload = upload.any(); // Accepts any field name and multiple files

// Alternative: More specific field handling
export const templateUploadSpecific = upload.fields([
  { name: 'templateImage', maxCount: 1 },     // For single file (editing)
  { name: 'templateImages', maxCount: 50 }    // For multiple files (bulk upload)
]);

// Single file upload for updates
export const templateUploadSingle = upload.single('templateImage');

// Debug middleware to log upload details
export const debugUpload = (req, res, next) => {
  console.log('Upload Debug Info:');
  console.log('Files received:', req.files ? req.files.length : 0);
  console.log('Body size:', JSON.stringify(req.body).length);
  console.log('Content-Type:', req.get('Content-Type'));
  console.log('Content-Length:', req.get('Content-Length'));

  if (req.files) {
    req.files.forEach((file, index) => {
      console.log(`File ${index + 1}:`, {
        fieldname: file.fieldname,
        originalname: file.originalname,
        filename: file.filename,
        size: file.size,
        mimetype: file.mimetype
      });
    });
  }

  next();
};