import { AccountType, TransactionType, TransactionStatus, EntryType } from './enums';

export interface AssetType {
  id: string;
  code: string;
  name: string;
  created_at: Date;
  updated_at: Date;
}

export interface Account {
  id: string;
  account_type: AccountType;
  owner_name: string;
  asset_type_id: string;
  created_at: Date;
  updated_at: Date;
}

export interface Transaction {
  id: string;
  idempotency_key: string;
  transaction_type: TransactionType;
  status: TransactionStatus;
  amount: bigint;
  description?: string;
  metadata?: Record<string, any>;
  created_at: Date;
  updated_at: Date;
}

export interface LedgerEntry {
  id: string;
  transaction_id: string;
  account_id: string;
  entry_type: EntryType;
  amount: bigint;
  created_at: Date;
}

export interface Balance {
  account_id: string;
  balance: bigint;
  version: number;
  updated_at: Date;
}

export interface TopupRequest {
  account_id: string;
  amount: number;
  description?: string;
}

export interface BonusRequest {
  account_id: string;
  amount: number;
  description?: string;
}

export interface SpendRequest {
  account_id: string;
  amount: number;
  description?: string;
}

export interface BalanceResponse {
  account_id: string;
  balance: number;
  version: number;
}

export interface TransactionResponse {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  description?: string;
  created_at: Date;
}

export interface TransactionHistoryResponse {
  account_id: string;
  transactions: TransactionWithEntries[];
}

export interface TransactionWithEntries {
  transaction: TransactionResponse;
  entries: {
    entry_type: EntryType;
    amount: number;
    account_id: string;
  }[];
}
