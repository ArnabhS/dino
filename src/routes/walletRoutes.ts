import { Router } from 'express';
import { WalletController } from '../controllers/WalletController';
import {
  validateBody,
  requireIdempotencyKey,
  topupSchema,
  bonusSchema,
  spendSchema,
} from '../middleware/validation';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();
const walletController = new WalletController();

router.post(
  '/topup',
  requireIdempotencyKey,
  validateBody(topupSchema),
  asyncHandler(walletController.topup)
);

router.post(
  '/bonus',
  requireIdempotencyKey,
  validateBody(bonusSchema),
  asyncHandler(walletController.bonus)
);

router.post(
  '/spend',
  requireIdempotencyKey,
  validateBody(spendSchema),
  asyncHandler(walletController.spend)
);

router.get(
  '/:accountId/balance',
  asyncHandler(walletController.getBalance)
);

router.get(
  '/:accountId/transactions',
  asyncHandler(walletController.getTransactions)
);

export default router;
