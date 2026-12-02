"""Keeps secrets out of Git: scans the files Git tracks for the shapes real keys have."""
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# The shape of a real key, not the word "key": long random tails only, so documentation that mentions
# `sk_test_...` or `AIza` as an example does not trip it.
PATTERNS = {
    "private key": re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY"),
    "Stripe live or test secret key": re.compile(r"\b[sr]k_(?:live|test)_[A-Za-z0-9]{20,}"),
    "Stripe webhook secret": re.compile(r"\bwhsec_[A-Za-z0-9]{20,}"),
    "Google API key": re.compile(r"\bAIza[A-Za-z0-9_-]{35}\b"),
    "Mercado Pago access token": re.compile(r"\bAPP_USR-[0-9]{8,}-[0-9]{6}-[0-9a-f]{20,}"),
    "GitHub token": re.compile(r"\b(?:ghp|gho|ghs|ghu)_[A-Za-z0-9]{36,}"),
    "AWS access key id": re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    "Slack token": re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}"),
    "JWT": re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}"),
}

# Files that hold example secrets on purpose, and why.
ALLOWED = {
    # The tests of the redactor feed it fake keys to prove they are caught; this file does the same.
    "apps/api-tasks/src/privacy/privacy.spec.ts",
    "tests/test_secrets.py",
}
SKIP_SUFFIXES = {".png", ".jpg", ".jpeg", ".gif", ".ico", ".webp", ".pdf", ".woff", ".woff2", ".lock"}
SKIP_NAMES = {"pnpm-lock.yaml"}


def tracked_files():
    out = subprocess.run(
        ["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True
    ).stdout.decode()
    return [ROOT / name for name in out.split("\0") if name]


class SecretsTests(unittest.TestCase):
    def test_no_tracked_file_holds_a_real_looking_secret(self):
        found = []
        for path in tracked_files():
            rel = path.relative_to(ROOT).as_posix()
            if rel in ALLOWED or path.suffix in SKIP_SUFFIXES or path.name in SKIP_NAMES:
                continue
            if not path.is_file():
                continue
            try:
                text = path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            for label, pattern in PATTERNS.items():
                if pattern.search(text):
                    found.append(f"{rel}: {label}")
        self.assertEqual(found, [])

    def test_no_environment_file_is_tracked(self):
        names = [p.name for p in tracked_files()]
        real = [n for n in names if n == ".env" or (n.startswith(".env.") and n != ".env.example")]
        self.assertEqual(real, [])

    def test_env_is_ignored_by_git(self):
        ignored = (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
        self.assertIn(".env", ignored)

    def test_the_example_env_holds_only_placeholders_for_secrets(self):
        text = (ROOT / ".env.example").read_text(encoding="utf-8")
        loose = []
        for line in text.splitlines():
            match = re.match(
                r"^#?\s*([A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|ENCRYPTION_KEY)[A-Z0-9_]*)=(.*)$", line
            )
            if not match:
                continue
            value = match.group(2).strip()
            if value and value not in {"change-me", "changeme"} and not value.startswith("<"):
                loose.append(f"{match.group(1)}={value}")
        self.assertEqual(loose, [])

    def test_the_scan_does_catch_a_key(self):
        sample = "key = 'sk_live_" + "a1B2c3D4e5F6g7H8i9J0k1L2'"
        self.assertTrue(PATTERNS["Stripe live or test secret key"].search(sample))
        self.assertFalse(PATTERNS["Stripe live or test secret key"].search("use sk_test_... here"))


if __name__ == "__main__":
    unittest.main()
