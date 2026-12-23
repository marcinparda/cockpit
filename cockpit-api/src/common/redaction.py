"""Masking of personal data and secrets in text that is logged or traced."""

import re

_MASKS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\[parameters: [^\n]*"), "[parameters redacted]"),
    (re.compile(r"(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}"), r"\1 [token]"),
    (re.compile(r"\b(?:sk|pk|ghp|gho|ghs|xox[a-z]|lf)[-_][A-Za-z0-9_-]{8,}"), "[token]"),
    (re.compile(r"\beyJ[\w-]+\.[\w-]+\.[\w-]+"), "[token]"),
    (re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+"), "[email]"),
    (re.compile(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b"), "[iban]"),
    (re.compile(r"\b(?:\d[ -]?){13,19}\b"), "[card]"),
    (re.compile(r"(?<![\w.])\+?\d(?:[ .()-]?\d){7,13}(?!\w)"), "[phone]"),
]


def mask(text: str) -> str:
    """Replace SQL parameters, emails, phone numbers, IBANs, card numbers and bearer/API tokens with placeholders."""
    for pattern, replacement in _MASKS:
        text = pattern.sub(replacement, text)
    return text
