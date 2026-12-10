import { Router } from 'express';
import { conversationsController } from '../controllers/conversations.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', conversationsController.list);
router.get('/:id', conversationsController.getById);
router.get('/:id/messages', conversationsController.getMessages);
router.delete('/:id', conversationsController.remove);

export default router;
