
import httpx
from fastapi import FastAPI, HTTPException, Header
from pydantic import BaseModel

from college_api import (
    get_public_data,
    get_protected_data,
    post_protected_data
)
from auth import login_user
from voice import router as voice_router

app = FastAPI(title="KIT Voice Assistant", version="1.0.0")
app.include_router(voice_router)


# ---------------- REQUEST MODELS ----------------

class LoginRequest(BaseModel):
    login_id: str
    password: str


class LeaveRequest(BaseModel):
    type: str
    from_date: str
    to_date: str
    half_day: bool = False
    reason: str
    event_name: str = ""


class ApprovalRequest(BaseModel):
    comment: str = "Approved by advisor."


class RejectionRequest(BaseModel):
    reason: str


# ---------------- AUTHENTICATION ----------------

def extract_token(authorization):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Authentication required")

    return authorization.split(" ", 1)[1]


# ---------------- BASIC ROUTES ----------------

@app.get("/")
def home():
    return {"message": "KIT Voice Assistant is running"}


@app.get("/health")
def health():
    return {"status": "healthy"}


# ---------------- PUBLIC COLLEGE DATA ----------------

async def safe_public(endpoint):
    try:
        return await get_public_data(endpoint)
    except Exception:
        raise HTTPException(502, "College API unavailable")


@app.get("/college")
async def college():
    return await safe_public("/v1/college")


@app.get("/courses")
async def courses():
    return await safe_public("/v1/courses")


@app.get("/today")
async def today():
    return await safe_public("/v1/today")


@app.get("/documents")
async def documents():
    return await safe_public("/v1/documents")


@app.get("/placements")
async def placements():
    return await safe_public("/v1/placements/drives")


# ---------------- LOGIN ----------------

@app.post("/login")
async def login(request: LoginRequest):
    try:
        return await login_user(request.login_id, request.password)
    except httpx.HTTPStatusError as error:
        if error.response.status_code in (400, 401, 403):
            raise HTTPException(401, "Invalid login credentials.") from error
        raise HTTPException(502, "Login service unavailable.") from error
    except httpx.RequestError as error:
        raise HTTPException(502, "Login service unavailable.") from error
    except Exception as error:
        raise HTTPException(502, "Login service unavailable.") from error


# ---------------- STUDENT PROFILE ----------------

@app.get("/me")
async def me(authorization: str = Header(default=None)):
    token = extract_token(authorization)

    try:
        return await get_protected_data("/v1/me", token)
    except Exception:
        raise HTTPException(502, "Profile service unavailable")


@app.get("/timetable")
async def timetable(authorization: str = Header(default=None)):
    token = extract_token(authorization)

    try:
        return await get_protected_data("/v1/me/timetable", token)
    except Exception:
        raise HTTPException(502, "Timetable service unavailable")


@app.get("/attendance")
async def attendance(authorization: str = Header(default=None)):
    token = extract_token(authorization)

    try:
        return await get_protected_data("/v1/me/attendance", token)
    except Exception:
        raise HTTPException(502, "Attendance service unavailable")


# ---------------- STUDENT LEAVE / OD SUBMISSION ----------------

@app.post("/leave-request")
async def leave_request(
    request: LeaveRequest,
    authorization: str = Header(default=None)
):
    token = extract_token(authorization)

    try:
        return await post_protected_data(
            "/v1/me/requests",
            token,
            request.model_dump()
        )
    except Exception:
        raise HTTPException(502, "Leave/OD request submission failed")


# ---------------- TEACHER: VIEW REQUESTS ----------------

@app.get("/teacher/requests")
async def teacher_requests(
    status: str = "pending",
    authorization: str = Header(default=None)
):
    token = extract_token(authorization)

    try:
        endpoint = f"/v1/teacher/requests?status={status}"

        return await get_protected_data(endpoint, token)

    except Exception:
        raise HTTPException(502, "Could not fetch teacher requests")


# ---------------- TEACHER: APPROVE REQUEST ----------------

@app.post("/teacher/requests/{request_id}/approve")
async def approve_request(
    request_id: int,
    request: ApprovalRequest,
    authorization: str = Header(default=None)
):
    token = extract_token(authorization)

    try:
        endpoint = f"/v1/teacher/requests/{request_id}/approve"

        return await post_protected_data(
            endpoint,
            token,
            request.model_dump()
        )

    except Exception:
        raise HTTPException(502, "Request approval failed")


# ---------------- TEACHER: REJECT REQUEST ----------------

@app.post("/teacher/requests/{request_id}/reject")
async def reject_request(
    request_id: int,
    request: RejectionRequest,
    authorization: str = Header(default=None)
):
    token = extract_token(authorization)

    try:
        endpoint = f"/v1/teacher/requests/{request_id}/reject"

        return await post_protected_data(
            endpoint,
            token,
            request.model_dump()
        )

    except Exception:
        raise HTTPException(502, "Request rejection failed")
