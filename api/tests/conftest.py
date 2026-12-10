import os
import uuid

os.environ["SILO_DATABASE_URL"] = os.environ.get("SILO_TEST_DATABASE_URL", "postgresql+psycopg://silo:silo@localhost:5477/silo_test")

import pytest
from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.main import app
from app.models import Organization


def email(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}@test.silo"


def account(roles: list[str], wilaya: int = 16, verify: bool = True) -> TestClient:
    c = TestClient(app)
    r = c.post("/api/auth/register", json={"email": email(roles[0]), "password": "password123", "name": "Test User",
                                           "orgName": f"Org {roles[0]}", "wilaya": wilaya, "roles": roles})
    assert r.status_code == 200, r.text
    c.session = r.json()
    if verify and c.session["org"]:
        with SessionLocal() as db:
            db.get(Organization, c.session["org"]["id"]).verification = "VERIFIED"
            db.commit()
    return c


@pytest.fixture
def make():
    return account
