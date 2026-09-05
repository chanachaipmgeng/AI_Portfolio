#!/usr/bin/env python3
"""Verify graph workspace contract (metrics pre-computed)."""

from __future__ import annotations

import sys
import time

from verify_lib import BASE, fetch_json


def _check_workspace(data: dict) -> tuple[int, int, int, int]:
    nodes = data.get("nodes") or []
    edges = data.get("edges") or []
    assert isinstance(nodes, list) and isinstance(edges, list)
    assert len(nodes) > 0, "expected at least one node after seed sync"
    sample = nodes[0]
    for key in ("id", "label", "size", "color"):
        assert key in sample, f"node missing {key}: {sample}"
    with_metrics = [
        n
        for n in nodes
        if n.get("degreeCentrality") is not None or n.get("leidenCommunity") is not None
    ]
    assert with_metrics, "expected degreeCentrality/leidenCommunity on some nodes"
    with_layout = [
        n
        for n in nodes
        if isinstance(n.get("x"), (int, float)) and isinstance(n.get("y"), (int, float))
    ]
    assert with_layout, "expected server layout x/y on some nodes"
    return len(nodes), len(edges), len(with_metrics), len(with_layout)


def main() -> int:
    print(f"Checking graph workspace at {BASE}")
    last_error: Exception | None = None
    # Seed sync can still finish shortly after health becomes ok in CI.
    for attempt in range(1, 13):
        status, _, data, _ = fetch_json("/api/v1/graph/workspace")
        assert status == 200, status
        assert data is not None
        try:
            nodes, edges, metrics_nodes, layout_nodes = _check_workspace(data)
            print(
                f"OK graph nodes={nodes} edges={edges} "
                f"metrics_nodes={metrics_nodes} layout_nodes={layout_nodes}"
            )
            return 0
        except AssertionError as exc:
            last_error = exc
            print(f"  attempt {attempt}: {exc}; waiting for sync/metrics…")
            time.sleep(5)
    assert last_error is not None
    raise last_error


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
