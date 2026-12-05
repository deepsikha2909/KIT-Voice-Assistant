import os
import httpx
from dotenv import load_dotenv

load_dotenv("../.env")

url = os.getenv("BASE_URL") + "/v1/college"
key = os.getenv("PARTICIPANT_KEY")

print("Base URL loaded:", bool(os.getenv("BASE_URL")))
print("Participant key loaded:", bool(key))
print("Key length:", len(key) if key else 0)

response = httpx.get(
    url,
    headers={"X-Participant-Key": key},
    timeout=15
)

print("HTTP Status:", response.status_code)
print("Response:", response.text[:500])