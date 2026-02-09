export enum AccountType {
  USER = 'USER',
  SYSTEM = 'SYSTEM',
}

export enum TransactionType {
  TOPUP = 'TOPUP',
  BONUS = 'BONUS',
  SPEND = 'SPEND',
}

export enum TransactionStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export enum EntryType {
  DEBIT = 'DEBIT',
  CREDIT = 'CREDIT',
}

export const SYSTEM_ACCOUNTS = {
  TREASURY: 'Treasury',
  REVENUE: 'Revenue',
} as const;
