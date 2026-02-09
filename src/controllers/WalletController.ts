import { Request, Response } from 'express';
import { WalletService } from '../services/WalletService';
import { BalanceResponse, TransactionResponse } from '../domain/entities';

export class WalletController {
  private walletService: WalletService;

  constructor() {
    this.walletService = new WalletService();
  }

  topup = async (req: Request, res: Response): Promise<void> => {
    const { account_id, amount, description } = req.body;
    const idempotencyKey = (req as any).idempotencyKey;

    const transaction = await this.walletService.topup({
      idempotencyKey,
      accountId: account_id,
      amount,
      description,
    });

    const response: TransactionResponse = {
      id: transaction.id,
      type: transaction.transaction_type,
      status: transaction.status,
      amount: Number(transaction.amount),
      description: transaction.description,
      created_at: transaction.created_at,
    };

    res.status(200).json(response);
  };

  bonus = async (req: Request, res: Response): Promise<void> => {
    const { account_id, amount, description } = req.body;
    const idempotencyKey = (req as any).idempotencyKey;

    const transaction = await this.walletService.bonus({
      idempotencyKey,
      accountId: account_id,
      amount,
      description,
    });

    const response: TransactionResponse = {
      id: transaction.id,
      type: transaction.transaction_type,
      status: transaction.status,
      amount: Number(transaction.amount),
      description: transaction.description,
      created_at: transaction.created_at,
    };

    res.status(200).json(response);
  };

  spend = async (req: Request, res: Response): Promise<void> => {
    const { account_id, amount, description } = req.body;
    const idempotencyKey = (req as any).idempotencyKey;

    const transaction = await this.walletService.spend({
      idempotencyKey,
      accountId: account_id,
      amount,
      description,
    });

    const response: TransactionResponse = {
      id: transaction.id,
      type: transaction.transaction_type,
      status: transaction.status,
      amount: Number(transaction.amount),
      description: transaction.description,
      created_at: transaction.created_at,
    };

    res.status(200).json(response);
  };

  getBalance = async (req: Request, res: Response): Promise<void> => {
    const { accountId } = req.params;

    const balance = await this.walletService.getBalance(accountId);

    const response: BalanceResponse = {
      account_id: balance.account_id,
      balance: Number(balance.balance),
      version: balance.version,
    };

    res.status(200).json(response);
  };

  getTransactions = async (req: Request, res: Response): Promise<void> => {
    const { accountId } = req.params;
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const history = await this.walletService.getTransactionHistory(accountId, limit, offset);

    const response = {
      account_id: accountId,
      transactions: history.map((item) => ({
        id: item.transaction.id,
        type: item.transaction.transaction_type,
        status: item.transaction.status,
        amount: Number(item.transaction.amount),
        description: item.transaction.description,
        entry_type: item.entry.entry_type,
        entry_amount: Number(item.entry.amount),
        created_at: item.transaction.created_at,
      })),
    };

    res.status(200).json(response);
  };
}
