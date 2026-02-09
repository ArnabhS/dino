# Internal Wallet Service

A production-grade wallet service implementing a double-entry ledger system with deadlock avoidance, idempotency guarantees, and full ACID compliance.

## Overview

This service manages application-specific credits (Gold Coins, Diamonds, Loyalty Points) for high-traffic platforms like gaming or loyalty systems. It's a closed-loop system where virtual currency exists only within the application.

### Key Features

- **Double-Entry Ledger**: Full auditability with every transaction recorded as paired DEBIT/CREDIT entries
- **Deadlock Avoidance**: Consistent account locking order eliminates circular wait conditions
- **Idempotency**: Unique keys prevent duplicate transactions under network retries
- **ACID Guarantees**: PostgreSQL transactions ensure data consistency
- **Concurrency Control**: `SELECT FOR UPDATE` with ordered locking handles high traffic
- **Containerized**: One-command deployment with Docker Compose

## Technology Stack

### Backend: Node.js + TypeScript
- **Why**: Strong async I/O for handling concurrent requests, excellent ecosystem, type safety via TypeScript
- **Framework**: Express.js for lightweight HTTP routing
- **Validation**: Zod for runtime type validation and schema enforcement

### Database: PostgreSQL 16
- **Why**: 
  - ACID compliance with row-level locking (`SELECT FOR UPDATE`)
  - Check constraints enforce business rules at DB level (e.g., `balance >= 0`)
  - JSONB support for flexible metadata
  - Battle-tested for financial systems
  - Native UUID support

### Architecture: SOLID Principles
- **Single Responsibility**: Each class has one purpose (Repository handles data, Service handles logic, Controller handles HTTP)
- **Dependency Inversion**: Repositories abstract database access
- **Open/Closed**: Easy to extend with new transaction types without modifying core logic

## Quick Start

### Prerequisites
- Docker and Docker Compose
- (Optional) Node.js 20+ for local development

### 1. Clone and Start

```bash
# Start the entire stack (database + app with auto-seeding)
docker compose up --build

# The service will be available at http://localhost:3000
# Database will be automatically migrated and seeded with test data
```

That's it! The system is ready to use.

### 2. Verify Health

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "healthy",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "service": "internal-wallet-service"
}
```

## Seed Data

The database is automatically seeded with:

### Asset Types
- Gold Coins (`GOLD_COINS`)
- Diamonds (`DIAMONDS`)
- Loyalty Points (`LOYALTY_POINTS`)

### System Accounts
- **Treasury**: Source for topups and bonuses (one per asset type)
- **Revenue**: Destination for user spends (one per asset type)

### User Accounts
- **Alice** (`alice@example.com`): Gold Coins wallet with 1000 initial balance
  - Account ID: `750e8400-e29b-41d4-a716-446655440001`
- **Bob** (`bob@example.com`): Gold Coins wallet with 500 initial balance
  - Account ID: `750e8400-e29b-41d4-a716-446655440002`

## API Reference

Base URL: `http://localhost:3000/api/v1/wallets`

### Mutation Endpoints (Require Idempotency-Key Header)

#### 1. Topup (Purchase Credits)
```bash
curl -X POST http://localhost:3000/api/v1/wallets/topup \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: topup-alice-001" \
  -d '{
    "account_id": "750e8400-e29b-41d4-a716-446655440001",
    "amount": 500,
    "description": "Purchase 500 Gold Coins"
  }'
```

#### 2. Bonus (Free Credits)
```bash
curl -X POST http://localhost:3000/api/v1/wallets/bonus \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: bonus-alice-signup" \
  -d '{
    "account_id": "750e8400-e29b-41d4-a716-446655440001",
    "amount": 100,
    "description": "Signup bonus"
  }'
```

#### 3. Spend (Purchase In-App Item)
```bash
curl -X POST http://localhost:3000/api/v1/wallets/spend \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: spend-alice-item-42" \
  -d '{
    "account_id": "750e8400-e29b-41d4-a716-446655440001",
    "amount": 50,
    "description": "Purchase power-up"
  }'
```

