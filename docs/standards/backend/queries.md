## Database Queries

### Parameterized Queries
Always use parameterized queries or ORM methods; never interpolate user input into SQL.

### Avoid N+1
Use eager loading or joins to fetch related data in one query.

### Select Only Needed Columns
Request only the columns you need rather than SELECT *.

### Index Strategic Columns
Index columns used in WHERE, JOIN, and ORDER BY clauses.

### Transactions
Wrap related operations in transactions to maintain consistency.

### Limits Under Concurrency
Enforce a counted limit (attempts, uses) with one conditional `UPDATE … SET n = n + 1 WHERE n < :max RETURNING n`, taken before the guarded work, not a read followed by a write: parallel requests then each get their own number and no more than `max` pass (`magic_links/repository.take_code_attempt`).

### Query Timeouts
Set timeouts to prevent runaway queries from impacting performance.

### Cache Expensive Queries
Cache results of complex or frequent queries when appropriate.
