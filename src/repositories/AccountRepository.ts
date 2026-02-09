import { PoolClient } from 'pg';
import { Account, Balance } from '../domain/entities';
import { AccountType } from '../domain/enums';

export class AccountRepository {
  async findById(client: PoolClient, accountId: string): Promise<Account | null> {
    const result = await client.query<Account>(
      'SELECT * FROM accounts WHERE id = $1',
      [accountId]
    );
    return result.rows[0] || null;
  }

  async findSystemAccount(
    client: PoolClient,
    ownerName: string,
    assetTypeId: string
  ): Promise<Account | null> {
    const result = await client.query<Account>(
      'SELECT * FROM accounts WHERE account_type = $1 AND owner_name = $2 AND asset_type_id = $3',
      [AccountType.SYSTEM, ownerName, assetTypeId]
    );
    return result.rows[0] || null;
  }

  async getBalance(client: PoolClient, accountId: string): Promise<Balance | null> {
    const result = await client.query<Balance>(
      'SELECT * FROM balances WHERE account_id = $1',
      [accountId]
    );
    
    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      ...row,
      balance: BigInt(row.balance),
    };
  }

  /** Locks balance rows in account_id order to avoid deadlocks. */
  async lockBalancesForUpdate(
    client: PoolClient,
    accountIds: string[]
  ): Promise<Map<string, Balance>> {
    if (accountIds.length === 0) {
      return new Map();
    }

    const sortedIds = [...accountIds].sort();
    const placeholders = sortedIds.map((_, i) => `$${i + 1}`).join(',');
    const result = await client.query<Balance>(
      `SELECT * FROM balances WHERE account_id IN (${placeholders}) FOR UPDATE`,
      sortedIds
    );

    const balanceMap = new Map<string, Balance>();
    for (const row of result.rows) {
      balanceMap.set(row.account_id, {
        ...row,
        balance: BigInt(row.balance),
      });
    }

    return balanceMap;
  }

  async updateBalance(
    client: PoolClient,
    accountId: string,
    deltaAmount: bigint
  ): Promise<void> {
    const result = await client.query(
      `UPDATE balances 
       SET balance = balance + $1, 
           version = version + 1,
           updated_at = CURRENT_TIMESTAMP
       WHERE account_id = $2`,
      [deltaAmount.toString(), accountId]
    );

    if (result.rowCount === 0) {
      throw new Error(`Balance not found for account ${accountId}`);
    }
  }

  async createBalance(client: PoolClient, accountId: string): Promise<void> {
    await client.query(
      'INSERT INTO balances (account_id, balance, version) VALUES ($1, 0, 0)',
      [accountId]
    );
  }

  async verifyBalance(client: PoolClient, accountId: string): Promise<bigint> {
    const result = await client.query<{ difference: string }>(
      `SELECT b.balance - calculate_balance(a.id) as difference
       FROM accounts a
       JOIN balances b ON a.id = b.account_id
       WHERE a.id = $1`,
      [accountId]
    );

    if (result.rows.length === 0) {
      throw new Error(`Account or balance not found: ${accountId}`);
    }

    return BigInt(result.rows[0].difference);
  }
}