### Query Endpoints (No Idempotency-Key Required)

#### 4. Get Balance
```bash
curl http://localhost:3000/api/v1/wallets/750e8400-e29b-41d4-a716-446655440001/balance
```

Response:
```json
{
  "account_id": "750e8400-e29b-41d4-a716-446655440001",
  "balance": 1550,
  "version": 3
}
```

#### 5. Get Transaction History
```bash
curl "http://localhost:3000/api/v1/wallets/750e8400-e29b-41d4-a716-446655440001/transactions?limit=10&offset=0"
```

## Concurrency Strategy: Deadlock Avoidance

### The Problem
Under high concurrency, two transactions accessing the same accounts in different orders can deadlock:

```
Transaction A: Lock Account 1 → Wait for Account 5
Transaction B: Lock Account 5 → Wait for Account 1
[DEADLOCK]
```

### The Solution: Ordered Locking
**Always lock accounts in ascending ID order**, eliminating circular waits:

```typescript
// In AccountRepository.lockBalancesForUpdate()
const sortedIds = [...accountIds].sort(); // CRITICAL: Sort before locking
const result = await client.query(
  `SELECT * FROM balances WHERE account_id IN (...) FOR UPDATE`,
  sortedIds
);
```

Now both transactions acquire locks in the same order:
```
Transaction A: Lock Account 1 → Lock Account 5 → Execute
Transaction B: Wait for Account 1 → Lock Account 1 → Lock Account 5 → Execute
[No deadlock, just serialized execution]
```

### Why Not Optimistic Locking?
In high-traffic systems with hot wallets (e.g., Treasury), optimistic locking causes:
- Cascading retry storms under contention
- Unpredictable latency spikes
- Wasted compute on failed attempts

Pessimistic locking with ordered acquisition provides predictable performance.

## Double-Entry Ledger Architecture

### Core Principle
Every transaction creates **exactly 2 ledger entries** that sum to zero:

```
Topup 100 coins:
  DEBIT  Treasury -100
  CREDIT User     +100
  Net: 0 ✓
```

### Benefits
1. **Auditability**: Complete transaction history, immutable
2. **Self-Correcting**: Balance = SUM(credits) - SUM(debits) from ledger
3. **Verification**: Can detect corruption by checking `CREDIT - DEBIT = 0` per transaction
4. **Regulatory**: Meets financial audit requirements

### Database Schema
```sql
transactions       -- Top-level record (idempotency_key, amount, type)
  ↓
ledger_entries    -- Two entries per transaction (DEBIT, CREDIT)
  ↓
balances          -- Cached sum (can be recomputed from ledger)
```

## Idempotency Implementation

### Why It Matters
Network retries can cause duplicate requests. Idempotency ensures processing exactly once.

### How It Works
1. Client sends `Idempotency-Key` header (e.g., `purchase-user123-20240115`)
2. Service attempts to insert transaction with this key
3. Database UNIQUE constraint on `idempotency_key` prevents duplicates
4. If key exists, return original result (inside same transaction = atomic)

```typescript
// Inside transaction:
const existing = await transactionRepo.findByIdempotencyKey(key);
if (existing) return existing; // Idempotent return

// Otherwise process and insert with key
```

### Best Practices
- Generate keys client-side: `{operation}-{userId}-{timestamp}-{nonce}`
- Keep keys for at least 24 hours
- Include them in retry logic

## Project Structure

