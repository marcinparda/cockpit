import httpx

from src.services.actual.client import budget_path


async def resolve_payee_id(client: httpx.AsyncClient, name: str) -> str:
    """ID of the payee named `name` (exact, case-insensitive), creating the payee when none matches.

    Transfer payees (those with `transfer_acct`) stand for accounts and are never matched:
    assigning one would turn the transaction into a transfer.
    """
    resp = await client.get(budget_path("/payees"))
    resp.raise_for_status()
    wanted = name.casefold()
    for payee in resp.json().get("data", []):
        if payee.get("transfer_acct"):
            continue
        if str(payee.get("name", "")).casefold() == wanted:
            return str(payee["id"])
    created = await client.post(budget_path("/payees"), json={"payee": {"name": name}})
    created.raise_for_status()
    return str(created.json()["data"])
