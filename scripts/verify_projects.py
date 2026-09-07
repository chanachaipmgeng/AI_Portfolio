#!/usr/bin/env python3
"""Verify public projects list, browse facets, card media and seeded Six-Beat case study."""

from __future__ import annotations

import sys
import urllib.parse
from xml.etree import ElementTree

from verify_lib import BASE, fetch, fetch_json

SEED = "graph-rag-portfolio-platform"
BEATS = ("problemContext", "roleScope", "methodology", "lessonsLearned", "quantifiedResults")


def _check_media(url: str) -> None:
    """Card covers and slideshow frames must be servable and, for SVG, parseable as UTF-8 XML.

    An SVG saved as cp1252 still returns 200 but Chrome rejects it outright, so
    parse rather than trusting the status code.
    """
    status, headers, raw = fetch(urllib.parse.quote(url, safe="/:?=&%"))
    assert status == 200, f"{url} -> {status}"
    if headers.get("Content-Type", "").startswith("image/svg+xml"):
        ElementTree.fromstring(raw.decode("utf-8"))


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

    media = 0
    for item in listing.get("items", []):
        for url in [item.get("coverImageUrl"), *[shot.get("url") for shot in item.get("gallery", [])]]:
            if url and url.startswith("/"):
                _check_media(url)
                media += 1
    print(f"OK project media reachable ({media} covers/slides)")

    status, _, facets, _ = fetch_json("/api/v1/projects/facets")
    assert status == 200, status
    assert facets and facets.get("categories") and facets.get("skills"), facets
    category = facets["categories"][0]["value"]
    skill = facets["skills"][0]["slug"]
    status, _, filtered, _ = fetch_json(
        f"/api/v1/projects?category={urllib.parse.quote(category)}"
    )
    assert status == 200 and filtered is not None, status
    assert all(item.get("category") == category for item in filtered["items"]), filtered
    status, _, by_skill, _ = fetch_json(f"/api/v1/projects?skill={urllib.parse.quote(skill)}")
    assert status == 200 and by_skill and by_skill.get("total", 0) >= 1, by_skill
    print(f"OK facets categories={len(facets['categories'])} skills={len(facets['skills'])}")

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