```
dino-ventures/
├── src/
│   ├── server.ts                    # Entry point, graceful shutdown
│   ├── app.ts                       # Express setup, middleware
│   ├── config/
│   │   └── database.ts              # PostgreSQL pool management
│   ├── domain/
│   │   ├── enums.ts                 # AccountType, TransactionType, etc.
│   │   └── entities.ts              # TypeScript interfaces
│   ├── repositories/
│   │   ├── AccountRepository.ts     # Balance queries, FOR UPDATE locking
│   │   └── TransactionRepository.ts # Transaction + ledger CRUD
│   ├── services/
│   │   └── WalletService.ts         # Core business logic (topup, bonus, spend)
│   ├── controllers/
│   │   └── WalletController.ts      # HTTP request/response handling
│   ├── middleware/
│   │   ├── validation.ts            # Zod schemas
│   │   └── errorHandler.ts          # Global error handling
│   └── routes/
│       └── walletRoutes.ts          # API route definitions
├── migrations/
│   └── 001_initial_schema.sql       # Database DDL
├── seeds/
│   └── seed.sql                     # Test data with proper ledger entries
├── Dockerfile                       # Multi-stage build
├── docker-compose.yml               # Postgres + App orchestration
├── package.json
├── tsconfig.json
└── README.md
```

## Local Development

### Without Docker

1. Install dependencies:
```bash
npm install
```

2. Start PostgreSQL and run migrations:
```bash
psql -U postgres -f migrations/001_initial_schema.sql
psql -U postgres -f seeds/seed.sql
```

3. Set environment variables:
```bash
export DATABASE_URL="postgresql://wallet_user:wallet_pass@localhost:5432/wallet_db"
export PORT=3000
```

4. Run in development mode:
```bash
npm run dev
```

### With Docker (Recommended)

```bash
docker compose up --build
```

## Testing Concurrency

### Simulate Concurrent Requests
```bash
# Terminal 1: Alice spends
for i in {1..10}; do
  curl -X POST http://localhost:3000/api/v1/wallets/spend \
    -H "Content-Type: application/json" \
    -H "Idempotency-Key: concurrent-alice-$i" \
    -d '{"account_id": "750e8400-e29b-41d4-a716-446655440001", "amount": 10}' &
done

# Terminal 2: Bob spends
for i in {1..10}; do
  curl -X POST http://localhost:3000/api/v1/wallets/spend \
    -H "Content-Type: application/json" \
    -H "Idempotency-Key: concurrent-bob-$i" \
    -d '{"account_id": "750e8400-e29b-41d4-a716-446655440002", "amount": 10}' &
done
```

### Verify Data Integrity
```bash
# Check balances are correct
curl http://localhost:3000/api/v1/wallets/750e8400-e29b-41d4-a716-446655440001/balance
curl http://localhost:3000/api/v1/wallets/750e8400-e29b-41d4-a716-446655440002/balance

# Verify double-entry integrity in database
docker exec -it wallet-postgres psql -U wallet_user -d wallet_db -c "
  SELECT transaction_id, 
         SUM(CASE WHEN entry_type = 'CREDIT' THEN amount ELSE -amount END) as net
  FROM ledger_entries 
  GROUP BY transaction_id 
  HAVING SUM(CASE WHEN entry_type = 'CREDIT' THEN amount ELSE -amount END) != 0;
"
# Should return 0 rows (all transactions balanced)
```

## Production Considerations

### Environment Variables
```bash
PORT=3000
DATABASE_URL=postgresql://user:pass@host:port/db
NODE_ENV=production
```

### Database Connection Pool
- Current: 20 max connections
- Tune based on: `(CPU cores * 2) + disk spindles`
- Monitor: Connection wait time, idle connections

### Monitoring
- **Health Endpoint**: `/health` for load balancer checks
- **Logs**: Structured JSON logs for aggregation
- **Metrics**: Track transaction latency, deadlock rate, retry count

### Scaling
- **Horizontal**: Add more app instances behind load balancer
- **Database**: Use read replicas for balance/history queries
- **Caching**: Redis for hot account balances (with version check)

## Brownie Points Implemented

- ✅ **Deadlock Avoidance**: Ordered locking eliminates circular waits
- ✅ **Ledger-Based Architecture**: Full double-entry system with audit trail
- ✅ **Containerization**: Single-command deployment via Docker Compose
- ⬜ **Hosting**: Not implemented (deferred for manual deployment choice)

## License

MIT
