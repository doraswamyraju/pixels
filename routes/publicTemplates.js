//backend/routes/ publicTemplates.js
import express from 'express';
import { getTemplates, getTemplateById } from '../controllers/template.js';

const router = express.Router();

router.get('/', getTemplates); // List
router.get('/:id', getTemplateById); 

export default router;
