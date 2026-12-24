"""Password strength rules and temporary passwords. Pure functions, no I/O."""

import secrets
import string

MIN_PASSWORD_LENGTH = 8
SPECIAL_CHARS = "!@#$%^&*()_+-=[]{}|;:,.<>?"
TEMPORARY_SPECIAL_CHARS = "!@#$%^&*"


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

    if len(password) < MIN_PASSWORD_LENGTH:
        errors.append(f"Password must be at least {MIN_PASSWORD_LENGTH} characters long")

    if not any(c.isupper() for c in password):
        errors.append("Password must contain at least one uppercase letter")

    if not any(c.islower() for c in password):
        errors.append("Password must contain at least one lowercase letter")

    if not any(c.isdigit() for c in password):
        errors.append("Password must contain at least one number")

    # Check for special characters
    if not any(c in SPECIAL_CHARS for c in password):
        errors.append("Password must contain at least one special character")

    return len(errors) == 0, errors


def generate_temporary_password(length: int = 12) -> str:
    """
    Generate a secure temporary password that always passes the password rules.

    Draws one character from each required class, fills the rest from all
    classes, then shuffles.

    Args:
        length: Password length (default: 12)

    Returns:
        Randomly generated password

    Raises:
        ValueError: If length is below the minimum password length
    """
    if length < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password length must be at least {MIN_PASSWORD_LENGTH}")

    classes = [string.ascii_uppercase, string.ascii_lowercase, string.digits, TEMPORARY_SPECIAL_CHARS]
    alphabet = "".join(classes)
    chars = [secrets.choice(c) for c in classes]
    chars += [secrets.choice(alphabet) for _ in range(length - len(chars))]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)
