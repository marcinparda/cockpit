from typing import Any

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

READ = ToolAnnotations(readOnlyHint=True, openWorldHint=False)
WRITE = ToolAnnotations(readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False)
DESTRUCTIVE = ToolAnnotations(readOnlyHint=False, destructiveHint=True, idempotentHint=False, openWorldHint=False)


def register_budget_tools(mcp: FastMCP) -> None:
    import httpx
    from src.core.config import settings

    def make_actual_client() -> httpx.AsyncClient:
        return httpx.AsyncClient(
            base_url=settings.ACTUAL_HTTP_API_URL,
            headers={"X-Api-Key": settings.ACTUAL_HTTP_API_KEY},
            timeout=15.0,
        )

    def _budget_path(path: str) -> str:
        return f"/v1/budgets/{settings.ACTUAL_BUDGET_SYNC_ID}{path}"

    async def _resolve_payee_id(c: httpx.AsyncClient, name: str) -> str:
        """ID of the payee named `name` (case-insensitive); creates the payee when none matches."""
        resp = await c.get(_budget_path("/payees"))
        resp.raise_for_status()
        wanted = name.casefold()
        for payee in resp.json().get("data", []):
            if str(payee.get("name", "")).casefold() == wanted:
                return str(payee["id"])
        created = await c.post(_budget_path("/payees"), json={"payee": {"name": name}})
        created.raise_for_status()
        return str(created.json()["data"])

    @mcp.tool(annotations=READ)
    async def actual_list_accounts() -> Any:
        """List all Actual Budget accounts as {id, name, offbudget, closed} objects. Skip closed accounts. Call first to get account IDs needed for transaction operations."""
        async with make_actual_client() as c:
            resp = await c.get(_budget_path("/accounts"))
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=WRITE)
    async def actual_create_account(name: str, offbudget: bool) -> Any:
        """Create a new budget account.

        Args:
            name: Account name
            offbudget: True = off-budget tracking account, false = regular budget account
        """
        async with make_actual_client() as c:
            resp = await c.post(
                _budget_path("/accounts"),
                json={"account": {"name": name, "offbudget": offbudget}},
            )
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=READ)
    async def actual_list_categories() -> Any:
        """List all budget categories (not groups) as {id, name, group_id, is_income, hidden} objects. Call to get category IDs for transactions."""
        async with make_actual_client() as c:
            resp = await c.get(_budget_path("/categories"))
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=READ)
    async def actual_list_payees() -> Any:
        """List all payees (merchants/vendors). Check before creating transactions to reuse existing IDs."""
        async with make_actual_client() as c:
            resp = await c.get(_budget_path("/payees"))
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=READ)
    async def actual_search_transactions(
        account_id: str,
        since_date: str,
        until_date: str | None = None,
    ) -> Any:
        """Search transactions in an account within a date range.

        In the result, `category` holds the category name, not the ID. To recategorize a transaction,
        look the ID up with actual_list_categories first.

        Args:
            account_id: Account ID from actual_list_accounts
            since_date: Start date YYYY-MM-DD
            until_date: End date YYYY-MM-DD (optional)
        """
        import asyncio

        params: dict[str, Any] = {"since_date": since_date}
        if until_date:
            params["until_date"] = until_date

        async with make_actual_client() as c:
            txn_resp, cat_resp = await asyncio.gather(
                c.get(_budget_path(f"/accounts/{account_id}/transactions"), params=params),
                c.get(_budget_path("/categories")),
            )
            txn_resp.raise_for_status()
            cat_resp.raise_for_status()

        txn_data = txn_resp.json()
        cat_data = cat_resp.json()
        category_map: dict[str, str] = {cat["id"]: cat["name"] for cat in cat_data.get("data", [])}

        transactions = txn_data.get("data", txn_data)
        for txn in transactions:
            cid = txn.get("category")
            if cid and cid in category_map:
                txn["category"] = category_map[cid]

        if isinstance(txn_data, dict):
            txn_data["data"] = transactions
            return txn_data
        return transactions

    @mcp.tool(annotations=WRITE)
    async def actual_create_transaction(
        account_id: str,
        date: str,
        amount: int,
        payee_name: str | None = None,
        category_id: str | None = None,
        notes: str | None = None,
        cleared: bool = False,
    ) -> Any:
        """Create a single transaction. Amount in integer cents: 100 = $1.00, negative = expense (-1050 = -$10.50).

        Returns {"message": "ok"}, not the new transaction's ID. To edit it later, find it with actual_search_transactions.

        Args:
            account_id: Account ID
            date: YYYY-MM-DD
            amount: Integer cents (value * 100). Negative = expense, positive = income. Example: $2.70 = 270, -$10.50 = -1050.
            payee_name: Merchant name (creates payee if new)
            category_id: Category ID (optional)
            notes: Optional notes
            cleared: Cleared status
        """
        transaction: dict[str, Any] = {"date": date, "amount": amount}
        if payee_name:
            transaction["payee_name"] = payee_name
        if category_id:
            transaction["category"] = category_id
        if notes:
            transaction["notes"] = notes
        transaction["cleared"] = cleared

        async with make_actual_client() as c:
            resp = await c.post(
                _budget_path(f"/accounts/{account_id}/transactions"),
                json={"transaction": transaction},
            )
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=WRITE)
    async def actual_batch_create_transactions(
        account_id: str,
        transactions: list[dict[str, Any]],
        learn_categories: bool = True,
    ) -> Any:
        """Create multiple transactions at once. Use for bank statement imports. Amount in integer cents (value * 100), negative = expense.

        Returns {"message": "ok"}, not the new transaction IDs. To edit one later, find it with actual_search_transactions.

        Args:
            account_id: Account ID for all transactions
            transactions: List of transactions, each with date (YYYY-MM-DD), amount (integer cents, e.g. $2.70 = 270), optional payee_name, category_id, notes
            learn_categories: Let Actual learn from payee patterns
        """
        txns = []
        for t in transactions:
            tx: dict[str, Any] = {"date": t["date"], "amount": t["amount"]}
            if t.get("payee_name"):
                tx["payee_name"] = t["payee_name"]
            if t.get("category_id"):
                tx["category"] = t["category_id"]
            if t.get("notes"):
                tx["notes"] = t["notes"]
            txns.append(tx)

        async with make_actual_client() as c:
            resp = await c.post(
                _budget_path(f"/accounts/{account_id}/transactions/batch"),
                json={"transactions": txns, "learnCategories": learn_categories},
            )
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=DESTRUCTIVE)
    async def actual_update_transaction(
        transaction_id: str,
        category_id: str | None = None,
        payee_name: str | None = None,
        notes: str | None = None,
        cleared: bool | None = None,
        date: str | None = None,
        amount: int | None = None,
    ) -> Any:
        """Update a transaction (assign category, fix payee, update notes, mark cleared). Only the fields you pass change.

        `payee_name` reuses the payee with that name (case-insensitive); a new name creates the payee first.

        Args:
            transaction_id: Transaction ID to update
            category_id: New category ID
            payee_name: New payee name (creates the payee if no payee has this name)
            notes: New notes
            cleared: New cleared status
            date: New date YYYY-MM-DD
            amount: New amount in integer cents (value * 100, e.g. $2.70 = 270)
        """
        transaction: dict[str, Any] = {}
        if category_id is not None:
            transaction["category"] = category_id
        if notes is not None:
            transaction["notes"] = notes
        if cleared is not None:
            transaction["cleared"] = cleared
        if date is not None:
            transaction["date"] = date
        if amount is not None:
            transaction["amount"] = amount

        async with make_actual_client() as c:
            if payee_name is not None:
                # Actual's update ignores payee_name (create-only), so resolve the name to a payee ID.
                transaction["payee"] = await _resolve_payee_id(c, payee_name)
            resp = await c.patch(
                _budget_path(f"/transactions/{transaction_id}"),
                json={"transaction": transaction},
            )
            resp.raise_for_status()
            return resp.json()

    @mcp.tool(annotations=DESTRUCTIVE)
    async def actual_delete_transaction(transaction_id: str) -> Any:
        """Permanently delete a transaction by ID. Cannot be undone.

        Args:
            transaction_id: Transaction ID to delete
        """
        async with make_actual_client() as c:
            resp = await c.delete(_budget_path(f"/transactions/{transaction_id}"))
            resp.raise_for_status()
            return {"success": True, "transaction_id": transaction_id}
