import { Router } from 'express';
import { logsController } from '../controllers/logs.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', logsController.list);
router.get('/:id', logsController.getById);

export default router;
