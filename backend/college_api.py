
import os
import uuid
import httpx
from pathlib import Path
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(ENV_PATH)

BASE_URL = os.getenv("BASE_URL")
PARTICIPANT_KEY = os.getenv("PARTICIPANT_KEY")


def get_headers(access_token=None, idempotency_key=None):
    if not BASE_URL or not PARTICIPANT_KEY:
        raise RuntimeError("Check BASE_URL and PARTICIPANT_KEY in .env")

    headers = {
        "X-Participant-Key": PARTICIPANT_KEY,
        "Accept": "application/json"
    }

    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"

    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key

    return headers


async def get_public_data(endpoint: str):
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.get(
            f"{BASE_URL}{endpoint}",
            headers=get_headers()
        )
        response.raise_for_status()
        return response.json()


async def get_protected_data(endpoint: str, access_token: str):
    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.get(
            f"{BASE_URL}{endpoint}",
            headers=get_headers(access_token)
        )
        response.raise_for_status()
        return response.json()


async def post_protected_data(
    endpoint: str,
    access_token: str,
    payload: dict,
    idempotency_key: str = None
):
    key = idempotency_key or str(uuid.uuid4())

    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.post(
            f"{BASE_URL}{endpoint}",
            headers=get_headers(access_token, key),
            json=payload
        )
        response.raise_for_status()
        return response.json()
