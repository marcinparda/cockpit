"""The fake payment provider: the payment method decides the result, so demos and tests are repeatable."""

DECLINED_REASON = "The card was declined"


def charge(payment_method: str, amount_cents: int) -> bool:
    """True when the provider accepts the charge: `accepted_card` is always accepted, `declined_card` never."""
    return payment_method == "accepted_card" and amount_cents > 0
