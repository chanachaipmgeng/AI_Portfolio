#!/usr/bin/env python3
"""Verify public projects list and seeded Six-Beat case study."""

from __future__ import annotations

import sys

from verify_lib import BASE, fetch_json

SEED = "graph-rag-portfolio-platform"
BEATS = ("problemContext", "roleScope", "methodology", "lessonsLearned", "quantifiedResults")


def main() -> int:
    print(f"Checking projects at {BASE}")
    status, _, listing, _ = fetch_json("/api/v1/projects")
    assert status == 200, status
    assert listing and listing.get("total", 0) >= 4, listing
    slugs = {item.get("slug") for item in listing.get("items", [])}
    for expected in (
        "graph-rag-portfolio-platform",
        "enterprise-hr-dashboard",
        "ai-vision-detection-pipelines",
        "testing-cicd-automation",
    ):
        assert expected in slugs, f"missing project {expected}: {slugs}"

    status, _, detail, _ = fetch_json(f"/api/v1/projects/{SEED}")
    assert status == 200, status
    assert detail is not None
    for field in BEATS:
        value = detail.get(field)
        assert value, f"missing/empty {field}"
    assert isinstance(detail.get("quantifiedResults"), list) and detail["quantifiedResults"], "quantifiedResults"
    print("OK projects seed", SEED, "beats present")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
