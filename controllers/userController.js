// backend/controllers/userController.js - FIXED VERSION
import User from '../models/User.js';
import asyncHandler from 'express-async-handler';

/**
 * @desc Get user data for DVC by company name or username
 * @route GET /api/users/dvc/:identifier
 * @access Public
 */
export const getUserForDVC = asyncHandler(async (req, res) => {
  const { identifier } = req.params;

  try {
    // Try to find user by company name first, then by full name, then by username
    let user = await User.findOne({
      $or: [
        { companyName: { $regex: new RegExp(identifier.replace(/-/g, ' '), 'i') } },
        { fullName: { $regex: new RegExp(identifier.replace(/-/g, ' '), 'i') } },
        { username: identifier }
      ]
    }).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    console.error('Error fetching user for DVC:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
});

/**
 * @desc Get website data by company name OR full name
 * @route GET /api/users/website/:identifier
 * @access Public
 */
export const getWebsiteByCompanyName = asyncHandler(async (req, res) => {
  const { companyName } = req.params;

  console.log('🔍 Looking for website with identifier:', companyName);

  try {
    // Enhanced search: try multiple variations of both company name AND full name
    const searchPatterns = [
      companyName,
      companyName.replace(/-/g, ' '),
      companyName.replace(/_/g, ' '),
      decodeURIComponent(companyName.replace(/-/g, ' ')),
      decodeURIComponent(companyName.replace(/_/g, ' '))
    ];

    console.log('🔍 Search patterns:', searchPatterns);

    // FIXED: Search both companyName AND fullName fields
    let user = null;
    for (const pattern of searchPatterns) {
      user = await User.findOne({
        $or: [
          { companyName: { $regex: new RegExp(pattern, 'i') } },
          { fullName: { $regex: new RegExp(pattern, 'i') } }
        ]
      }).select('-password');

      if (user) {
        console.log('✅ Found user by pattern:', pattern);
        console.log('✅ User company name:', user.companyName || 'Not set');
        console.log('✅ User full name:', user.fullName);
        break;
      }
    }

    if (!user) {
      console.log('❌ No user found for any pattern');
      return res.status(404).json({
        success: false,
        message: 'Website not found for this identifier',
        searchedFor: companyName,
        searchPatterns: searchPatterns
      });
    }

    // Check if user has any active website
    const hasActiveWebsite = user.websiteDesigns &&
      Object.values(user.websiteDesigns).some(design => design && design.isActive);

    if (!hasActiveWebsite) {
      console.log('❌ No active website found for user:', user.companyName || user.fullName);
      return res.status(404).json({
        success: false,
        message: 'No active website found for this user',
        userName: user.companyName || user.fullName
      });
    }

    // Find the active website design
    let activeWebsiteData = null;
    if (user.websiteDesigns) {
      for (const [designKey, designData] of Object.entries(user.websiteDesigns)) {
        if (designData && designData.isActive) {
          activeWebsiteData = designData;
          console.log('✅ Found active website design:', designKey);
          break;
        }
      }
    }

    if (!activeWebsiteData) {
      console.log('❌ No active website data found for user:', user.companyName || user.fullName);
      return res.status(404).json({
        success: false,
        message: 'No active website data found',
        userName: user.companyName || user.fullName
      });
    }

    console.log('✅ Returning website data for:', user.companyName || user.fullName);

    // Return website data and user profile
    res.status(200).json({
      success: true,
      data: {
        websiteData: activeWebsiteData,
        userProfile: {
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          companyName: user.companyName || user.fullName, // Use fullName as fallback
          companyAddress: user.companyAddress,
          companyLogo: user.companyLogo,
          whatsapp: user.whatsapp,
          facebook: user.facebook,
          x: user.x,
          instagram: user.instagram,
          linkedin: user.linkedin,
          youtube: user.youtube,
          telegram: user.telegram,
          googleplus: user.googleplus,
          pinterest: user.pinterest
        }
      }
    });
  } catch (error) {
    console.error('❌ Error fetching website data:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
});

/**
 * @desc Get all users (Admin only)
 * @route GET /api/admin/users
 * @access Private/Admin
 */
export const getAllUsers = asyncHandler(async (req, res) => {
  const users = await User.find({}).select('-password');
  res.status(200).json({
    status: 'success',
    results: users.length,
    data: users
  });
});

/**
 * @desc Get single user by ID (Admin only)
 * @route GET /api/admin/users/:id
 * @access Private/Admin
 */
export const getUserById = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');

  if (!user) {
    return res.status(404).json({
      status: 'fail',
      message: 'User not found'
    });
  }

  res.status(200).json({
    status: 'success',
    data: user
  });
});

/**
 * @desc Update user by ID (Admin only)
 * @route PUT /api/admin/users/:id
 * @access Private/Admin
 */
export const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  ).select('-password');

  if (!user) {
    return res.status(404).json({
      status: 'fail',
      message: 'User not found'
    });
  }

  res.status(200).json({
    status: 'success',
    data: user
  });
});

/**
 * @desc Delete user by ID (Admin only)
 * @route DELETE /api/admin/users/:id
 * @access Private/Admin
 */
export const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndDelete(req.params.id);

  if (!user) {
    return res.status(404).json({
      status: 'fail',
      message: 'User not found'
    });
  }

  res.status(204).json({
    status: 'success',
    data: null
  });
});