#!/usr/bin/env python3
"""Verify admin login and project sync status surface."""

from __future__ import annotations

import os
import sys

from verify_lib import BASE, fetch_json

ALLOWED_STATUS = {"PENDING", "SYNCED", "FAILED"}


def main() -> int:
    print(f"Checking admin sync at {BASE}")
    email = os.environ.get("ADMIN_EMAIL", "admin@example.com")
    password = os.environ.get("ADMIN_PASSWORD", "change-me")

    status, _, login, raw = fetch_json(
        "/api/v1/admin/auth/login",
        method="POST",
        payload={"email": email, "password": password},
    )
    assert status == 200, f"login failed {status} {raw!r}"
    assert login and login.get("accessToken"), login
    token = login["accessToken"]
    auth = {"Authorization": f"Bearer {token}"}

    status, _, listing, _ = fetch_json("/api/v1/admin/projects", headers=auth)
    assert status == 200, status
    items = (listing or {}).get("items") or []
    assert items, "admin project list empty"
    for item in items:
        sync = item.get("neo4jSyncStatus")
        assert sync in ALLOWED_STATUS, f"unexpected sync status {sync}"

    project_id = items[0]["id"]
    status, _, logs, _ = fetch_json(f"/api/v1/admin/projects/{project_id}/sync-logs", headers=auth)
    assert status == 200, status
    assert isinstance(logs, list), logs
    print(f"OK admin login; projects={len(items)}; sync_logs={len(logs)} for {project_id}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
