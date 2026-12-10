import { Router } from 'express';
import { aiController } from '../controllers/ai.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { aiGenerateSchema, aiSettingsSchema, aiTestSchema } from '../validators/schemas.js';

const router = Router();

router.use(requireAuth);

router.get('/models', aiController.listModels);
router.post('/generate', validateBody(aiGenerateSchema), aiController.generate);
router.post('/test', validateBody(aiTestSchema), aiController.testConnection);
router.get('/settings', aiController.getSettings);
router.put('/settings', validateBody(aiSettingsSchema), aiController.updateSettings);

export default router;
