import { PoolClient } from 'pg';
import { withTransaction } from '../config/database';
import { AccountRepository } from '../repositories/AccountRepository';
import { TransactionRepository } from '../repositories/TransactionRepository';
import {
  TransactionType,
  TransactionStatus,
  EntryType,
  SYSTEM_ACCOUNTS,
} from '../domain/enums';
import { Transaction, Balance } from '../domain/entities';

export interface WalletOperationInput {
  idempotencyKey: string;
  accountId: string;
  amount: number;
  description?: string;
}

export class WalletService {
  private accountRepo: AccountRepository;
  private transactionRepo: TransactionRepository;

  constructor() {
    this.accountRepo = new AccountRepository();
    this.transactionRepo = new TransactionRepository();
  }

  async topup(input: WalletOperationInput): Promise<Transaction> {
    return withTransaction(async (client) => {
      const existing = await this.transactionRepo.findByIdempotencyKey(
        client,
        input.idempotencyKey
      );
      if (existing) {
        return existing;
      }

      const amount = BigInt(Math.floor(input.amount));
      if (amount <= 0) {
        throw new Error('Amount must be positive');
      }

      const userAccount = await this.accountRepo.findById(client, input.accountId);
      if (!userAccount) {
        throw new Error(`Account not found: ${input.accountId}`);
      }

      const treasuryAccount = await this.accountRepo.findSystemAccount(
        client,
        SYSTEM_ACCOUNTS.TREASURY,
        userAccount.asset_type_id
      );
      if (!treasuryAccount) {
        throw new Error('Treasury account not found');
      }

      return this.executeDoubleEntry(
        client,
        {
          idempotencyKey: input.idempotencyKey,
          transactionType: TransactionType.TOPUP,
          debitAccountId: treasuryAccount.id,
          creditAccountId: userAccount.id,
          amount,
          description: input.description || 'Wallet topup',
        }
      );
    });
  }

  async bonus(input: WalletOperationInput): Promise<Transaction> {
    return withTransaction(async (client) => {
      const existing = await this.transactionRepo.findByIdempotencyKey(
        client,
        input.idempotencyKey
      );
      if (existing) {
        return existing;
      }

      const amount = BigInt(Math.floor(input.amount));
      if (amount <= 0) {
        throw new Error('Amount must be positive');
      }

      const userAccount = await this.accountRepo.findById(client, input.accountId);
      if (!userAccount) {
        throw new Error(`Account not found: ${input.accountId}`);
      }

      const treasuryAccount = await this.accountRepo.findSystemAccount(
        client,
        SYSTEM_ACCOUNTS.TREASURY,
        userAccount.asset_type_id
      );
      if (!treasuryAccount) {
        throw new Error('Treasury account not found');
      }

      return this.executeDoubleEntry(
        client,
        {
          idempotencyKey: input.idempotencyKey,
          transactionType: TransactionType.BONUS,
          debitAccountId: treasuryAccount.id,
          creditAccountId: userAccount.id,
          amount,
          description: input.description || 'Bonus credits',
        }
      );
    });
  }

  async spend(input: WalletOperationInput): Promise<Transaction> {
    return withTransaction(async (client) => {
      const existing = await this.transactionRepo.findByIdempotencyKey(
        client,
        input.idempotencyKey
      );
      if (existing) {
        return existing;
      }

      const amount = BigInt(Math.floor(input.amount));
      if (amount <= 0) {
        throw new Error('Amount must be positive');
      }

      const userAccount = await this.accountRepo.findById(client, input.accountId);
      if (!userAccount) {
        throw new Error(`Account not found: ${input.accountId}`);
      }

      const revenueAccount = await this.accountRepo.findSystemAccount(
        client,
        SYSTEM_ACCOUNTS.REVENUE,
        userAccount.asset_type_id
      );
      if (!revenueAccount) {
        throw new Error('Revenue account not found');
      }

      return this.executeDoubleEntry(
        client,
        {
          idempotencyKey: input.idempotencyKey,
          transactionType: TransactionType.SPEND,
          debitAccountId: userAccount.id,
          creditAccountId: revenueAccount.id,
          amount,
          description: input.description || 'In-app purchase',
        }
      );
    });
  }

  async getBalance(accountId: string): Promise<Balance> {
    return withTransaction(async (client) => {
      const balance = await this.accountRepo.getBalance(client, accountId);
      if (!balance) {
        throw new Error(`Balance not found for account: ${accountId}`);
      }
      return balance;
    });
  }

  async getTransactionHistory(
    accountId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<Array<{ entry: any; transaction: Transaction }>> {
    return withTransaction(async (client) => {
      return this.transactionRepo.getLedgerEntriesByAccount(client, accountId, limit, offset);
    });
  }

  /** Lock in account_id order, then debit/credit + ledger entries. */
  private async executeDoubleEntry(
    client: PoolClient,
    params: {
      idempotencyKey: string;
      transactionType: TransactionType;
      debitAccountId: string;
      creditAccountId: string;
      amount: bigint;
      description: string;
    }
  ): Promise<Transaction> {
    const { idempotencyKey, transactionType, debitAccountId, creditAccountId, amount, description } = params;

    const accountIds = [debitAccountId, creditAccountId];
    const balanceMap = await this.accountRepo.lockBalancesForUpdate(client, accountIds);

    const debitBalance = balanceMap.get(debitAccountId);
    const creditBalance = balanceMap.get(creditAccountId);

    if (!debitBalance) {
      throw new Error(`Balance not found for debit account: ${debitAccountId}`);
    }
    if (!creditBalance) {
      throw new Error(`Balance not found for credit account: ${creditAccountId}`);
    }

    const debitAccount = await this.accountRepo.findById(client, debitAccountId);
    if (debitAccount && debitAccount.account_type === 'USER' && debitBalance.balance < amount) {
      throw new Error('Insufficient funds');
    }

    const transaction = await this.transactionRepo.create(client, {
      idempotencyKey,
      transactionType,
      amount,
      description,
    });

    await this.transactionRepo.createLedgerEntry(client, {
      transactionId: transaction.id,
      accountId: debitAccountId,
      entryType: EntryType.DEBIT,
      amount,
    });

    await this.transactionRepo.createLedgerEntry(client, {
      transactionId: transaction.id,
      accountId: creditAccountId,
      entryType: EntryType.CREDIT,
      amount,
    });

    await this.accountRepo.updateBalance(client, debitAccountId, -amount);
    await this.accountRepo.updateBalance(client, creditAccountId, amount);

    await this.transactionRepo.updateStatus(client, transaction.id, TransactionStatus.COMPLETED);
    transaction.status = TransactionStatus.COMPLETED;

    return transaction;
  }
}
