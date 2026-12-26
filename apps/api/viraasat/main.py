"""ASGI entry point: ``uvicorn viraasat.main:app``."""

from .api.app import create_app

app = create_app()
