"""Guards on the master-only `production` environment (docs/deployment/GITHUB_SECRETS.md).

Every deploy or production secret lives only in that environment, so every job that reads one
must declare `environment: production`, or it runs with the secret blank. A job that calls a
reusable workflow (`uses:`) can't declare an environment: it forwards the secrets by name, and
the called workflow's job declares it. The PR checks read none of them, and the wizard that puts
them in the environment lists exactly the ones the workflows read.

Run: make actions-test
"""

import re
import unittest
from pathlib import Path
from typing import NamedTuple

WORKFLOWS = Path(__file__).resolve().parents[1]
WIZARD = WORKFLOWS.parents[1] / "scripts" / "production-environment-wizard.sh"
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


class Job(NamedTuple):
    workflow: str
    name: str
    block: str


def workflows() -> list[Path]:
    return sorted(WORKFLOWS.glob("*.yml"))


def header(workflow: Path) -> str:
    """The workflow's lines before `jobs:`: its triggers and workflow-level `env:`."""
    lines = workflow.read_text().splitlines()
    return "\n".join(lines[: lines.index("jobs:")])


def jobs(workflow: Path) -> list[Job]:
    """Each top-level job of the workflow, with its block of lines."""
    lines = workflow.read_text().splitlines()
    blocks: dict[str, list[str]] = {}
    current: list[str] | None = None
    for line in lines[lines.index("jobs:") + 1 :]:
        if match := JOB.match(line):
            current = blocks.setdefault(match.group(1), [])
        elif current is not None:
            current.append(line)
    return [Job(workflow.name, name, "\n".join(block)) for name, block in blocks.items()]


def all_jobs() -> list[Job]:
    return [job for workflow in workflows() for job in jobs(workflow)]


def production_secrets(text: str) -> set[str]:
    """The secrets `text` reads that belong in the environment: all but the repo-level ones."""
    return set(SECRET.findall(text)) - REPO_LEVEL


def job_key(block: str, key: str) -> str | None:
    """The value of a job-level `key:` (4-space indent) in a job's block, or None."""
    match = re.search(rf"^    {key}:\s*(.+)$", block, re.MULTILINE)
    return match.group(1).strip() if match else None


def wizard_secrets() -> set[str]:
    """The names in the wizard's PRODUCTION_SECRETS array."""
    match = re.search(r"^PRODUCTION_SECRETS=\((.*?)^\)", WIZARD.read_text(), re.MULTILINE | re.DOTALL)
    assert match, f"no PRODUCTION_SECRETS=( ... ) in {WIZARD}"
    return set(match.group(1).split())


class ProductionEnvironmentTest(unittest.TestCase):
    def test_some_jobs_read_production_secrets(self) -> None:
        self.assertTrue([job for job in all_jobs() if production_secrets(job.block)])

    def test_every_job_reading_a_production_secret_declares_the_environment(self) -> None:
        for job in all_jobs():
            if not production_secrets(job.block) or job_key(job.block, "uses"):
                continue
            with self.subTest(job=f"{job.workflow}:{job.name}"):
                self.assertEqual(job_key(job.block, "environment"), ENVIRONMENT)

    def test_no_workflow_inherits_secrets(self) -> None:
        # `secrets: inherit` hands a called workflow every secret without naming one, which the
        # other guards can't see. Callers name each secret they forward.
        for job in all_jobs():
            with self.subTest(job=f"{job.workflow}:{job.name}"):
                self.assertNotEqual(job_key(job.block, "secrets"), "inherit")

    def test_no_workflow_level_env_reads_a_production_secret(self) -> None:
        for workflow in workflows():
            with self.subTest(workflow=workflow.name):
                self.assertEqual(production_secrets(header(workflow)), set())

    def test_pr_checks_read_no_production_secret(self) -> None:
        for job in all_jobs():
            if job.workflow in PR_CHECKS:
                with self.subTest(job=f"{job.workflow}:{job.name}"):
                    self.assertEqual(production_secrets(job.block), set())

    def test_wizard_lists_every_production_secret_the_workflows_read(self) -> None:
        read = set().union(*(production_secrets(job.block) for job in all_jobs()))
        self.assertEqual(wizard_secrets(), read)


if __name__ == "__main__":
    unittest.main()
