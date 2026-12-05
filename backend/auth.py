
import os
import httpx
from pathlib import Path
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(ENV_PATH)

BASE_URL = os.getenv("BASE_URL")
PARTICIPANT_KEY = os.getenv("PARTICIPANT_KEY")


async def login_user(login_id: str, password: str):
    headers = {
        "X-Participant-Key": PARTICIPANT_KEY
    }

    payload = {
        "login_id": login_id,
        "password": password
    }

    async with httpx.AsyncClient(timeout=15.0) as client:
        response = await client.post(
            f"{BASE_URL}/v1/auth/login",
            headers=headers,
            json=payload
        )

        response.raise_for_status()
        return response.json()
