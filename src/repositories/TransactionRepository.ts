import { PoolClient } from 'pg';
import { Transaction, LedgerEntry } from '../domain/entities';
import { TransactionType, TransactionStatus, EntryType } from '../domain/enums';

export interface CreateTransactionInput {
  idempotencyKey: string;
  transactionType: TransactionType;
  amount: bigint;
  description?: string;
  metadata?: Record<string, any>;
}

export interface CreateLedgerEntryInput {
  transactionId: string;
  accountId: string;
  entryType: EntryType;
  amount: bigint;
}

export class TransactionRepository {
  async findByIdempotencyKey(
    client: PoolClient,
    idempotencyKey: string
  ): Promise<Transaction | null> {
    const result = await client.query<Transaction>(
      'SELECT * FROM transactions WHERE idempotency_key = $1',
      [idempotencyKey]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      ...row,
      amount: BigInt(row.amount),
    };
  }

  async create(
    client: PoolClient,
    input: CreateTransactionInput
  ): Promise<Transaction> {
    const result = await client.query<Transaction>(
      `INSERT INTO transactions 
       (idempotency_key, transaction_type, status, amount, description, metadata)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        input.idempotencyKey,
        input.transactionType,
        TransactionStatus.PENDING,
        input.amount.toString(),
        input.description || null,
        input.metadata ? JSON.stringify(input.metadata) : null,
      ]
    );

    const row = result.rows[0];
    return {
      ...row,
      amount: BigInt(row.amount),
    };
  }

  async updateStatus(
    client: PoolClient,
    transactionId: string,
    status: TransactionStatus
  ): Promise<void> {
    await client.query(
      'UPDATE transactions SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [status, transactionId]
    );
  }

  async createLedgerEntry(
    client: PoolClient,
    input: CreateLedgerEntryInput
  ): Promise<LedgerEntry> {
    const result = await client.query<LedgerEntry>(
      `INSERT INTO ledger_entries 
       (transaction_id, account_id, entry_type, amount)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [
        input.transactionId,
        input.accountId,
        input.entryType,
        input.amount.toString(),
      ]
    );

    const row = result.rows[0];
    return {
      ...row,
      amount: BigInt(row.amount),
    };
  }

  async getLedgerEntriesByTransaction(
    client: PoolClient,
    transactionId: string
  ): Promise<LedgerEntry[]> {
    const result = await client.query<LedgerEntry>(
      'SELECT * FROM ledger_entries WHERE transaction_id = $1 ORDER BY created_at',
      [transactionId]
    );

    return result.rows.map((row: LedgerEntry) => {
      const r = row as unknown as { amount: string };
      return { ...row, amount: BigInt(r.amount) };
    });
  }

  async getLedgerEntriesByAccount(
    client: PoolClient,
    accountId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<Array<{ entry: LedgerEntry; transaction: Transaction }>> {
    const result = await client.query(
      `SELECT 
        le.*,
        t.id as t_id,
        t.idempotency_key as t_idempotency_key,
        t.transaction_type as t_transaction_type,
        t.status as t_status,
        t.amount as t_amount,
        t.description as t_description,
        t.metadata as t_metadata,
        t.created_at as t_created_at,
        t.updated_at as t_updated_at
       FROM ledger_entries le
       JOIN transactions t ON le.transaction_id = t.id
       WHERE le.account_id = $1
       ORDER BY le.created_at DESC
       LIMIT $2 OFFSET $3`,
      [accountId, limit, offset]
    );

    type Row = {
      id: string; transaction_id: string; account_id: string; entry_type: EntryType;
      amount: string; created_at: Date;
      t_id: string; t_idempotency_key: string; t_transaction_type: TransactionType;
      t_status: TransactionStatus; t_amount: string; t_description: string | null;
      t_metadata: unknown; t_created_at: Date; t_updated_at: Date;
    };
    return result.rows.map((row: Row) => ({
      entry: {
        id: row.id,
        transaction_id: row.transaction_id,
        account_id: row.account_id,
        entry_type: row.entry_type,
        amount: BigInt(row.amount),
        created_at: row.created_at,
      },
      transaction: {
        id: row.t_id,
        idempotency_key: row.t_idempotency_key,
        transaction_type: row.t_transaction_type,
        status: row.t_status,
        amount: BigInt(row.t_amount),
        description: row.t_description ?? undefined,
        metadata: row.t_metadata ?? undefined,
        created_at: row.t_created_at,
        updated_at: row.t_updated_at,
      },
    }));
  }

  async verifyDoubleEntry(client: PoolClient, transactionId: string): Promise<boolean> {
    const result = await client.query<{ net_sum: string }>(
      `SELECT SUM(CASE WHEN entry_type = 'CREDIT' THEN amount ELSE -amount END) as net_sum
       FROM ledger_entries
       WHERE transaction_id = $1`,
      [transactionId]
    );

    const netSum = BigInt(result.rows[0].net_sum || '0');
    return netSum === BigInt(0);
  }
}
