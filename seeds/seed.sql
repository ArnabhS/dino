-- asset types
INSERT INTO asset_types (id, code, name) VALUES
    ('550e8400-e29b-41d4-a716-446655440001', 'GOLD_COINS', 'Gold Coins'),
    ('550e8400-e29b-41d4-a716-446655440002', 'DIAMONDS', 'Diamonds'),
    ('550e8400-e29b-41d4-a716-446655440003', 'LOYALTY_POINTS', 'Loyalty Points');

-- system accounts (Treasury, Revenue)
INSERT INTO accounts (id, account_type, owner_name, asset_type_id) VALUES
    ('650e8400-e29b-41d4-a716-446655440001', 'SYSTEM', 'Treasury', '550e8400-e29b-41d4-a716-446655440001'),
    ('650e8400-e29b-41d4-a716-446655440002', 'SYSTEM', 'Treasury', '550e8400-e29b-41d4-a716-446655440002'),
    ('650e8400-e29b-41d4-a716-446655440003', 'SYSTEM', 'Treasury', '550e8400-e29b-41d4-a716-446655440003'),
    ('650e8400-e29b-41d4-a716-446655440004', 'SYSTEM', 'Revenue', '550e8400-e29b-41d4-a716-446655440001'),
    ('650e8400-e29b-41d4-a716-446655440005', 'SYSTEM', 'Revenue', '550e8400-e29b-41d4-a716-446655440002'),
    ('650e8400-e29b-41d4-a716-446655440006', 'SYSTEM', 'Revenue', '550e8400-e29b-41d4-a716-446655440003');

-- user accounts
INSERT INTO accounts (id, account_type, owner_name, asset_type_id) VALUES
    ('750e8400-e29b-41d4-a716-446655440001', 'USER', 'alice@example.com', '550e8400-e29b-41d4-a716-446655440001'),
    ('750e8400-e29b-41d4-a716-446655440002', 'USER', 'bob@example.com', '550e8400-e29b-41d4-a716-446655440001');

-- balances (Treasury Gold Coins has headroom for debits)
INSERT INTO balances (account_id, balance, version) VALUES
    ('650e8400-e29b-41d4-a716-446655440001', 1000000, 0),
    ('650e8400-e29b-41d4-a716-446655440002', 0, 0),
    ('650e8400-e29b-41d4-a716-446655440003', 0, 0),
    ('650e8400-e29b-41d4-a716-446655440004', 0, 0),
    ('650e8400-e29b-41d4-a716-446655440005', 0, 0),
    ('650e8400-e29b-41d4-a716-446655440006', 0, 0),
    ('750e8400-e29b-41d4-a716-446655440001', 0, 0),
    ('750e8400-e29b-41d4-a716-446655440002', 0, 0);

-- initial topups (Alice 1000, Bob 500)
INSERT INTO transactions (id, idempotency_key, transaction_type, status, amount, description) VALUES
    ('850e8400-e29b-41d4-a716-446655440001', 'seed-alice-initial-topup', 'TOPUP', 'COMPLETED', 1000, 'Initial seed topup for Alice');

INSERT INTO ledger_entries (transaction_id, account_id, entry_type, amount) VALUES
    ('850e8400-e29b-41d4-a716-446655440001', '650e8400-e29b-41d4-a716-446655440001', 'DEBIT', 1000),
    ('850e8400-e29b-41d4-a716-446655440001', '750e8400-e29b-41d4-a716-446655440001', 'CREDIT', 1000);

UPDATE balances SET balance = balance - 1000, version = version + 1 WHERE account_id = '650e8400-e29b-41d4-a716-446655440001';
UPDATE balances SET balance = balance + 1000, version = version + 1 WHERE account_id = '750e8400-e29b-41d4-a716-446655440001';

INSERT INTO transactions (id, idempotency_key, transaction_type, status, amount, description) VALUES
    ('850e8400-e29b-41d4-a716-446655440002', 'seed-bob-initial-topup', 'TOPUP', 'COMPLETED', 500, 'Initial seed topup for Bob');

INSERT INTO ledger_entries (transaction_id, account_id, entry_type, amount) VALUES
    ('850e8400-e29b-41d4-a716-446655440002', '650e8400-e29b-41d4-a716-446655440001', 'DEBIT', 500),
    ('850e8400-e29b-41d4-a716-446655440002', '750e8400-e29b-41d4-a716-446655440002', 'CREDIT', 500);

UPDATE balances SET balance = balance - 500, version = version + 1 WHERE account_id = '650e8400-e29b-41d4-a716-446655440001';
UPDATE balances SET balance = balance + 500, version = version + 1 WHERE account_id = '750e8400-e29b-41d4-a716-446655440002';

-- optional verification (uncomment to run):
-- SELECT 
--     a.owner_name,
--     a.account_type,
--     at.name as asset_name,
--     b.balance,
--     b.version
-- FROM accounts a
-- JOIN asset_types at ON a.asset_type_id = at.id
-- LEFT JOIN balances b ON a.id = b.account_id
-- ORDER BY a.account_type, a.owner_name;

-- Verify double-entry integrity (sum should be 0 for each transaction)
-- SELECT 
--     t.id,
--     t.transaction_type,
--     SUM(CASE WHEN le.entry_type = 'CREDIT' THEN le.amount ELSE -le.amount END) as net_sum
-- FROM transactions t
-- JOIN ledger_entries le ON t.id = le.transaction_id
-- GROUP BY t.id, t.transaction_type
-- HAVING SUM(CASE WHEN le.entry_type = 'CREDIT' THEN le.amount ELSE -le.amount END) != 0;

-- Verify balance matches ledger calculation
-- SELECT 
--     a.owner_name,
--     b.balance as cached_balance,
--     calculate_balance(a.id) as ledger_balance,
--     b.balance - calculate_balance(a.id) as difference
-- FROM accounts a
-- JOIN balances b ON a.id = b.account_id
-- WHERE b.balance != calculate_balance(a.id);
