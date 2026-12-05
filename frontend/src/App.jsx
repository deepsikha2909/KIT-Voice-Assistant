
import { useState, useRef } from "react";
import "./App.css";

function App() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("");

  // Login
  const [showLogin, setShowLogin] = useState(false);
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [userProfile, setUserProfile] = useState(null);
  const [userRole, setUserRole] = useState("");

  // Teacher dashboard
  const [teacherRequests, setTeacherRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestActionLoading, setRequestActionLoading] = useState(null);
  const [teacherError, setTeacherError] = useState("");
  const [rejectionReasons, setRejectionReasons] = useState({});

  // Student Leave / OD form
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [leaveType, setLeaveType] = useState("leave");
  const [leaveFromDate, setLeaveFromDate] = useState("");
  const [leaveToDate, setLeaveToDate] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [eventName, setEventName] = useState("");
  const [halfDay, setHalfDay] = useState(false);
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveMessage, setLeaveMessage] = useState("");

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const audioChunksRef = useRef([]);

  // API helper
  const getApiResponse = async (endpoint, token = null) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`/api${endpoint}`, { headers });
    if (!response.ok) {
      throw new Error(`API request failed (${response.status})`);
    }
    return response.json();
  };

  // Format API data
  const formatData = (data) => {
    if (data === null || data === undefined) {
      return "I don't have that information available right now.";
    }

    if (typeof data === "string") {
      try {
        return formatData(JSON.parse(data));
      } catch {
        return data;
      }
    }

    const formatLabel = (key) =>
      key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

    const formatValue = (key, value) => {
      if (value === null || value === undefined) return "Not available";

      if (key.toLowerCase().includes("fee") || key.toLowerCase().includes("amount")) {
        const amount = Number(value);
        return Number.isNaN(amount)
          ? String(value)
          : `₹${amount.toLocaleString("en-IN")}`;
      }

      if (typeof value === "boolean") return value ? "Yes" : "No";
      if (Array.isArray(value)) return value.map((item) => formatData(item)).join("\n");
      if (typeof value === "object") return formatData(value);
      return String(value);
    };

    if (Array.isArray(data)) {
      if (!data.length) return "There is no information available at the moment.";

      return data.map((item, index) => {
        if (item === null || typeof item !== "object") {
          return `${index + 1}. ${String(item)}`;
        }

        const title =
          item.name ||
          item.title ||
          item.course_name ||
          item.document_name ||
          `Item ${index + 1}`;

        const details = Object.entries(item)
          .filter(([key]) => !["id", "code"].includes(key))
          .map(([key, value]) => `${formatLabel(key)}: ${formatValue(key, value)}`)
          .join("\n");

        return `${index + 1}. ${title}\n${details}`;
      }).join("\n\n");
    }

    if (typeof data === "object") {
      return Object.entries(data)
        .filter(([key]) => !["id", "code"].includes(key))
        .map(([key, value]) => `${formatLabel(key)}: ${formatValue(key, value)}`)
        .join("\n");
    }

    return String(data);
  };

  // Find nested API fields
  const findField = (data, fieldNames) => {
    if (!data || typeof data !== "object") return undefined;

    for (const [key, value] of Object.entries(data)) {
      if (fieldNames.includes(key) && value !== null && value !== undefined) {
        return value;
      }
    }

    for (const value of Object.values(data)) {
      if (value && typeof value === "object") {
        const found = findField(value, fieldNames);
        if (found !== undefined) return found;
      }
    }

    return undefined;
  };

  // Load teacher's pending requests
  const loadTeacherRequests = async (token = accessToken, role = userRole) => {
    if (!token || role !== "Teacher") return;

    try {
      setRequestsLoading(true);
      setTeacherError("");

      const data = await getApiResponse(
        "/teacher/requests?status=pending",
        token
      );

      const rows = Array.isArray(data)
        ? data
        : Array.isArray(data?.value)
        ? data.value
        : Array.isArray(data?.requests)
        ? data.requests
        : [];

      setTeacherRequests(rows);
    } catch (error) {
      setTeacherError(error.message || "Unable to load pending requests.");
    } finally {
      setRequestsLoading(false);
    }
  };

  // Approve or reject a teacher request
  const decideTeacherRequest = async (requestId, decision) => {
    if (!accessToken || userRole !== "Teacher") return;

    const reason = (rejectionReasons[requestId] || "").trim();

    if (decision === "reject" && !reason) {
      setTeacherError("Please enter a rejection reason before rejecting the request.");
      return;
    }

    const confirmation = decision === "approve"
      ? `Approve request #${requestId}?`
      : `Reject request #${requestId} with this reason?\n\n${reason}`;
    if (!window.confirm(confirmation)) return;

    try {
      setRequestActionLoading(`${requestId}-${decision}`);
      setTeacherError("");

      const response = await fetch(
        `/api/teacher/requests/${requestId}/${decision}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(
            decision === "approve"
              ? { comment: "Approved by advisor." }
              : { reason }
          ),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.detail ||
          result.error?.message ||
          `Unable to ${decision} request (${response.status}).`
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `Request #${requestId} ${decision === "approve" ? "approved" : "rejected"} successfully.`,
        },
      ]);

      await loadTeacherRequests();
    } catch (error) {
      setTeacherError(error.message || `Unable to ${decision} request.`);
    } finally {
      setRequestActionLoading(null);
    }
  };

  // Student Leave / OD submission
  const submitLeaveRequest = async (event) => {
    event.preventDefault();

    if (!accessToken || userRole !== "Student") {
      setLeaveMessage("Please log in as a student first.");
      return;
    }

    if (
      !leaveFromDate ||
      !leaveToDate ||
      !leaveReason.trim() ||
      (leaveType === "on_duty" && !eventName.trim())
    ) {
      setLeaveMessage(
        leaveType === "on_duty"
          ? "Please provide the dates, event name, and reason."
          : "Please provide the dates and reason."
      );
      return;
    }

    if (leaveToDate < leaveFromDate) {
      setLeaveMessage("To date cannot be earlier than from date.");
      return;
    }

    const requestDescription = leaveType === "on_duty" ? "OD" : "leave";
    if (
      !window.confirm(
        `Submit this ${requestDescription} request for ${leaveFromDate} to ${leaveToDate}?`
      )
    ) {
      return;
    }

    try {
      setLeaveSubmitting(true);
      setLeaveMessage("");

      const response = await fetch("/api/leave-request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          type: leaveType,
          from_date: leaveFromDate,
          to_date: leaveToDate,
          half_day: halfDay,
          reason: leaveReason.trim(),
          event_name: leaveType === "on_duty" ? eventName.trim() : "",
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.detail ||
          result.error?.message ||
          `Submission failed (${response.status}).`
        );
      }

      setLeaveMessage("Your request has been submitted successfully.");
      setLeaveFromDate("");
      setLeaveToDate("");
      setLeaveReason("");
      setEventName("");
      setHalfDay(false);
      setShowLeaveForm(false);
    } catch (error) {
      setLeaveMessage(error.message || "Unable to submit your request.");
    } finally {
      setLeaveSubmitting(false);
    }
  };

  // Login
  const handleLogin = async (event) => {
    event.preventDefault();

    if (!loginId.trim() || !password.trim()) {
      setLoginError("Please enter both Login ID and Password.");
      return;
    }

    try {
      setLoginLoading(true);
      setLoginError("");

      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login_id: loginId.trim(),
          password,
        }),
      });

      const loginData = await response.json();

      if (!response.ok) {
        throw new Error(
          loginData.detail ||
          loginData.message ||
          "Invalid login credentials."
        );
      }

      const token =
        loginData.access_token ||
        loginData.token ||
        loginData.data?.access_token ||
        loginData.data?.token;

      if (!token) {
        throw new Error("Login response did not contain an access token.");
      }

      const loginUser = loginData.user || loginData.data?.user || {};
      let profile = loginUser;

      try {
        const profileResponse = await getApiResponse("/me", token);
        profile = {
          ...loginUser,
          ...(profileResponse.user || profileResponse),
        };
      } catch (profileError) {
        console.warn("Could not load extended profile:", profileError);
      }

      setAccessToken(token);
      setUserProfile(profile);

      const roleValue = String(
        profile.role ||
        profile.user_role ||
        profile.user_type ||
        profile.account_type ||
        loginUser.role ||
        ""
      ).toLowerCase();

      let detectedRole = "User";

      if (roleValue.includes("student")) {
        detectedRole = "Student";
      } else if (
        roleValue.includes("teacher") ||
        roleValue.includes("faculty")
      ) {
        detectedRole = "Teacher";
      }

      setUserRole(detectedRole);

      if (detectedRole === "Teacher") {
        await loadTeacherRequests(token, detectedRole);
      }

      setShowLogin(false);
      setLoginId("");
      setPassword("");

      const welcomeName =
        profile.full_name ||
        profile.name ||
        profile.login_id ||
        loginUser.full_name ||
        loginId;

      const welcomeMessage =
        `Welcome ${welcomeName}! You are logged in as ${detectedRole}.\n\n` +
        "You can now ask me about your profile, attendance, timetable, and other available college information.";

      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: welcomeMessage },
      ]);

      speakResponse(welcomeMessage);
    } catch (error) {
      console.error("Login error:", error);
      setAccessToken("");
      setUserProfile(null);
      setUserRole("");
      setLoginError(error.message || "Unable to log in. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  };

  // Logout
  const handleLogout = () => {
    setAccessToken("");
    setUserProfile(null);
    setUserRole("");
    setTeacherRequests([]);
    setTeacherError("");

    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        text: "You have been logged out. You can still ask me public questions about KIT.",
      },
    ]);

    window.speechSynthesis?.cancel();
  };

  // Text-to-speech
  const speakResponse = (text) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();

      const speech = new SpeechSynthesisUtterance(text);
      speech.lang = "en-IN";
      speech.rate = 1;

      window.speechSynthesis.speak(speech);
    }
  };

  // Generate assistant answer
  const getAnswer = async (question) => {
    const q = question.toLowerCase();

    try {
      if (/\bod\b|\bon[-\s]?duty\b/i.test(question)) {
        if (!accessToken) {
          return "Please log in as a student to start an OD request.";
        }
        if (userRole !== "Student") {
          return "OD requests can only be submitted by a student account.";
        }

        setLeaveType("on_duty");
        setShowLeaveForm(true);
        setLeaveMessage("");
        return "I opened the OD request form. Please provide the dates, event name, and reason; I will ask you to confirm before submitting.";
      }

      if (/\b(apply|submit|request|need)\b.*\bleave\b/i.test(question)) {
        if (!accessToken) {
          return "Please log in as a student to start a leave request.";
        }
        if (userRole !== "Student") {
          return "Leave requests can only be submitted by a student account.";
        }

        setLeaveType("leave");
        setShowLeaveForm(true);
        setLeaveMessage("");
        return "I opened the leave request form. Please provide the dates and reason; I will ask you to confirm before submitting.";
      }

      // Attendance
      if (q.includes("attendance")) {
        if (!accessToken || userRole !== "Student") {
          return "Please log in as a student to access your personal attendance information.";
        }

        const data = await getApiResponse("/attendance", accessToken);

        const attended = findField(data, ["classes_attended"]);
        const od = findField(data, ["classes_od"]);
        const absent = findField(data, ["classes_absent"]);
        const percentage = findField(data, ["percentage"]);

        if (
          attended !== undefined ||
          od !== undefined ||
          absent !== undefined ||
          percentage !== undefined
        ) {
          return `Here is your attendance summary:

Classes Attended: ${attended ?? "Not available"}
OD Classes: ${od ?? "Not available"}
Classes Absent: ${absent ?? "Not available"}
Attendance Percentage: ${percentage ?? "Not available"}%

Would you like to know anything else about your attendance?`;
        }

        return `Here is your attendance information:\n\n${formatData(data)}`;
      }

      // Timetable
      if (
        q.includes("timetable") ||
        q.includes("class schedule") ||
        q.includes("class timing")
      ) {
        if (!accessToken || userRole !== "Student") {
          return "Please log in as a student to access your personal timetable.";
        }

        const data = await getApiResponse("/timetable", accessToken);
        return `Here is your timetable:\n\n${formatData(data)}`;
      }

      // Profile
      if (
        q.includes("my profile") ||
        q.includes("my details") ||
        q.includes("who am i")
      ) {
        if (!accessToken) {
          return "Please log in to view your personal profile.";
        }

        return `Here are your profile details:\n\n${formatData(userProfile)}`;
      }

      // Courses
      if (
        q.includes("course") ||
        q.includes("program") ||
        q.includes("department")
      ) {
        const data = await getApiResponse("/courses");

        if (!Array.isArray(data) || data.length === 0) {
          return "Sorry, there are no courses available at the moment.";
        }

        const courseDetails = data.map((course, index) => {
          const name =
            course.name ||
            course.course_name ||
            `Course ${index + 1}`;

          const department = course.department || "Not available";
          const eligibility = course.min_12th_percent ?? "Not available";

          const annualFee =
            course.annual_fee !== undefined
              ? `₹${Number(course.annual_fee).toLocaleString("en-IN")}`
              : "Not available";

          const hostelFee =
            course.hostel_fee !== undefined
              ? `₹${Number(course.hostel_fee).toLocaleString("en-IN")}`
              : "Not available";

          const seats = course.seats ?? "Not available";

          return `${index + 1}. ${name}
   Department: ${department}
   Eligibility: ${eligibility}% in 12th
   Annual Fee: ${annualFee}
   Hostel Fee: ${hostelFee}
   Available Seats: ${seats}`;
        }).join("\n\n");

        return `KIT currently offers ${data.length} undergraduate engineering programs.

${courseDetails}

Would you like to know more about the eligibility or fees for any particular course?`;
      }

      // Placements
      if (
        q.includes("placement") ||
        q.includes("job") ||
        q.includes("drive")
      ) {
        const data = await getApiResponse("/placements");
        return `Here is the latest placement information available from KIT:\n\n${formatData(data)}\n\nWould you like to know more about any particular placement drive?`;
      }

      // Today's information
      if (
        q.includes("today") ||
        q.includes("date") ||
        q.includes("event")
      ) {
        const data = await getApiResponse("/today");
        return `Here's the latest information for today:\n\n${formatData(data)}`;
      }

      // College documents
      if (
        q.includes("document") ||
        q.includes("handbook") ||
        q.includes("brochure") ||
        q.includes("notes") ||
        q.includes("circular")
      ) {
        const data = await getApiResponse("/documents");
        return `Here are the college documents currently available:\n\n${formatData(data)}\n\nWould you like information about a particular document?`;
      }

      // Admissions
      if (
        q.includes("admission") ||
        q.includes("apply") ||
        q.includes("application")
      ) {
        return "I'd be happy to help you with admissions at KIT! You can explore the available engineering programs and their eligibility requirements. The online application submission feature is not connected yet.";
      }

      // College information
      if (
        q.includes("college") ||
        q.includes("about kit") ||
        q.includes("institute") ||
        q.includes("campus")
      ) {
        const data = await getApiResponse("/college");
        return `Sure! Here's some information about Knotopian Institute of Technology:\n\n${formatData(data)}\n\nFeel free to ask me about courses, admissions, or placements.`;
      }

      // Default response
      const data = await getApiResponse("/college");

      return `I'm your KIT college assistant, and I'm here to help!

I can assist you with courses, admissions, placements, college information, and available documents.

${
  accessToken
    ? "As a logged-in user, you can also ask about your profile, attendance, and timetable."
    : "Log in to access personal student or teacher information."
}

Here's some information about KIT:

${formatData(data)}

What would you like to know?`;
    } catch (error) {
      console.error("API error:", error);
      return "I'm sorry, I'm unable to retrieve that information right now. Please try again in a moment.";
    }
  };

  // Send message
  const sendMessage = async (text = message) => {
    if (!text.trim() || loading) return;

    const userQuestion = text.trim();

    setMessages((prev) => [
      ...prev,
      { role: "user", text: userQuestion },
    ]);

    setMessage("");
    setLoading(true);

    try {
      const answer = await getAnswer(userQuestion);

      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: answer },
      ]);

      speakResponse(answer);
    } finally {
      setLoading(false);
    }
  };

  // Deepgram transcription
  const transcribeAudio = async (audioBlob) => {
    try {
      setTranscribing(true);
      setVoiceStatus("Transcribing your voice...");

      const formData = new FormData();
      formData.append("audio", audioBlob, "recording.webm");

      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Transcription failed");
      }

      const data = await response.json();
      const transcript = data.transcript?.trim();

      if (!transcript) {
        setVoiceStatus("I couldn't hear that clearly. Please try again.");
        return;
      }

      setVoiceStatus(`You said: ${transcript}`);
      await sendMessage(transcript);
      setVoiceStatus("Voice interaction completed.");
    } catch (error) {
      console.error("Transcription error:", error);
      setVoiceStatus(`Voice error: ${error.message}`);
    } finally {
      setTranscribing(false);
    }
  };

  // Microphone recording
  const toggleRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      setVoiceStatus("Processing your recording.");
      return;
    }

    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder
    ) {
      setVoiceStatus("Your browser does not support microphone recording.");
      return;
    }

    try {
      window.speechSynthesis?.cancel();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      streamRef.current = stream;
      audioChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });

        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        if (audioBlob.size > 0) {
          await transcribeAudio(audioBlob);
        } else {
          setVoiceStatus("No audio recorded. Please try again.");
        }
      };

      recorder.start();
      setRecording(true);
      setVoiceStatus("Listening... Speak your question.");
    } catch (error) {
      console.error("Microphone error:", error);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setRecording(false);
      setVoiceStatus("Microphone access denied. Please allow microphone permission.");
    }
  };

  return (
    <div className="app">
      <header className="navbar">
        <div className="brand">
          <div className="brand-icon">K</div>
          <div>
            <h2>KIT Assistant</h2>
            <span>Knotopian Institute of Technology</span>
          </div>
        </div>

        <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
          {accessToken ? (
            <>
              <span>
                {userProfile?.full_name ||
                  userProfile?.name ||
                  userProfile?.login_id ||
                  "User"}
                {" · "}
                {userRole}
              </span>
              <button className="login-btn" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <button
              className="login-btn"
              onClick={() => {
                setLoginError("");
                setShowLogin(true);
              }}
            >
              Student / Teacher Login
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        <div className="status">
          <span className="status-dot"></span>
          AI ASSISTANT ONLINE
        </div>

        <h1>
          Welcome to <span>KIT</span>
        </h1>

        <p className="subtitle">
          Your intelligent college assistant. Ask anything about
          admissions, courses, campus information and more.
        </p>

        <button
          className="assistant-circle"
          onClick={toggleRecording}
          disabled={loading || transcribing}
          title={recording ? "Stop recording" : "Start voice interaction"}
          style={{
            cursor: loading || transcribing ? "not-allowed" : "pointer",
            border: recording ? "3px solid red" : undefined,
          }}
        >
          <div className="mic-icon">{recording ? "⏹️" : "🎙️"}</div>
        </button>

        <h2 className="assistant-title">
          {recording
            ? "I'm listening..."
            : transcribing
            ? "Processing your voice..."
            : "How can I help you today?"}
        </h2>

        <p className="assistant-description">
          Speak your question or type it below. I'm here to help!
        </p>

        {voiceStatus && <p className="empty-message">{voiceStatus}</p>}

        {/* Teacher Dashboard */}
        {accessToken && userRole === "Teacher" && (
          <section
            style={{
              width: "100%",
              maxWidth: "900px",
              margin: "24px auto",
              textAlign: "left",
              background: "#fff",
              color: "#222",
              padding: "20px",
              borderRadius: "14px",
              boxShadow: "0 4px 18px rgba(0,0,0,0.08)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                flexWrap: "wrap",
              }}
            >
              <div>
                <h2 style={{ margin: "0 0 5px" }}>Teacher Dashboard</h2>
                <p style={{ margin: 0, color: "#666" }}>
                  Pending Leave / OD requests for your class
                </p>
              </div>

              <button
                className="login-btn"
                onClick={loadTeacherRequests}
                disabled={requestsLoading}
              >
                {requestsLoading ? "Refreshing..." : "Refresh Requests"}
              </button>
            </div>

            {teacherError && (
              <p style={{ color: "#c62828" }}>{teacherError}</p>
            )}

            {requestsLoading ? (
              <p>Loading pending requests...</p>
            ) : teacherRequests.length === 0 ? (
              <p>No pending requests found.</p>
            ) : (
              teacherRequests.map((request) => (
                <article
                  key={request.id}
                  style={{
                    border: "1px solid #ddd",
                    borderRadius: "10px",
                    padding: "15px",
                    marginTop: "14px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "10px",
                      flexWrap: "wrap",
                    }}
                  >
                    <strong>
                      {request.student_name || `Student ${request.student_id}`}
                    </strong>
                    <span style={{ color: "#8a5a00", fontWeight: 600 }}>
                      {String(request.type || "request")
                        .replace(/_/g, " ")
                        .toUpperCase()}{" "}
                      · {request.status}
                    </span>
                  </div>

                  <p style={{ margin: "8px 0 4px" }}>
                    <strong>Class:</strong> {request.class_code || "Not available"}
                  </p>
                  <p style={{ margin: "4px 0" }}>
                    <strong>Dates:</strong> {request.from_date} to {request.to_date}
                    {request.half_day ? " (Half day)" : ""}
                  </p>
                  {request.event_name && (
                    <p style={{ margin: "4px 0" }}>
                      <strong>Event:</strong> {request.event_name}
                    </p>
                  )}
                  <p style={{ margin: "4px 0" }}>
                    <strong>Reason:</strong> {request.reason || "Not provided"}
                  </p>

                  <textarea
                    rows={2}
                    placeholder="Enter reason (required for rejection)"
                    value={rejectionReasons[request.id] || ""}
                    onChange={(e) =>
                      setRejectionReasons((prev) => ({
                        ...prev,
                        [request.id]: e.target.value,
                      }))
                    }
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      marginTop: "10px",
                      padding: "9px",
                      border: "1px solid #ccc",
                      borderRadius: "6px",
                    }}
                  />

                  <div
                    style={{
                      display: "flex",
                      gap: "10px",
                      marginTop: "10px",
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      className="send-btn"
                      onClick={() => decideTeacherRequest(request.id, "approve")}
                      disabled={requestActionLoading !== null}
                    >
                      {requestActionLoading === `${request.id}-approve`
                        ? "Approving..."
                        : "Approve"}
                    </button>

                    <button
                      className="login-btn"
                      onClick={() => decideTeacherRequest(request.id, "reject")}
                      disabled={requestActionLoading !== null}
                    >
                      {requestActionLoading === `${request.id}-reject`
                        ? "Rejecting..."
                        : "Reject"}
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        )}

        {/* Student Leave / OD Form */}
        {accessToken && userRole === "Student" && (
          <section
            style={{
              width: "100%",
              maxWidth: "900px",
              margin: "20px auto",
              textAlign: "left",
            }}
          >
            <button
              className="login-btn"
              onClick={() => {
                setShowLeaveForm((value) => !value);
                setLeaveMessage("");
              }}
            >
              {showLeaveForm ? "Close Leave / OD Form" : "Apply for Leave / OD"}
            </button>

            {leaveMessage && (
              <p
                style={{
                  color: leaveMessage.includes("successfully")
                    ? "green"
                    : "#c62828",
                }}
              >
                {leaveMessage}
              </p>
            )}

            {showLeaveForm && (
              <form
                onSubmit={submitLeaveRequest}
                style={{
                  background: "#fff",
                  color: "#222",
                  padding: "20px",
                  borderRadius: "12px",
                  marginTop: "12px",
                  display: "grid",
                  gap: "12px",
                }}
              >
                <h3 style={{ margin: 0 }}>Leave / OD Application</h3>

                <label>Request Type</label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  style={{
                    padding: "10px",
                    border: "1px solid #ccc",
                    borderRadius: "6px",
                  }}
                >
                  <option value="leave">Leave</option>
                  <option value="on_duty">On Duty (OD)</option>
                </select>

                <label>From Date</label>
                <input
                  type="date"
                  value={leaveFromDate}
                  onChange={(e) => setLeaveFromDate(e.target.value)}
                  required
                />

                <label>To Date</label>
                <input
                  type="date"
                  value={leaveToDate}
                  onChange={(e) => setLeaveToDate(e.target.value)}
                  required
                />

                {leaveType === "on_duty" && (
                  <>
                    <label>Event Name</label>
                    <input
                      type="text"
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      placeholder="Enter event name"
                      required
                    />
                  </>
                )}

                <label>Reason</label>
                <textarea
                  rows={3}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Enter your reason"
                  required
                />

                <label style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    type="checkbox"
                    checked={halfDay}
                    onChange={(e) => setHalfDay(e.target.checked)}
                  />
                  Half-day request
                </label>

                <button
                  className="send-btn"
                  type="submit"
                  disabled={leaveSubmitting}
                >
                  {leaveSubmitting ? "Submitting..." : "Submit Request"}
                </button>
              </form>
            )}
          </section>
        )}

        <div className="chat-box">
          <div className="chat-messages">
            {messages.length === 0 ? (
              <p className="empty-message">
                Start a conversation with KIT Assistant!
              </p>
            ) : (
              messages.map((item, index) => (
                <div
                  className={
                    item.role === "user"
                      ? "user-message"
                      : "assistant-message"
                  }
                  key={index}
                >
                  <strong>
                    {item.role === "user" ? "You" : "KIT Assistant"}
                  </strong>
                  <pre>{item.text}</pre>
                </div>
              ))
            )}

            {loading && (
              <p className="empty-message">
                Just a moment! I'm fetching the information for you...
              </p>
            )}
          </div>

          <div className="input-area">
            <input
              type="text"
              placeholder="Ask me anything about KIT..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              disabled={loading || recording || transcribing}
            />

            <button
              className="send-btn"
              onClick={() => sendMessage()}
              disabled={loading || recording || transcribing}
            >
              {loading ? "..." : "Send ➤"}
            </button>
          </div>
        </div>

        <div className="suggestions">
          <button onClick={() => sendMessage("Tell me about KIT")}>
            About KIT
          </button>

          <button onClick={() => sendMessage("What courses are available?")}>
            Courses
          </button>

          <button onClick={() => sendMessage("How do I apply for admission?")}>
            Admissions
          </button>

          <button
            onClick={() =>
              sendMessage("What are the placement opportunities?")
            }
          >
            Placements
          </button>

          {accessToken && userRole === "Student" && (
            <>
              <button onClick={() => sendMessage("Show my attendance")}>
                My Attendance
              </button>

              <button onClick={() => sendMessage("Show my timetable")}>
                My Timetable
              </button>

              <button onClick={() => setShowLeaveForm(true)}>
                Apply Leave / OD
              </button>
            </>
          )}
        </div>
      </main>

      {/* Login popup */}
      {showLogin && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.65)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 1000,
            padding: "20px",
          }}
        >
          <form
            onSubmit={handleLogin}
            style={{
              background: "#ffffff",
              color: "#222222",
              padding: "30px",
              borderRadius: "14px",
              width: "100%",
              maxWidth: "400px",
              display: "flex",
              flexDirection: "column",
              gap: "15px",
              boxShadow: "0 10px 35px rgba(0,0,0,0.25)",
            }}
          >
            <h2 style={{ margin: 0 }}>KIT Login</h2>

            <p style={{ margin: 0, color: "#666" }}>
              Sign in as a student or teacher to access your personal information.
            </p>

            <label htmlFor="loginId">Login ID</label>
            <input
              id="loginId"
              type="text"
              placeholder="Enter your Login ID"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              required
              style={{
                padding: "12px",
                border: "1px solid #ccc",
                borderRadius: "6px",
              }}
            />

            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              style={{
                padding: "12px",
                border: "1px solid #ccc",
                borderRadius: "6px",
              }}
            />

            {loginError && (
              <p style={{ color: "red", margin: 0 }}>{loginError}</p>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="send-btn"
            >
              {loginLoading ? "Signing in..." : "Login"}
            </button>

            <button
              type="button"
              className="login-btn"
              onClick={() => {
                setShowLogin(false);
                setLoginError("");
              }}
            >
              Cancel
            </button>
          </form>
        </div>
      )}

      <footer>
        © 2026 Knotopian Institute of Technology · Powered by AI
      </footer>
    </div>
  );
}

export default App;
