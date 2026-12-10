import { Router } from 'express';
import { messagingController } from '../controllers/messaging.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  messagingConnectSchema,
  messagingTestSchema,
  mockIncomingSchema
} from '../validators/schemas.js';

const router = Router();

router.post('/webhook', messagingController.receiveAuthorizedWebhook);
router.get('/facebook-page/webhook', messagingController.verifyFacebookPageWebhook);
router.post('/facebook-page/webhook', messagingController.receiveFacebookPageWebhook);

router.use(requireAuth);

router.get('/status', messagingController.status);
router.post('/connect', validateBody(messagingConnectSchema), messagingController.connect);
router.post('/disconnect', messagingController.disconnect);
router.post('/test', validateBody(messagingTestSchema), messagingController.test);
router.get('/diagnostics', messagingController.diagnostics);
router.post('/mock/incoming', validateBody(mockIncomingSchema), messagingController.injectMockEvent);

export default router;
