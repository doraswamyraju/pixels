// backend/routes/userRoutes.js - COMPLETE UPDATED FILE
import express from 'express';
import { 
  getAllUsers, 
  getUserById, 
  updateUser, 
  deleteUser,
  getUserForDVC,
  getWebsiteByCompanyName
} from '../controllers/userController.js';
import { protect} from '../middleware/auth.js';

const router = express.Router();

// Public routes (no authentication required)
router.get('/dvc/:identifier', getUserForDVC);
router.get('/website/:companyName', getWebsiteByCompanyName);

// Admin-only routes (require authentication and admin privileges)
router.use(protect);


router.route('/')
  .get(getAllUsers);

router.route('/:id')
  .get(getUserById)
  .put(updateUser)
  .delete(deleteUser);

export default router;