"""Deployment entrypoint (Vercel service `api`, `main:app`)."""

from app.main import app

__all__ = ["app"]
