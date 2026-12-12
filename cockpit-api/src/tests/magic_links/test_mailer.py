"""The SMTP mailer builds a multipart message and sends it with the SMTP_* settings."""

from unittest.mock import MagicMock, patch

from src.common.mailer import Email, SmtpMailer


async def test_smtp_mailer_sends_text_and_html_with_login_and_starttls():
    smtp = MagicMock()
    smtp.__enter__.return_value = smtp
    smtp.has_extn.return_value = True
    settings = MagicMock(
        SMTP_HOST="smtp.example.com", SMTP_PORT=587, SMTP_USERNAME="u", SMTP_PASSWORD="p", SMTP_FROM="login@parda.me"
    )
    with (
        patch("src.common.mailer.settings", settings),
        patch("src.common.mailer.smtplib.SMTP", return_value=smtp) as cls,
    ):
        await SmtpMailer().send(Email(to="a@b.c", subject="Hi", text="plain", html="<p>html</p>"))

    cls.assert_called_once_with("smtp.example.com", 587, timeout=15)
    smtp.starttls.assert_called_once()
    smtp.login.assert_called_once_with("u", "p")
    message = smtp.send_message.call_args.args[0]
    assert message["From"] == "login@parda.me" and message["To"] == "a@b.c" and message["Subject"] == "Hi"
    assert message.get_body(("plain",)).get_content().strip() == "plain"
    assert "<p>html</p>" in message.get_body(("html",)).get_content()
