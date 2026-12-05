# KIT Voice Assistant

KIT Voice Assistant is a React and FastAPI application for answering public
college questions and helping authenticated students and teachers access
their KIT services through chat and voice.

## Features

- Public college information, courses, documents, today's information, and
  placement drives.
- Admission guidance and course eligibility information. Application
  submission is not connected.
- Student login, profile, attendance, timetable, and leave/OD request form.
- Teacher login and pending leave/OD request review with approval and rejection.
- Voice capture and transcription through the backend's Deepgram integration,
  with spoken assistant responses.
- Student-only request controls, teacher-only request dashboard, required
  request details, and confirmation before request submission or decision.

## Technology

- Frontend: React 19 and Vite
- Backend: Python, FastAPI, and HTTPX
- Voice transcription: Deepgram API
- Text-to-speech: browser speech synthesis
- College/student/teacher data: configured KIT API

## Requirements

- Python 3.10 or newer
- Node.js and npm
- KIT API base URL and participant key
- Deepgram API key for voice transcription

## Installation

From the project root, create and activate a Python environment, then install
the backend dependencies:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install fastapi uvicorn httpx python-dotenv python-multipart
```

In another terminal, install the frontend dependencies:

```powershell
cd frontend
npm install
```

## Environment variables

Create a `.env` file in the project root. Do not commit this file.

```dotenv
BASE_URL=https://your-kit-api-host
PARTICIPANT_KEY=your-participant-key
DEEPGRAM_API_KEY=your-deepgram-api-key
```

The backend reads these variables from the root `.env`. Never put these
credentials in frontend code or expose them in a public repository.

## Run locally

Start the backend from the project root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --reload --port 8002
```

Start the frontend in a second terminal:

```powershell
cd frontend
npm run dev
```

Open the local URL printed by Vite. Its `/api` requests are proxied to the
backend at `http://127.0.0.1:8002`.

## Checks

```powershell
cd frontend
npm run lint
npm run build
```

The live KIT endpoints and microphone transcription require valid credentials,
network access, and microphone permission; they cannot be confirmed by a
local frontend build alone.
