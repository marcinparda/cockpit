## Database Queries

### Parameterized Queries
Enforced by: review

Always use parameterized queries or ORM methods; never interpolate user input into SQL.

### Avoid N+1
Enforced by: review

Use eager loading or joins to fetch related data in one query.

### Select Only Needed Columns
Enforced by: review

Request only the columns you need rather than SELECT *.

### Index Strategic Columns
Enforced by: review

Index columns used in WHERE, JOIN, and ORDER BY clauses.

### Transactions
Enforced by: review

Wrap related operations in transactions to maintain consistency.

### Limits Under Concurrency
Enforced by: review

Enforce a counted limit (attempts, uses) with one conditional `UPDATE … SET n = n + 1 WHERE n < :max RETURNING n`, taken before the guarded work, not a read followed by a write: parallel requests then each get their own number and no more than `max` pass (`magic_links/repository.take_code_attempt`).

### Query Timeouts
Enforced by: review

Set timeouts to prevent runaway queries from impacting performance.

### Cache Expensive Queries
Enforced by: review

Cache results of complex or frequent queries when appropriate.
