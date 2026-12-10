import { Router } from 'express';
import { automationController } from '../controllers/automation.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { automationSettingsSchema, emergencyStopSchema } from '../validators/schemas.js';

const router = Router();

router.use(requireAuth);

router.get('/settings', automationController.getSettings);
router.put('/settings', validateBody(automationSettingsSchema), automationController.updateSettings);
router.post('/enable', automationController.enable);
router.post('/disable', automationController.disable);
router.post('/emergency-stop', validateBody(emergencyStopSchema), automationController.emergencyStop);

export default router;
