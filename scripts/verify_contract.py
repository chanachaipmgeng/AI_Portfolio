#!/usr/bin/env python3
"""Verify contracts/openapi.yaml still matches the schema FastAPI actually serves.

The YAML contract is hand-written (ADR: it is the source of truth for web + api), so
it drifts silently whenever a Pydantic model gains a field. This walks both documents
in parallel and reports property-name differences per operation.

Naming differences are expected and normalised rather than reported:
  * path params      /projects/{project_id}   vs  /projects/{projectId}
  * schema names     SkillOut / ProfilePayload-Input  vs  Skill / ProfilePayload
Only the *shape* (which properties exist where) has to agree.

Requires the API to expose /openapi.json, i.e. APP_ENV != production.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

import yaml

from verify_lib import BASE, fetch

ROOT = Path(__file__).resolve().parents[1]
CONTRACT = ROOT / "contracts" / "openapi.yaml"

# Properties FastAPI generates that the curated contract intentionally omits.
IGNORED_PROPS = {"detail"}


def _norm_path(path: str) -> str:
    """/api/v1/projects/{project_id} -> /projects/{}"""
    without_prefix = path[len("/api/v1") :] if path.startswith("/api/v1") else path
    return re.sub(r"\{[^}]+\}", "{}", without_prefix)


def _resolve(doc: dict, node: Any, seen: set[str]) -> dict:
    """Follow $ref / allOf / anyOf until we have something with properties."""
    if not isinstance(node, dict):
        return {}
    ref = node.get("$ref")
    if ref:
        name = ref.rsplit("/", 1)[-1]
        if name in seen:
            return {}
        return _resolve(doc, doc["components"]["schemas"].get(name, {}), seen | {name})

    merged: dict[str, Any] = {"properties": dict(node.get("properties") or {})}
    for branch in (node.get("allOf") or []) + (node.get("anyOf") or []) + (node.get("oneOf") or []):
        part = _resolve(doc, branch, seen)
        merged["properties"].update(part.get("properties") or {})
        if part.get("items") and not merged.get("items"):
            merged["items"] = part["items"]
    if node.get("items"):
        merged["items"] = node["items"]
    if not merged["properties"] and merged.get("items"):
        merged = _resolve(doc, merged["items"], seen)
    return merged


def _compare(live_doc, live_node, spec_doc, spec_node, where: str, problems: list[str], depth=0):
    if depth > 6:
        return
    live = _resolve(live_doc, live_node, set())
    spec = _resolve(spec_doc, spec_node, set())
    lp = set(live.get("properties") or {}) - IGNORED_PROPS
    sp = set(spec.get("properties") or {}) - IGNORED_PROPS
    if not lp and not sp:
        return
    missing, extra = sorted(lp - sp), sorted(sp - lp)
    if missing:
        problems.append(f"{where}: contract missing {missing}")
    if extra:
        problems.append(f"{where}: contract has undocumented {extra}")
    for name in sorted(lp & sp):
        _compare(
            live_doc,
            live["properties"][name],
            spec_doc,
            spec["properties"][name],
            f"{where}.{name}",
            problems,
            depth + 1,
        )


def _body(doc: dict, operation: dict) -> Any:
    content = (operation.get("requestBody") or {}).get("content") or {}
    for media in ("application/json", "multipart/form-data"):
        if media in content:
            return content[media].get("schema")
    return None


def _response(doc: dict, operation: dict) -> Any:
    for code, resp in (operation.get("responses") or {}).items():
        if str(code).startswith("2"):
            content = resp.get("content") or {}
            if "application/json" in content:
                return content["application/json"].get("schema")
    return None


def main() -> int:
    print(f"Checking contract drift at {BASE}")
    status, _, raw = fetch("/openapi.json")
    if status == 404:
        # APP_ENV=production hides the generated spec; nothing to diff against.
        print("SKIP /openapi.json disabled (APP_ENV=production)")
        return 0
    assert status == 200, f"/openapi.json -> {status}"
    live = json.loads(raw.decode("utf-8"))
    spec = yaml.safe_load(CONTRACT.read_text(encoding="utf-8"))

    live_ops = {
        (_norm_path(path), method): op
        for path, item in live["paths"].items()
        for method, op in item.items()
    }
    spec_ops = {
        (_norm_path(path), method): op
        for path, item in spec["paths"].items()
        for method, op in item.items()
    }

    undocumented = sorted(live_ops.keys() - spec_ops.keys())
    stale = sorted(spec_ops.keys() - live_ops.keys())
    assert not undocumented, f"served but missing from contract: {undocumented}"
    assert not stale, f"documented but not served: {stale}"

    problems: list[str] = []
    for key in sorted(live_ops.keys() & spec_ops.keys()):
        path, method = key
        live_op, spec_op = live_ops[key], spec_ops[key]
        for label, picker in (("body", _body), ("response", _response)):
            live_schema, spec_schema = picker(live, live_op), picker(spec, spec_op)
            if live_schema and spec_schema:
                _compare(live, live_schema, spec, spec_schema, f"{method.upper()} {path} {label}", problems)

    assert not problems, "OpenAPI drift:\n  " + "\n  ".join(problems)
    print(f"OK contract in sync ({len(live_ops)} operations)")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
