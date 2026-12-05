
import os
import httpx

from fastapi import APIRouter, UploadFile, File, HTTPException
from dotenv import load_dotenv
from pathlib import Path

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(ENV_PATH)

router = APIRouter()

DEEPGRAM_API_KEY = os.getenv("DEEPGRAM_API_KEY")


@router.post("/transcribe")
async def transcribe_audio(audio: UploadFile = File(...)):

    if not DEEPGRAM_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="Deepgram API key is missing"
        )

    audio_data = await audio.read()

    if not audio_data:
        raise HTTPException(
            status_code=400,
            detail="No audio received"
        )

    headers = {
        "Authorization": f"Token {DEEPGRAM_API_KEY}",
        "Content-Type": audio.content_type or "audio/webm"
    }

    params = {
        "model": "nova-3",
        "smart_format": "true",
        "language": "en"
    }

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                "https://api.deepgram.com/v1/listen",
                headers=headers,
                params=params,
                content=audio_data
            )

            response.raise_for_status()
            result = response.json()

        transcript = (
            result.get("results", {})
            .get("channels", [{}])[0]
            .get("alternatives", [{}])[0]
            .get("transcript", "")
        )

        return {"transcript": transcript}

    except httpx.HTTPStatusError as error:
        raise HTTPException(
            status_code=502,
            detail=f"Deepgram error: {error.response.text}"
        )
    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Could not connect to Deepgram"
        )
