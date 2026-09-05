#!/usr/bin/env python3
"""Verify graph workspace contract (metrics pre-computed)."""

from __future__ import annotations

import sys

from verify_lib import BASE, fetch_json


def main() -> int:
    print(f"Checking graph workspace at {BASE}")
    status, _, data, _ = fetch_json("/api/v1/graph/workspace")
    assert status == 200, status
    assert data is not None
    nodes = data.get("nodes") or []
    edges = data.get("edges") or []
    assert isinstance(nodes, list) and isinstance(edges, list)
    assert len(nodes) > 0, "expected at least one node after seed sync"
    sample = nodes[0]
    for key in ("id", "label", "size", "color"):
        assert key in sample, f"node missing {key}: {sample}"
    # Metrics may be null on some node types; at least one node should carry them.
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
    print(
        f"OK graph nodes={len(nodes)} edges={len(edges)} "
        f"metrics_nodes={len(with_metrics)} layout_nodes={len(with_layout)}"
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
