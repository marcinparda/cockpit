"""The fake payment provider: the payment method decides the result, so demos and tests are repeatable."""


def charge(payment_method: str, amount_cents: int) -> bool:
    """True when the provider accepts the charge. Only `accepted_card` exists so far; declined methods come later."""
    return payment_method == "accepted_card" and amount_cents > 0
