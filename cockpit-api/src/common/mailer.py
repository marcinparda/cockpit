"""Outgoing email: one seam with an SMTP, a log (development) and a recording (tests) implementation."""

import asyncio
import logging
import smtplib
from dataclasses import dataclass, field
from email.message import EmailMessage as MimeMessage
from typing import Protocol

from fastapi import Depends, HTTPException, status

from src.core.config import settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Email:
    """A plain-text email with an HTML alternative."""

    to: str
    subject: str
    text: str
    html: str


class Mailer(Protocol):
    """Sends an email."""

    async def send(self, email: Email) -> None: ...


class SmtpMailer:
    """Sends mail over plain SMTP (STARTTLS when the server offers it), configured by the SMTP_* settings."""

    async def send(self, email: Email) -> None:
        await asyncio.to_thread(self._send_blocking, email)

    def _send_blocking(self, email: Email) -> None:
        message = MimeMessage()
        message["From"] = settings.SMTP_FROM
        message["To"] = email.to
        message["Subject"] = email.subject
        message.set_content(email.text)
        message.add_alternative(email.html, subtype="html")
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
            smtp.ehlo()
            if smtp.has_extn("starttls"):
                smtp.starttls()
                smtp.ehlo()
            if settings.SMTP_USERNAME:
                smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            smtp.send_message(message)


class LogMailer:
    """Writes the email to the API log instead of sending it (development)."""

    async def send(self, email: Email) -> None:
        logger.info(
            "Email to %s (not sent, SMTP_HOST is empty)\nSubject: %s\n\n%s", email.to, email.subject, email.text
        )


@dataclass
class FakeMailer:
    """Records the emails it is asked to send (tests)."""

    sent: list[Email] = field(default_factory=list)

    async def send(self, email: Email) -> None:
        self.sent.append(email)


def get_mailer() -> Mailer | None:
    """The mailer for the current settings, or None when mail is unavailable.

    SMTP_HOST set: SMTP. Empty: the log mailer in development, nothing in production.
    """
    if settings.SMTP_HOST:
        return SmtpMailer()
    if settings.is_production:
        return None
    return LogMailer()


def require_mailer(mailer: Mailer | None = Depends(get_mailer)) -> Mailer:
    """Dependency for endpoints that send mail: 503 when mail is unavailable."""
    if mailer is None:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Magic links are unavailable")
    return mailer
