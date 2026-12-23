"""Password strength rules and temporary passwords. Pure functions, no I/O."""

import secrets
import string


def validate_password_strength(password: str) -> tuple[bool, list[str]]:
    """
    Validate password meets complexity requirements.

    Requirements:
    - Minimum 8 characters
    - At least one uppercase letter
    - At least one lowercase letter
    - At least one digit
    - At least one special character

    Args:
        password: Password to validate

    Returns:
        Tuple of (is_valid, list_of_errors)
    """
    errors = []

    if len(password) < 8:
        errors.append("Password must be at least 8 characters long")

    if not any(c.isupper() for c in password):
        errors.append("Password must contain at least one uppercase letter")

    if not any(c.islower() for c in password):
        errors.append("Password must contain at least one lowercase letter")

    if not any(c.isdigit() for c in password):
        errors.append("Password must contain at least one number")

    # Check for special characters
    special_chars = "!@#$%^&*()_+-=[]{}|;:,.<>?"
    if not any(c in special_chars for c in password):
        errors.append("Password must contain at least one special character")

    return len(errors) == 0, errors


def generate_temporary_password(length: int = 12) -> str:
    """
    Generate a secure temporary password that always passes the password rules.

    Draws one character from each required class, fills the rest from all
    classes, then shuffles. Only the `secrets` module supplies randomness.

    Args:
        length: Password length (default: 12, minimum 8)

    Returns:
        Randomly generated password
    """
    if length < 8:
        raise ValueError("Password length must be at least 8")

    special = "!@#$%^&*"
    classes = [string.ascii_uppercase, string.ascii_lowercase, string.digits, special]
    alphabet = "".join(classes)
    chars = [secrets.choice(c) for c in classes]
    chars += [secrets.choice(alphabet) for _ in range(length - len(chars))]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)
