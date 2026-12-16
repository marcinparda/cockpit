"""Guards on the master-only `production` environment (docs/deployment/GITHUB_SECRETS.md).

Every deploy or production secret lives only in that environment, so every job that reads one
must declare `environment: production`, or it runs with the secret blank. A job that calls a
reusable workflow (`uses:`) can't declare an environment: it only forwards the secrets by name,
and the called workflow's job declares it. The PR checks read none of them.

Run: make actions-test
"""

import re
import unittest
from pathlib import Path

WORKFLOWS = Path(__file__).resolve().parents[1]
ENVIRONMENT = "production"

# The secrets that stay repo-level, each with its reason in docs/deployment/GITHUB_SECRETS.md.
REPO_LEVEL = {
    "GITHUB_TOKEN",
    "CI_BOT_PAT",
    "PICKUP_RUN_PAT",
    "CLAUDE_CODE_OAUTH_TOKEN",
    "LANGFUSE_PUBLIC_KEY",
    "LANGFUSE_SECRET_KEY",
    "LANGFUSE_HOST",
}
PR_CHECKS = {"api-checks.yml", "app-checks.yml"}
SECRET = re.compile(r"secrets\.([A-Z0-9_]+)")
JOB = re.compile(r"^  ([\w-]+):\s*$")


def jobs(workflow: Path) -> dict[str, str]:
    """Each top-level job's name and its block of lines, from the line after `jobs:`."""
    lines = workflow.read_text().splitlines()
    start = lines.index("jobs:") + 1
    blocks: dict[str, list[str]] = {}
    current: list[str] | None = None
    for line in lines[start:]:
        if match := JOB.match(line):
            current = blocks.setdefault(match.group(1), [])
        elif current is not None:
            current.append(line)
    return {name: "\n".join(block) for name, block in blocks.items()}


def moved_secrets(block: str) -> set[str]:
    return set(SECRET.findall(block)) - REPO_LEVEL


def job_key(block: str, key: str) -> str | None:
    match = re.search(rf"^    {key}:\s*(.+)$", block, re.MULTILINE)
    return match.group(1).strip() if match else None


def all_jobs() -> list[tuple[str, str, str]]:
    return [
        (workflow.name, name, block)
        for workflow in sorted(WORKFLOWS.glob("*.yml"))
        for name, block in jobs(workflow).items()
    ]


class ProductionEnvironmentTest(unittest.TestCase):
    def test_some_jobs_read_moved_secrets(self) -> None:
        self.assertTrue([job for job in all_jobs() if moved_secrets(job[2])])

    def test_every_job_reading_a_moved_secret_declares_the_environment(self) -> None:
        for workflow, name, block in all_jobs():
            if not moved_secrets(block) or job_key(block, "uses"):
                continue
            with self.subTest(job=f"{workflow}:{name}"):
                self.assertEqual(job_key(block, "environment"), ENVIRONMENT)

    def test_every_called_workflow_job_declares_the_environment(self) -> None:
        for workflow, name, block in all_jobs():
            called = job_key(block, "uses")
            if not moved_secrets(block) or not called:
                continue
            with self.subTest(job=f"{workflow}:{name}", calls=called):
                target = WORKFLOWS / Path(called).name
                for called_name, called_block in jobs(target).items():
                    if moved_secrets(called_block):
                        self.assertEqual(
                            job_key(called_block, "environment"), ENVIRONMENT, f"{target.name}:{called_name}"
                        )

    def test_pr_checks_read_no_moved_secret(self) -> None:
        for workflow, name, block in all_jobs():
            if workflow in PR_CHECKS:
                with self.subTest(job=f"{workflow}:{name}"):
                    self.assertEqual(moved_secrets(block), set())


if __name__ == "__main__":
    unittest.main()
