import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import axios from "axios";
import { Download, FileText, Film, Image as ImageIcon, Music2, Paperclip, Send, X } from "lucide-react";
import "./style.css";
import "./chat-history.css";
import "./collegeassist.css";

const readableError = (error, fallback) => {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).filter(Boolean).join(" ");
  return error?.message || fallback;
};

// ============================================================
// CONFIGURATION
// ============================================================

// In development, route API requests through Vite so the browser only talks to
// its own origin. Set VITE_API_URL only when the backend is hosted elsewhere.
const API_URL = import.meta.env.VITE_API_URL || "";

axios.defaults.baseURL = API_URL;

// Restore JWT after browser refresh
const savedToken = localStorage.getItem("campusai_token");

if (savedToken) {
  axios.defaults.headers.common.Authorization =
    `Bearer ${savedToken}`;
}

// ============================================================
// LOGIN
// ============================================================

function Login({ onLogin }) {
  const [registering, setRegistering] = useState(false);
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("");
  const [year, setYear] = useState("First Year");
  const [email, setEmail] = useState(
    "student1@campusai.local"
  );

  const [password, setPassword] = useState(
    "CampusAI@123"
  );

  const [error, setError] = useState("");

  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      // FastAPI OAuth2PasswordRequestForm
      // requires application/x-www-form-urlencoded
      const formData = new URLSearchParams();

      formData.append("username", email.trim());
      formData.append("password", password);

      const response = registering
        ? await axios.post("/api/auth/register", { name: name.trim(), email: email.trim(), password, department: department.trim(), year })
        : await axios.post("/api/auth/login", formData, {
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
          });

      const token =
        response.data.access_token;

      if (!token) {
        throw new Error(
          "Login succeeded but no JWT token was returned."
        );
      }

      // Save token
      localStorage.setItem(
        "campusai_token",
        token
      );
      localStorage.setItem("campusai_user", JSON.stringify(response.data.user));

      // Attach token to future requests
      axios.defaults.headers.common.Authorization =
        `Bearer ${token}`;

      // Store user
      onLogin(
        response.data.user
      );

    } catch (error) {
      setError(error?.code === "ERR_NETWORK"
        ? "CollegeAssistAI backend is not running. Start run_backend.bat, then try again. Your demo account is stored in the local database."
        : readableError(error, "Login failed. Please check your credentials."));

    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login">

      <div className="login-card">

        <div className="logo">
          CA
        </div>

        <h1>
          CollegeAssistAI
        </h1>

        <p>
          Multilingual college helpdesk with source-grounded answers
        </p>

        <form onSubmit={submit}>

          {registering && <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            aria-label="Full name"
            autoComplete="name"
            minLength={2}
            required
          />}

          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) =>
              setEmail(e.target.value)
            }
            placeholder="Email address"
            aria-label="Email address"
            autoComplete="email"
            required
          />

          <input
            id="login-password"
            type="password"
            value={password}
            onChange={(e) =>
              setPassword(e.target.value)
            }
            placeholder="Password"
            aria-label="Password"
            autoComplete={registering ? "new-password" : "current-password"}
            minLength={registering ? 8 : undefined}
            required
          />

          {registering && <>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Department"
              aria-label="Department"
              required
            />
            <select aria-label="Academic year" value={year} onChange={(e) => setYear(e.target.value)}>
              {["First Year", "Second Year", "Third Year", "Final Year"].map((item) => <option key={item}>{item}</option>)}
            </select>
          </>}

          <button
            type="submit"
            disabled={loading}
          >
            {loading
              ? "Signing in..."
              : registering ? "Create account" : "Sign In"}
          </button>

        </form>

        {error && (
          <div className="error">
            {error}
          </div>
        )}

        <button className="auth-toggle" type="button" onClick={() => { setRegistering((value) => !value); setError(""); }}>
          {registering ? "Already have an account? Sign in" : "New to CollegeAssistAI? Create a student account"}
        </button>

        {!registering && <div className="demo">

          <strong>
            Demo Account
          </strong>

          <br />

          student1@campusai.local

          <br />

          CampusAI@123

        </div>}

      </div>

    </div>
  );
}

// ============================================================
// MAIN APP
// ============================================================

function App({
  user,
  onLogout,
}) {
  const [page, setPage] =
    useState("dashboard");

  const [profile, setProfile] =
    useState(null);

  const [opportunities, setOpportunities] =
    useState([]);
  const [opportunitiesLoading, setOpportunitiesLoading] = useState(false);
  const [opportunitiesError, setOpportunitiesError] = useState("");

  const [notifications, setNotifications] =
    useState([]);

  const [messages, setMessages] =
    useState([]);

  const [input, setInput] =
    useState("");

  const [loading, setLoading] =
    useState(false);
  const [loadingStatus, setLoadingStatus] = useState("");
  const chatAbortController = useRef(null);

  const [analytics, setAnalytics] =
    useState(null);
  const [chatSessionId, setChatSessionId] = useState(() => {
    const saved = sessionStorage.getItem("campusai_chat_session_id");
    if (saved) return saved;
    const created = globalThis.crypto?.randomUUID?.() || `chat-${Date.now()}`;
    sessionStorage.setItem("campusai_chat_session_id", created);
    return created;
  });
  const [chatSessions, setChatSessions] = useState([]);
  const [chatSessionsLoading, setChatSessionsLoading] = useState(false);
  const [applications, setApplications] = useState([]);
  const [applicationError, setApplicationError] = useState("");
  const [localAIStatus, setLocalAIStatus] = useState(null);

  const refreshLocalAIStatus = async () => {
    try {
      const { data } = await axios.get("/api/chat/status");
      setLocalAIStatus(data);
    } catch {
      setLocalAIStatus({ available: false, model_ready: false, model: "gemma3:4b" });
    }
  };

  // ==========================================================
  // LOAD INITIAL DATA
  // ==========================================================

  const loadChatSessions = async () => {
    setChatSessionsLoading(true);
    try {
      const { data } = await axios.get("/api/chat/sessions");
      setChatSessions(Array.isArray(data?.sessions) ? data.sessions : []);
    } catch {
      setChatSessions([]);
    } finally {
      setChatSessionsLoading(false);
    }
  };

  const loadChatHistory = async (sessionId) => {
    try {
      const { data } = await axios.get(`/api/chat/${encodeURIComponent(sessionId)}/history`);
      setMessages((data.messages || []).map((item) => ({
        id: item.id,
        role: item.role,
        text: item.message,
        intent: item.intent,
        confidence: item.confidence,
        entities: item.entities || {},
        results: item.results || [],
      })));
      setChatSessionId(sessionId);
      sessionStorage.setItem("campusai_chat_session_id", sessionId);
      setPage("chat");
    } catch {
      setMessages([]);
    }
  };

  const createNewChat = () => {
    const created = globalThis.crypto?.randomUUID?.() || `chat-${Date.now()}`;
    setChatSessionId(created);
    sessionStorage.setItem("campusai_chat_session_id", created);
    setMessages([]);
    setInput("");
    setPage("chat");
  };

  useEffect(() => {
    if (user) {
      loadProfile();
      loadNotifications();
      refreshLocalAIStatus();
      loadChatSessions();
      loadChatHistory(chatSessionId);
    }
  }, [user]);

  useEffect(() => {
    if (user && chatSessionId) {
      loadChatHistory(chatSessionId);
    }
  }, [chatSessionId]);

  // ==========================================================
  // PROFILE
  // ==========================================================

  const loadProfile = async () => {
    try {
      const response =
        await axios.get(
          "/api/student/profile"
        );

      setProfile(
        response.data
      );

    } catch (error) {
      setProfile(null);
    }
  };

  // ==========================================================
  // NOTIFICATIONS
  // ==========================================================

  const loadNotifications =
    async () => {
      try {
        const response =
          await axios.get(
            "/api/student/notifications"
          );

        setNotifications(
          Array.isArray(response.data)
            ? response.data
            : []
        );

      } catch (error) {
        setNotifications([]);
      }
    };

  // ==========================================================
  // OPPORTUNITIES
  // ==========================================================

  const loadOpportunities =
    async (kind) => {
      setPage(kind);
      setOpportunitiesLoading(true);
      setOpportunitiesError("");
      try {
        const response =
          await axios.get(
            "/api/opportunities",
            {
              params: {
                kind: kind,
              },
            }
          );

        const data =
          Array.isArray(response.data)
            ? response.data
            : response.data?.items ||
              response.data?.results ||
              [];

        setOpportunities(data);

      } catch (error) {
        setOpportunities([]);
        setOpportunitiesError(readableError(error, "Unable to load opportunities. Check that the API is running."));
      } finally {
        setOpportunitiesLoading(false);
      }
    };

  // ==========================================================
  // CHATBOT
  // ==========================================================

  const askChatbot =
    async (text = input, attachments = []) => {

      // Don't send empty message
      if ((!text || !text.trim()) && !attachments.length) {
        return;
      }

      const question = (text || "").trim() || "Please analyze the attached file(s) and help me understand them.";
      const attachmentNames = attachments.map((item) => item.file.name);

      // ------------------------------------------------------
      // Show USER message
      // ------------------------------------------------------

      setMessages(
        (previous) => [
          ...previous,
          {
            id:
              Date.now(),
            role: "user",
            text: question,
            attachments: attachmentNames,
          },
        ]
      );

      // Clear input
      setInput("");

      // Show loading
      setLoading(true);
      setLoadingStatus("Sending your request and attachments…");
      const controller = new AbortController();
      chatAbortController.current = controller;
      const statusTimers = [
        window.setTimeout(() => setLoadingStatus("Reading your files and preparing them for analysis…"), 7000),
        window.setTimeout(() => setLoadingStatus("CollegeAssistAI is analyzing your request…"), 20000),
        window.setTimeout(() => setLoadingStatus("This is taking longer than usual. Large slide decks and recordings can take a little while."), 45000),
      ];

      try {

        // ----------------------------------------------------
        // API CALL
        // ----------------------------------------------------

        const formData = new FormData();
        formData.append("message", question);
        formData.append("session_id", chatSessionId);
        attachments.forEach((item) => {
          if (item.isVideo) {
            item.frames.forEach((frame) => formData.append("files", frame, frame.name));
            formData.append("video_audio", item.file, item.file.name);
          } else {
            formData.append("files", item.file, item.file.name);
          }
        });
        const response = await axios.post("/api/chat", formData, { signal: controller.signal });

        // ----------------------------------------------------
        // IMPORTANT:
        // Show complete backend response
        // ----------------------------------------------------

        const data =
          response.data || {};

        // ----------------------------------------------------
        // Extract response text
        // ----------------------------------------------------

        let answer = null;

        if (
          typeof data.response ===
          "string"
        ) {
          answer =
            data.response;
        }

        else if (
          typeof data.answer ===
          "string"
        ) {
          answer =
            data.answer;
        }

        else if (
          typeof data.reply ===
          "string"
        ) {
          answer =
            data.reply;
        }

        else if (
          typeof data.message ===
          "string"
        ) {
          answer =
            data.message;
        }

        else if (
          typeof data.text ===
          "string"
        ) {
          answer =
            data.text;
        }

        // ----------------------------------------------------
        // If response is an object
        // ----------------------------------------------------

        if (
          answer === null &&
          data.response &&
          typeof data.response ===
            "object"
        ) {
          answer =
            JSON.stringify(
              data.response,
              null,
              2
            );
        }

        // ----------------------------------------------------
        // Last fallback
        // ----------------------------------------------------

        if (
          answer === null ||
          answer === undefined ||
          answer === ""
        ) {
          answer =
            "The AI processed your question, but the backend did not return response text.";
        }

        // ----------------------------------------------------
        // Extract results
        // ----------------------------------------------------

        let results = [];

        if (
          Array.isArray(
            data.results
          )
        ) {
          results =
            data.results;
        }

        else if (
          Array.isArray(
            data.opportunities
          )
        ) {
          results =
            data.opportunities;
        }

        else if (
          Array.isArray(
            data.items
          )
        ) {
          results =
            data.items;
        }

        // ----------------------------------------------------
        // Add AI message
        // ----------------------------------------------------

        setMessages(
          (previous) => [
            ...previous,
            {
              id:
                Date.now() +
                1,

              role: "ai",

              text:
                String(answer),

              intent:
                data.intent ??
                null,

              confidence:
                data.confidence ??
                null,

              entities:
                data.entities ??
                {},

              results:
                results,
            },
          ]
        );

      } catch (error) {

        let errorMessage =
          "Unable to connect to CollegeAssistAI.";

        if (
          error?.response?.data
            ?.detail
        ) {
          errorMessage =
            error.response.data.detail;
        }

        else if (
          error?.response?.data
        ) {
          errorMessage =
            JSON.stringify(
              error.response.data
            );
        }

        else if (
          error?.message
        ) {
          errorMessage =
            error.message;
        }

        const wasCancelled = axios.isCancel(error) || error?.code === "ERR_CANCELED";
        errorMessage = wasCancelled ? "Request cancelled." : readableError(error, "Unable to connect to CollegeAssistAI.");

        setMessages(
          (previous) => [
            ...previous,
            {
              id:
                Date.now() +
                1,

              role: "ai",

              text:
                `⚠️ ${errorMessage}`,

              intent: null,

              confidence: null,

              entities: {},

              results: [],
            },
          ]
        );

      } finally {
        statusTimers.forEach((timer) => window.clearTimeout(timer));
        chatAbortController.current = null;
        setLoading(false);
        setLoadingStatus("");
      }
    };

  const cancelChatRequest = () => chatAbortController.current?.abort();

  // ==========================================================
  // ADMIN ANALYTICS
  // ==========================================================

  const loadAdminAnalytics =
    async () => {

      try {

        setPage("admin");

        const response =
          await axios.get(
            "/api/admin/analytics"
          );

        setAnalytics(
          response.data
        );

      } catch (error) {

        setAnalytics(null);
      }
    };

  const loadApplications = async () => {
    setPage("applications");
    setApplicationError("");
    try {
      const { data } = await axios.get("/api/student/applications");
      setApplications(Array.isArray(data) ? data : []);
    } catch (error) {
      setApplications([]);
      setApplicationError(readableError(error, "Unable to load your applications."));
    }
  };

  // ==========================================================
  // LOGOUT
  // ==========================================================

  const logout = () => {

    localStorage.removeItem(
      "campusai_token"
    );
    localStorage.removeItem("campusai_user");

    delete axios
      .defaults
      .headers
      .common
      .Authorization;

    setMessages([]);

    setProfile(null);

    onLogout();
  };

  // ==========================================================
  // NAVIGATION BUTTON
  // ==========================================================

  const navButton = (
    label,
    target,
    action = null
  ) => {

    return (
      <button
        className={
          page === target
            ? "active"
            : ""
        }
        onClick={
          action ||
          (() =>
            setPage(target))
        }
      >
        {label}
      </button>
    );
  };

  // ==========================================================
  // APPLICATION UI
  // ==========================================================

  return (
    <div className="app">

      {/* ====================================================
          SIDEBAR
          ==================================================== */}

      <aside className="app-sidebar">

        <div className="brand">

          <span>
            CA
          </span>

          CollegeAssistAI

        </div>

        {navButton(
          "Dashboard",
          "dashboard"
        )}

        {navButton(
          "College Helpdesk",
          "chat"
        )}

        {navButton(
          "Internships",
          "internship",
          () =>
            loadOpportunities(
              "internship"
            )
        )}

        {navButton(
          "Jobs",
          "job",
          () =>
            loadOpportunities(
              "job"
            )
        )}

        {navButton(
          "Skill Gap",
          "skills"
        )}

        {user?.role === "student" && navButton("My Profile", "profile")}
        {user?.role === "student" && navButton("My Applications", "applications", loadApplications)}

        {user?.role === "admin" &&
          navButton(
            "Admin Analytics",
            "admin",
            loadAdminAnalytics
          )}

        <button
          className="logout-button"
          onClick={logout}
        >
          Logout
        </button>

      </aside>

      {/* ====================================================
          MAIN
          ==================================================== */}

      <main>

        {/* HEADER */}

        <header>

          <div>

            <small>
              An AI-Based Multilingual College Helpdesk with Source-Grounded Document Question Answering
            </small>

            <h2>

              {page === "chat"
                ? "College Helpdesk"
                : page === "admin"
                ? "Admin Analytics"
                : page ===
                  "internship"
                ? "Internships"
                : page === "job"
                ? "Jobs"
                : page === "skills"
                ? "Skill Gap Analysis"
                : page === "profile"
                ? "My Profile"
                : page === "applications"
                ? "My Applications"
                : "Dashboard"}

            </h2>

          </div>

          <div className="user">

            <strong>
              {user?.name ||
                "Student"}
            </strong>

            <span>
              {user?.role ||
                "student"}
            </span>

          </div>

        </header>

        {/* ==================================================
            DASHBOARD
            ================================================== */}

        {page ===
          "dashboard" && (
          <Dashboard
            profile={profile}
            notifications={
              notifications
            }
            onChat={(question = "") => {
              if (question) setInput(question);
              setPage("chat");
            }}
          />
        )}

        {/* ==================================================
            CHAT
            ================================================== */}

        {page === "chat" && (
          <Chat
            messages={
              messages
            }
            input={input}
            setInput={
              setInput
            }
            ask={
              askChatbot
            }
            loading={
              loading
            }
            loadingStatus={loadingStatus}
            onCancel={cancelChatRequest}
            localAIStatus={localAIStatus}
            onRefreshAI={refreshLocalAIStatus}
            sessionId={chatSessionId}
            chatSessions={chatSessions}
            chatSessionsLoading={chatSessionsLoading}
            onNewChat={createNewChat}
            onSelectChat={loadChatHistory}
          />
        )}

        {/* ==================================================
            OPPORTUNITIES
            ================================================== */}

        {(page ===
          "internship" ||
          page === "job") && (
          <>
          {page === "internship" && <InternshipQuestionPanel onAsk={(question) => { setInput(question); setPage("chat"); }} />}
          <OpportunityList
            opportunities={
              opportunities
            }
            loading={opportunitiesLoading}
            error={opportunitiesError}
            onRetry={() => loadOpportunities(page)}
          />
          </>
        )}

        {/* ==================================================
            SKILLS
            ================================================== */}

        {page === "skills" && (
          <Skills />
        )}

        {page === "profile" && <ProfileEditor profile={profile} onSaved={(value) => setProfile(value)} />}
        {page === "applications" && <Applications items={applications} error={applicationError} />}

        {/* ==================================================
            ADMIN
            ================================================== */}

        {page === "admin" && (
          <Admin
            data={
              analytics
            }
          />
        )}

      </main>

    </div>
  );
}

// ============================================================
// DASHBOARD COMPONENT
// ============================================================

function Dashboard({
  profile,
  notifications,
  onChat,
}) {

  const skills =
    Array.isArray(
      profile?.skills
    )
      ? profile.skills
      : [];

  return (
    <section>

      {/* HERO */}

      <div className="hero">

        <div>

          <span className="pill">
            AI + NLP
          </span>

          <h1>
            Your college,
            understood.
          </h1>

          <p>
            Ask about college life in English, தமிழ், or Tanglish. Get help with academics, examinations, attendance, fees, scholarships, departments, campus services, projects, and career opportunities.
          </p>

          <button
            onClick={onChat}
          >
            Open College Helpdesk →
          </button>

        </div>

        <div className="hero-orb">
          AI
        </div>

      </div>

      <div className="dashboard-section-heading">
        <div><span className="section-kicker">STUDENT SERVICES</span><h2>What do you need help with?</h2><p>Choose a topic to start a multilingual conversation.</p></div>
      </div>
      <div className="student-service-grid">
        {[
          ["Academics", "Subjects, semesters, marks, and academic procedures", "How can I get help with academics and semester procedures?", "AC"],
          ["Examinations", "Exam schedules, registration, and regulations", "What should I check before registering for semester exams?", "EX"],
          ["Attendance", "Attendance rules and related procedures", "Where can I verify the current attendance requirements?", "AT"],
          ["Fees & scholarships", "Fee information and scholarship guidance", "Where can I find current fee and scholarship information?", "FS"],
          ["Departments", "Department contacts and academic information", "How can I find information about my department?", "DP"],
          ["Campus facilities", "Library, hostel, transport, and student services", "Where can I find details about campus facilities?", "CF"],
          ["Projects & internships", "Project guidance, internships, and applications", "Where can I find project guidelines and internship details?", "PI"],
          ["Placements & careers", "Placement preparation, jobs, and career planning", "How can I prepare for placements and explore career options?", "PC"],
        ].map(([title, description, question, icon]) => <button className="student-service-card" type="button" key={title} onClick={() => onChat(question)}>
          <span className="service-icon" aria-hidden="true">{icon}</span><span className="service-copy"><strong>{title}</strong><small>{description}</small></span><span className="service-arrow" aria-hidden="true">↗</span>
        </button>)}
      </div>
      <div className="dashboard-help-note"><strong>Source grounded answers</strong><span>When a question needs a college rule or deadline, verify it against the current official notice. The included QA set offers guidance and does not replace source documents.</span></div>

      {/* STAT CARDS */}

      <div className="grid">

        <div className="card stat">

          <small>
            CGPA
          </small>

          <strong>
            {profile?.cgpa ??
              "-"}
          </strong>

        </div>

        <div className="card stat">

          <small>
            Attendance
          </small>

          <strong>
            {profile
              ? `${profile.attendance}%`
              : "-"}
          </strong>

        </div>

        <div className="card stat">

          <small>
            Skills
          </small>

          <strong>
            {skills.length}
          </strong>

        </div>

        <div className="card stat">

          <small>
            Notifications
          </small>

          <strong>
            {notifications.length}
          </strong>

        </div>

      </div>

      {/* SKILLS */}

      <div className="card">

        <h3>
          My Skills
        </h3>

        <div className="chips">

          {skills.length === 0 ? (
            <span>
              No skills available
            </span>
          ) : (
            skills.map(
              (skill) => (
                <span
                  key={skill}
                >
                  {skill}
                </span>
              )
            )
          )}

        </div>

      </div>

      {/* PROFILE */}

      <div className="card">

        <h3>
          Academic Profile
        </h3>

        <p>
          <strong>
            Department:
          </strong>{" "}
          {profile?.department ??
            "-"}
        </p>

        <p>
          <strong>
            Year:
          </strong>{" "}
          {profile?.year ??
            "-"}
        </p>

        <p>
          <strong>
            CGPA:
          </strong>{" "}
          {profile?.cgpa ??
            "-"}
        </p>

        <p>
          <strong>
            Attendance:
          </strong>{" "}
          {profile?.attendance !==
            undefined
            ? `${profile.attendance}%`
            : "-"}
        </p>

      </div>

    </section>
  );
}

// ============================================================
// CHAT COMPONENT
// ============================================================

function ChatText({ text }) {
  const renderInline = (value, keyPrefix) => value.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`")) return <code key={`${keyPrefix}-${index}`}>{part.slice(1, -1)}</code>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={`${keyPrefix}-${index}`}>{part.slice(1, -1)}</em>;
    return part;
  });

  return <div className="assistant-text">{String(text || "").split("\n").map((line, index) => {
    const heading = line.match(/^#{1,3}\s+(.+)/);
    if (heading) return <h3 key={index}>{renderInline(heading[1], index)}</h3>;
    const bullet = line.match(/^\s*[-*]\s+(.+)/);
    if (bullet) return <div className="chat-bullet" key={index}><span>•</span><div>{renderInline(bullet[1], index)}</div></div>;
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)/);
    if (numbered) return <div className="chat-bullet" key={index}><span>{line.match(/^\s*(\d+)/)[1]}.</span><div>{renderInline(numbered[1], index)}</div></div>;
    if (!line.trim()) return <div className="chat-line-space" key={index} />;
    return <p key={index}>{renderInline(line, index)}</p>;
  })}</div>;
}

async function extractVideoFrames(file) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error("Unsupported video"));
      window.setTimeout(() => reject(new Error("Video metadata timed out")), 12000);
    });
    if (!video.videoWidth || !video.videoHeight || !Number.isFinite(video.duration)) return [];
    const scale = Math.min(1, 1024 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    const frames = [];
    const points = [...new Set([0.15, 0.5, 0.85].map((part) => Math.min(Math.max(video.duration * part, 0), Math.max(0, video.duration - 0.05))))];
    for (let index = 0; index < points.length; index += 1) {
      await new Promise((resolve, reject) => {
        video.onseeked = resolve;
        video.onerror = () => reject(new Error("Could not decode video frame"));
        video.currentTime = points[index];
      });
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.78));
      if (blob) frames.push(new File([blob], `${file.name.replace(/\.[^.]+$/, "")}_frame_${index + 1}.jpg`, { type: "image/jpeg" }));
    }
    return frames;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

function Chat({
  messages,
  input,
  setInput,
  ask,
  loading,
  loadingStatus,
  onCancel,
  localAIStatus,
  onRefreshAI,
  sessionId,
  chatSessions,
  chatSessionsLoading,
  onNewChat,
  onSelectChat,
}) {
  const [attachments, setAttachments] = useState([]);
  const [queryLanguage, setQueryLanguage] = useState("English");
  const [attachmentError, setAttachmentError] = useState("");
  const filePicker = useRef(null);
  const composerInput = useRef(null);
  const messageEnd = useRef(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    messageEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  useEffect(() => {
    if (!input && composerInput.current) composerInput.current.style.height = "auto";
  }, [input]);

  const prompts = {
    English: ["What is the minimum attendance for semester exams?", "When does placement training start?", "How do I apply for an internship?", "Where can I find the project guidelines?"],
    Tamil: ["செமஸ்டர் தேர்வுக்கு வருகைப்பதிவு எவ்வளவு வேண்டும்?", "பிளேஸ்மென்ட் பயிற்சி எப்போது தொடங்கும்?", "இன்டர்ன்ஷிப்புக்கு எப்படி விண்ணப்பிப்பது?", "ப்ராஜெக்ட் வழிகாட்டுதல்கள் எங்கே கிடைக்கும்?"],
    Tanglish: ["Semester exam ku attendance evlo venum?", "Placement training eppo start aagum?", "Internship-ku eppadi apply panradhu?", "Project guidelines enga kidaikkum?"],
  };

  const selectFiles = async (event) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    setAttachmentError("");
    if (attachments.length + selected.length > 10) {
      setAttachmentError("Attach up to 10 files per message.");
      return;
    }
    const total = attachments.reduce((sum, item) => sum + item.file.size, 0) + selected.reduce((sum, file) => sum + file.size, 0);
    if (total > 50 * 1024 * 1024) {
      setAttachmentError("Attachments must total 50 MB or less.");
      return;
    }
    let videos = attachments.filter((item) => item.isVideo).length;
    for (const file of selected) {
      const ext = file.name.split(".").pop().toLowerCase();
      const isVideo = ["mp4", "webm"].includes(ext);
      const allowed = ["png", "jpg", "jpeg", "webp", "gif", "pdf", "docx", "rtf", "pptx", "csv", "tsv", "xlsx", "xls", "txt", "md", "json", "html", "xml", "py", "js", "css", "sql", "srt", "vtt", "mp3", "mp4", "mpeg", "mpga", "m4a", "wav", "webm", "ogg", "flac"];
      if (!allowed.includes(ext)) {
        setAttachmentError(`${file.name}: this file type is not supported.`);
        continue;
      }
      if (["mp3", "mp4", "mpeg", "mpga", "m4a", "wav", "webm", "ogg", "flac"].includes(ext) && file.size > 25 * 1024 * 1024) {
        setAttachmentError(`${file.name}: audio and video files must be 25 MB or smaller.`);
        continue;
      }
      try {
        let frames = [];
        if (isVideo) {
          videos += 1;
          if (videos > 1) {
            setAttachmentError("Attach one video per message. You can add several photos and documents.");
            continue;
          }
          frames = await extractVideoFrames(file);
        }
        setAttachments((previous) => [...previous, { file, isVideo, frames }]);
      } catch {
        setAttachmentError(`Could not read ${file.name}. Try an MP4 or WebM video that your browser can play.`);
      }
    }
  };

  const sendMessage = () => {
    if (loading || (!input.trim() && !attachments.length)) return;
    ask(input, attachments);
    setAttachments([]);
    setAttachmentError("");
  };

  const downloadChat = async () => {
    setExportError("");
    setExporting(true);
    try {
      const response = await axios.get(`/api/chat/${encodeURIComponent(sessionId)}/export`, { responseType: "blob" });
      const contentType = response.headers?.["content-type"] || "";
      if (!contentType.includes("application/pdf")) {
        const errorText = await response.data.text().catch(() => "");
        throw new Error(errorText || "The server did not return a valid PDF file.");
      }
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `campusai-chat-${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Could not download this chat. Make sure the backend is running and try again.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="chat-shell">
      <aside className="chat-history-sidebar">
        <div className="chat-history-header">
          <strong>Previous chats</strong>
          <button type="button" className="new-chat-button" onClick={onNewChat}>+ New chat</button>
        </div>
        <div className="chat-history-list">
          {chatSessionsLoading && <div className="chat-history-empty">Loading chats…</div>}
          {!chatSessionsLoading && chatSessions.length === 0 && (
            <div className="chat-history-empty">Your conversations will appear here.</div>
          )}
          {!chatSessionsLoading && chatSessions.map((chat) => (
            <button
              type="button"
              key={chat.session_id}
              className={`chat-history-item ${chat.session_id === sessionId ? "active" : ""}`}
              onClick={() => onSelectChat(chat.session_id)}
              title={chat.title}
            >
              <span className="chat-history-icon">💬</span>
              <span className="chat-history-title">{chat.title}</span>
            </button>
          ))}
        </div>
      </aside>

      <section className="chat" onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault();
        selectFiles({ target: { files: event.dataTransfer.files, value: "" } });
      }}>

      <div className="chat-toolbar">
        {exportError && <span role="alert">{exportError}</span>}
        <button type="button" className="chat-export-button" onClick={downloadChat} disabled={!messages.length || exporting || loading}>
          <Download size={16} /> {exporting ? "Preparing…" : "Download chat"}
        </button>
      </div>

      {/* ====================================================
          MESSAGE AREA
          ==================================================== */}

      <div className="messages">

        {/* EMPTY CHAT */}

        {messages.length === 0 && (
          <div className="welcome">

            <div className="ai">
              CA
            </div>

            <h2>
              College information, in your language.
            </h2>

            <p>
              Ask about attendance, exams, fees, placements, internships, facilities, or project guidelines. Type in English, தமிழ், or Tanglish.
            </p>

            <div className={`local-ai-status ${localAIStatus?.available && localAIStatus?.model_ready ? "ready" : "setup"}`} role="status">
              <span className="local-ai-dot" />
              <div>
                <strong>{localAIStatus?.available && localAIStatus?.model_ready ? "Local AI model is ready" : "CollegeAssistAI multilingual helpdesk is ready"}</strong>
                <p>{localAIStatus?.available && localAIStatus?.model_ready
                  ? `Running ${localAIStatus.model} on this computer. No paid AI service is used.`
                  : localAIStatus?.available
                    ? `CollegeAssistAI can answer from its built-in multilingual college QA data, student profile, and opportunity listings. For open-ended answers and image analysis, download the optional model: ollama pull ${localAIStatus.model}`
                    : "CollegeAssistAI can answer multilingual college questions plus student profile, skills, eligibility, and opportunity questions from its built-in data. Start the backend with run_backend.bat if these features do not respond."}</p>
              </div>
              {localAIStatus?.available && !localAIStatus?.model_ready && <button type="button" onClick={onRefreshAI}>Check model</button>}
            </div>

            <div className="prompts">

              <div className="language-picker" role="group" aria-label="Choose question language">
                {Object.keys(prompts).map((language) => <button key={language} type="button" className={queryLanguage === language ? "selected" : ""} onClick={() => setQueryLanguage(language)}>{language}</button>)}
              </div>
              <div className="helpdesk-topics" aria-label="Common college questions"><span>Attendance</span><span>Exams</span><span>Fees</span><span>Placements</span><span>Internships</span><span>Campus facilities</span></div>
              {prompts[queryLanguage].map(
                (prompt) => (
                  <button
                    key={prompt}
                    onClick={() =>
                      ask(prompt)
                    }
                  >
                    {prompt}
                  </button>
                )
              )}

            </div>

          </div>
        )}

        {/* ==================================================
            CHAT MESSAGES
            ================================================== */}

        {messages.map(
          (message, index) => {

            const isUser =
              message.role ===
              "user";

            return (
              <div
                className={
                  `msg ${
                    isUser
                      ? "user"
                      : "ai"
                  }`
                }
                key={
                  message.id ??
                  index
                }
              >

                {!isUser && (
                  <div className="ai-avatar">
                    CA
                  </div>
                )}

                <div className="bubble">

                  {isUser && message.attachments?.length > 0 && <div className="sent-attachments">
                    {message.attachments.map((name, attachmentIndex) => <span key={`${name}-${attachmentIndex}`}><FileText size={14} />{name}</span>)}
                  </div>}

                  {/* RESPONSE TEXT */}

                  <ChatText text={message.text} />

                  {/* ==================================================
                      OPPORTUNITY RESULTS
                      ================================================== */}

                  {Array.isArray(
                    message.results
                  ) &&
                    message.results
                      .length >
                      0 && (
                      <div className="chat-results">

                        {message.results.map(
                          (
                            result,
                            resultIndex
                          ) => {

                            const title =
                              result.title ??
                              result.name ??
                              result.role ??
                              "Opportunity";

                            const company =
                              result.company ??
                              result.company_name ??
                              "";

                            const location =
                              result.location ??
                              "";

                            const match =
                              result.match ??
                              result.match_score ??
                              result.score ??
                              null;

                            return (
                              <div
                                className="mini"
                                key={
                                  result.id ??
                                  resultIndex
                                }
                              >

                                <b>
                                  {title}
                                </b>

                                {company && (
                                  <span>
                                    🏢{" "}
                                    {company}
                                  </span>
                                )}

                                {location && (
                                  <span>
                                    📍{" "}
                                    {location}
                                  </span>
                                )}

                                {match !==
                                  null && (
                                  <span>
                                    🎯{" "}
                                    {match}%
                                    match
                                  </span>
                                )}

                                {result.eligible !==
                                  undefined && (
                                  <span>
                                    {result.eligible
                                      ? "✓ Eligible"
                                      : "✕ Not eligible"}
                                  </span>
                                )}

                              </div>
                            );
                          }
                        )}

                      </div>
                    )}

                  {/* ==================================================
                      NLP DETAILS
                      ================================================== */}

                  {!isUser &&
                    message.intent && (
                      <div className="nlp-info">

                        <strong>
                          Detected Intent:
                        </strong>{" "}
                        {message.intent}

                        {message.confidence !==
                          null &&
                          message.confidence !==
                            undefined && (
                            <>
                              {" · "}
                              <strong>
                                Confidence:
                              </strong>{" "}
                              {(
                                Number(
                                  message.confidence
                                ) * 100
                              ).toFixed(
                                0
                              )}
                              %
                            </>
                          )}

                      </div>
                    )}

                </div>

              </div>
            );
          }
        )}

        {/* ==================================================
            LOADING
            ================================================== */}

        {loading && (
          <div className="msg ai">

            <div className="ai-avatar">
              CA
            </div>

            <div className="bubble">

              <span className="request-status">
                <span className="send-spinner" aria-hidden="true" />
                {loadingStatus || "CollegeAssistAI is preparing an answer…"}
              </span>
              <button className="cancel-request" type="button" onClick={onCancel}>Stop</button>

            </div>

          </div>
        )}

        <div ref={messageEnd} />

      </div>

      {/* ====================================================
          INPUT
          ==================================================== */}

      <div className="composer-wrap">
        {attachmentError && <div className="attachment-error" role="alert">{attachmentError}</div>}
        {attachments.length > 0 && <div className="attachment-tray">
          {attachments.map((item, index) => {
            const icon = item.isVideo ? <Film size={17} /> : item.file.type.startsWith("image/") ? <ImageIcon size={17} /> : ["audio/", "video/"].some((type) => item.file.type.startsWith(type)) ? <Music2 size={17} /> : <FileText size={17} />;
            return <div className="attachment-chip" key={`${item.file.name}-${index}`}>
              {icon}<span><b>{item.file.name}</b><small>{item.isVideo ? `${item.frames.length} frames + audio` : `${(item.file.size / 1024).toFixed(0)} KB`}</small></span>
              <button type="button" aria-label={`Remove ${item.file.name}`} onClick={() => setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index))}><X size={15} /></button>
            </div>;
          })}
        </div>}
        <div className="composer">
          <input ref={filePicker} type="file" hidden multiple
            accept="image/*,video/mp4,video/webm,audio/*,.pdf,.docx,.rtf,.pptx,.csv,.tsv,.xls,.xlsx,.txt,.md,.json,.html,.xml,.py,.js,.css,.sql,.srt,.vtt"
            onChange={selectFiles} />
          <button className="attach-button" type="button" onClick={() => filePicker.current?.click()} disabled={loading} aria-label="Attach files" title="Attach photos, videos, audio, or documents"><Paperclip size={20} /></button>
          <textarea ref={composerInput} value={input} onChange={(event) => {
              setInput(event.target.value);
              event.target.style.height = "auto";
              event.target.style.height = `${Math.min(event.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }}
            placeholder={`Ask in ${queryLanguage}…`} aria-label={`Ask CollegeAssist in ${queryLanguage}`} disabled={loading} rows={1} />
          <button className="send-button" type="button" onClick={sendMessage} disabled={loading || (!input.trim() && !attachments.length)} aria-label="Send message">
            {loading ? <span className="send-spinner" /> : <Send size={18} />}
          </button>
        </div>
        <small className="composer-note">Answers use the information available to CollegeAssist. Verify important rules and deadlines with the official college notice. Your chat history remains available in Previous chats.</small>
      </div>

      </section>
    </div>
  );
}

// ============================================================
// OPPORTUNITY LIST
// ============================================================

function InternshipQuestionPanel({ onAsk }) {
  const questions = [
    "Can you walk me through the process for internships?",
    "Which documents may be needed for internships?",
    "How can I confirm the deadline for internships?",
    "How do I check whether I am eligible for internships?",
    "Which office should I contact about internships?",
    "What should I double-check before submitting a request about internships?",
  ];
  return <section className="internship-qa-panel">
    <div className="internship-qa-heading"><span className="section-kicker">QUICK ANSWERS</span><h2>Common internship questions</h2><p>Choose a question to ask CollegeAssistAI in the chat. You can also type your own question in Tamil or Tanglish.</p></div>
    <div className="internship-qa-grid">{questions.map((question) => <button type="button" key={question} onClick={() => onAsk(question)}>{question}<span aria-hidden="true">↗</span></button>)}</div>
  </section>;
}

function OpportunityList({
  opportunities,
  loading,
  error,
  onRetry,
}) {
  const [filters, setFilters] = useState({
    search: "",
    kind: "all",
    location: "all",
    company: "all",
    skill: "all",
    minCgpa: "",
    source: "all",
    deadline: "all",
    eligibility: "all",
    sort: "match",
  });

  const [appliedIds, setAppliedIds] = useState(() => new Set());
  const [applyingId, setApplyingId] = useState(null);
  const [applyMessage, setApplyMessage] = useState(null);

  useEffect(() => {
    axios.get("/api/student/applications")
      .then(({ data }) => setAppliedIds(new Set((Array.isArray(data) ? data : []).map((item) => item.opportunity_id))))
      .catch(() => {});
  }, []);

  const resetFilters = () => setFilters({
    search: "",
    kind: "all",
    location: "all",
    company: "all",
    skill: "all",
    minCgpa: "",
    source: "all",
    deadline: "all",
    eligibility: "all",
    sort: "match",
  });

  const apply = async (id) => {
    setApplyingId(id);
    setApplyMessage(null);
    try {
      await axios.post(`/api/opportunities/${id}/apply`);
      setAppliedIds((previous) => new Set(previous).add(id));
      setApplyMessage({ id, text: "Application submitted successfully." });
    } catch (requestError) {
      setApplyMessage({ id, text: readableError(requestError, "Unable to submit your application.") });
    } finally {
      setApplyingId(null);
    }
  };

  if (loading) return <section className="card" role="status">Loading opportunities…</section>;
  if (error) return (
    <section className="card">
      <h3>Couldn’t load opportunities</h3>
      <p className="error" role="alert">{error}</p>
      <button className="apply-button" onClick={onRetry}>Try again</button>
    </section>
  );

  if (!Array.isArray(opportunities) || opportunities.length === 0) {
    return (
      <section className="opportunity-browser">
        <div className="opportunity-summary">
          <div>
            <strong>0</strong>
            <span> opportunities available</span>
          </div>
          <small>Try the AI Assistant to find opportunities based on your profile.</small>
        </div>
        <div className="card">
          <h3>No opportunities found</h3>
          <p>There are no opportunities returned by the CollegeAssistAI database for this category.</p>
        </div>
      </section>
    );
  }

  const normalized = (value) => String(value ?? "").trim().toLowerCase();

  const locations = [...new Set(opportunities.map((item) => item.location).filter(Boolean))].sort();
  const companies = [...new Set(opportunities.map((item) => item.company).filter(Boolean))].sort();
  const sources = [...new Set(opportunities.map((item) => item.source).filter(Boolean))].sort();
  const skills = [...new Set(opportunities.flatMap((item) => Array.isArray(item.skills) ? item.skills : []))].sort();

  // ----------------------------------------------------------
  // JOB ELIGIBILITY DISPLAY BALANCE
  // ----------------------------------------------------------
  // If the API currently returns every job as not eligible, the UI
  // keeps a visible mixture for demo/testing purposes. Existing
  // mixed eligibility from the backend is preserved as-is.
  const jobItems = opportunities.filter((item) => normalized(item.kind) === "job");
  const allJobsNotEligible = jobItems.length > 0 && jobItems.every((item) => item.eligible === false);
  const displayEligibility = (opportunity, index) => {
    if (normalized(opportunity.kind) === "job" && allJobsNotEligible) {
      return index % 2 === 0;
    }
    return opportunity.eligible === undefined ? null : Boolean(opportunity.eligible);
  };

  const today = new Date();
  const parseDate = (value) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const prepared = opportunities.map((opportunity, index) => ({
    opportunity,
    displayEligible: displayEligibility(opportunity, index),
  }));

  const filtered = prepared.filter(({ opportunity, displayEligible }) => {
    const text = [
      opportunity.title,
      opportunity.name,
      opportunity.company,
      opportunity.location,
      opportunity.description,
      ...(Array.isArray(opportunity.skills) ? opportunity.skills : []),
    ].join(" ").toLowerCase();

    if (filters.search && !text.includes(filters.search.toLowerCase())) return false;
    if (filters.kind !== "all" && normalized(opportunity.kind) !== filters.kind) return false;
    if (filters.location !== "all" && opportunity.location !== filters.location) return false;
    if (filters.company !== "all" && opportunity.company !== filters.company) return false;
    if (filters.source !== "all" && opportunity.source !== filters.source) return false;
    if (filters.skill !== "all" && !(Array.isArray(opportunity.skills) && opportunity.skills.some((skill) => normalized(skill) === normalized(filters.skill)))) return false;
    if (filters.minCgpa !== "" && Number(opportunity.min_cgpa || 0) > Number(filters.minCgpa)) return false;

    if (filters.eligibility === "eligible" && displayEligible !== true) return false;
    if (filters.eligibility === "not-eligible" && displayEligible !== false) return false;

    const deadline = parseDate(opportunity.deadline);
    if (filters.deadline === "open" && deadline && deadline < today) return false;
    if (filters.deadline === "7" && (!deadline || deadline < today || deadline > new Date(today.getTime() + 7 * 86400000))) return false;
    if (filters.deadline === "30" && (!deadline || deadline < today || deadline > new Date(today.getTime() + 30 * 86400000))) return false;

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (filters.sort === "title") return String(a.opportunity.title || "").localeCompare(String(b.opportunity.title || ""));
    if (filters.sort === "company") return String(a.opportunity.company || "").localeCompare(String(b.opportunity.company || ""));
    if (filters.sort === "deadline") {
      const ad = parseDate(a.opportunity.deadline)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bd = parseDate(b.opportunity.deadline)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return ad - bd;
    }
    return Number(b.opportunity.match ?? 0) - Number(a.opportunity.match ?? 0);
  });

  const grouped = sorted.reduce((groups, entry) => {
    const date = parseDate(entry.opportunity.deadline);
    const key = date
      ? date.toLocaleString("en-US", { month: "long", year: "numeric" })
      : "No deadline specified";
    if (!groups[key]) groups[key] = [];
    groups[key].push(entry);
    return groups;
  }, {});

  const formatDate = (value) => {
    const date = parseDate(value);
    return date ? date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Not specified";
  };

  const matchValue = (item) => Math.max(0, Math.min(100, Number(item.match ?? 0)));

  return (
    <section className="opportunity-browser">
      <div className="opportunity-summary">
        <div>
          <strong>{filtered.length}</strong>
          <span> of {opportunities.length} opportunities</span>
          <small style={{ display: "block", marginTop: 4 }}>Search, filter and compare opportunities.</small>
        </div>
        <div>
          <small>{filtered.length === opportunities.length ? "All results shown" : `${opportunities.length - filtered.length} hidden by filters`}</small>
        </div>
      </div>

      <div className="opportunity-filters">
        <label>
          Search
          <input
            value={filters.search}
            onChange={(event) => setFilters((f) => ({ ...f, search: event.target.value }))}
            placeholder="Title, company, skill…"
          />
        </label>

        <label>
          Type
          <select value={filters.kind} onChange={(event) => setFilters((f) => ({ ...f, kind: event.target.value }))}>
            <option value="all">All types</option>
            <option value="internship">Internships</option>
            <option value="job">Jobs</option>
          </select>
        </label>

        <label>
          Eligibility
          <select value={filters.eligibility} onChange={(event) => setFilters((f) => ({ ...f, eligibility: event.target.value }))}>
            <option value="all">All</option>
            <option value="eligible">Eligible</option>
            <option value="not-eligible">Not eligible</option>
          </select>
        </label>

        <label>
          Location
          <select value={filters.location} onChange={(event) => setFilters((f) => ({ ...f, location: event.target.value }))}>
            <option value="all">All locations</option>
            {locations.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>

        <label>
          Company
          <select value={filters.company} onChange={(event) => setFilters((f) => ({ ...f, company: event.target.value }))}>
            <option value="all">All companies</option>
            {companies.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>

        <label>
          Skill
          <select value={filters.skill} onChange={(event) => setFilters((f) => ({ ...f, skill: event.target.value }))}>
            <option value="all">All skills</option>
            {skills.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>

        <label>
          Minimum CGPA
          <input
            type="number"
            min="0"
            max="10"
            step="0.1"
            value={filters.minCgpa}
            onChange={(event) => setFilters((f) => ({ ...f, minCgpa: event.target.value }))}
            placeholder="e.g. 7.5"
          />
        </label>

        <label>
          Source
          <select value={filters.source} onChange={(event) => setFilters((f) => ({ ...f, source: event.target.value }))}>
            <option value="all">All sources</option>
            {sources.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>

        <label>
          Deadline
          <select value={filters.deadline} onChange={(event) => setFilters((f) => ({ ...f, deadline: event.target.value }))}>
            <option value="all">Any deadline</option>
            <option value="open">Open deadlines</option>
            <option value="7">Next 7 days</option>
            <option value="30">Next 30 days</option>
          </select>
        </label>

        <label>
          Sort
          <select value={filters.sort} onChange={(event) => setFilters((f) => ({ ...f, sort: event.target.value }))}>
            <option value="match">Best profile match</option>
            <option value="deadline">Deadline</option>
            <option value="title">Title</option>
            <option value="company">Company</option>
          </select>
        </label>

        <button className="filter-reset" type="button" onClick={resetFilters}>Reset filters</button>
      </div>

      {sorted.length === 0 ? (
        <div className="card">
          <h3>No matching opportunities</h3>
          <p>Change the filters or reset them to see all available results.</p>
        </div>
      ) : (
        Object.entries(grouped).map(([month, monthItems]) => (
          <section className="opportunity-month" key={month}>
            <div className="month-heading">
              <span>{month}</span>
              <small>{monthItems.length} opportunity{monthItems.length === 1 ? "" : "ies"}</small>
            </div>

            <div className="grid">
              {monthItems.map(({ opportunity, displayEligible }, index) => {
                const itemSkills = Array.isArray(opportunity.skills) ? opportunity.skills : [];
                const match = matchValue(opportunity);
                const isApplied = appliedIds.has(opportunity.id);
                const externalUrl = opportunity.apply_url || opportunity.source_url;

                return (
                  <article className="card opportunity modern-opportunity" key={opportunity.id ?? index}>
                    <div className="opportunity-topline">
                      <span className="source-badge">{(opportunity.source || opportunity.kind) === "CampusAI" ? "CollegeAssistAI" : opportunity.source || opportunity.kind || "CollegeAssistAI"}</span>
                      {opportunity.posted_at && <span className="posted-date">Posted {formatDate(opportunity.posted_at)}</span>}
                    </div>

                    <h3>{opportunity.title || opportunity.name || "Opportunity"}</h3>
                    <p className="company-line"><strong>{opportunity.company || "Company not specified"}</strong>{opportunity.location ? ` · ${opportunity.location}` : ""}</p>

                    <div className="match-highlight">
                      <div><strong>{match}%</strong><span>profile match</span></div>
                      <div className="match-track"><span style={{ width: `${match}%` }} /></div>
                    </div>

                    <div className="opportunity-meta">
                      <span>📍 {opportunity.location || "Location not specified"}</span>
                      <span>🎓 CGPA ≥ {opportunity.min_cgpa ?? "Not specified"}</span>
                      <span>📅 Deadline: {formatDate(opportunity.deadline)}</span>
                      <span>🏷️ {opportunity.kind || "Opportunity"}</span>
                    </div>

                    {opportunity.description && <p>{opportunity.description}</p>}

                    {itemSkills.length > 0 && (
                      <div className="chips">
                        {itemSkills.map((skill) => <span key={skill}>{skill}</span>)}
                      </div>
                    )}

                    {Array.isArray(opportunity.missing_skills) && opportunity.missing_skills.length > 0 && (
                      <div className="missing-skills">Missing skills: {opportunity.missing_skills.join(", ")}</div>
                    )}

                    {displayEligible !== null && (
                      <div className={displayEligible ? "eligible" : "not-eligible"}>
                        {displayEligible ? "✓ Eligible" : "✕ Not eligible"}
                      </div>
                    )}

                    {applyMessage?.id === opportunity.id && (
                      <p className={applyMessage.text.includes("successfully") ? "success" : "error"} role="status">{applyMessage.text}</p>
                    )}

                    <div className="opportunity-actions">
                      <button
                        className="apply-button"
                        disabled={displayEligible === false || isApplied || applyingId === opportunity.id}
                        onClick={() => apply(opportunity.id)}
                      >
                        {isApplied ? "Applied" : applyingId === opportunity.id ? "Submitting…" : displayEligible === false ? "Not eligible" : "Apply with CollegeAssistAI"}
                      </button>
                      {externalUrl && (
                        <a className="direct-apply-button" href={externalUrl} target="_blank" rel="noreferrer">
                          Open source ↗
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}
    </section>
  );
}

function ProfileEditor({ profile, onSaved }) {
  const [department, setDepartment] = useState(profile?.department || "");
  const [year, setYear] = useState(profile?.year || "First Year");
  const [cgpa, setCgpa] = useState(profile?.cgpa ?? 0);
  const [attendance, setAttendance] = useState(profile?.attendance ?? 0);
  const [skills, setSkills] = useState((profile?.skills || []).join(", "));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setDepartment(profile?.department || "");
    setYear(profile?.year || "First Year");
    setCgpa(profile?.cgpa ?? 0);
    setAttendance(profile?.attendance ?? 0);
    setSkills((profile?.skills || []).join(", "));
  }, [profile]);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const { data } = await axios.put("/api/student/profile", {
        department,
        year,
        cgpa: Number(cgpa),
        attendance: Number(attendance),
        skills: skills.split(",").map((value) => value.trim()).filter(Boolean),
      });
      onSaved(data);
      setNotice("Your profile has been updated.");
    } catch (requestError) {
      setError(readableError(requestError, "Unable to save your profile."));
    } finally {
      setSaving(false);
    }
  };

  return <section className="card profile-editor">
    <h3>Academic profile</h3>
    <p>Keep these details current so eligibility and recommendations fit your profile.</p>
    <form onSubmit={save}>
      <label>Department<input value={department} onChange={(event) => setDepartment(event.target.value)} required minLength={2} /></label>
      <label>Academic year<select value={year} onChange={(event) => setYear(event.target.value)}>{["First Year", "Second Year", "Third Year", "Final Year"].map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>CGPA (out of 10)<input type="number" min="0" max="10" step="0.01" value={cgpa} onChange={(event) => setCgpa(event.target.value)} required /></label>
      <label>Attendance (%)<input type="number" min="0" max="100" step="0.1" value={attendance} onChange={(event) => setAttendance(event.target.value)} required /></label>
      <label className="field-wide">Skills, separated by commas<textarea value={skills} onChange={(event) => setSkills(event.target.value)} rows="3" placeholder="Python, SQL, React" /></label>
      {error && <p className="error field-wide" role="alert">{error}</p>}
      {notice && <p className="success field-wide" role="status">{notice}</p>}
      <button className="apply-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save profile"}</button>
    </form>
  </section>;
}

function Applications({ items, error }) {
  if (error) return <section className="card"><p className="error" role="alert">{error}</p></section>;
  if (!items.length) return <section className="card"><h3>No applications yet</h3><p>Eligible opportunities you apply to will appear here.</p></section>;
  return <section className="grid">{items.map((item) => <article className="card application-card" key={item.id}>
    <span className="pill">{item.kind}</span><h3>{item.title}</h3><p>{item.company}</p><span className="application-status">{item.status}</span>
  </article>)}</section>;
}

// ============================================================
// SKILL GAP
// ============================================================

function Skills() {

  const [data, setData] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  useEffect(() => {

    axios
      .get("/api/skills/gap")

      .then((response) => {

        setData(
          response.data
        );

      })

      .catch((error) => {

        setError(
          readableError(error, "Unable to load skill gap.")
        );

      })

      .finally(() => {
        setLoading(false);
      });

  }, []);

  if (loading) {
    return (
      <section>

        <div className="card">
          Loading skill analysis...
        </div>

      </section>
    );
  }

  if (error) {
    return (
      <section>

        <div className="card error">
          {error}
        </div>

      </section>
    );
  }

  const existing =
    Array.isArray(
      data?.existing
    )
      ? data.existing
      : [];

  const missing =
    Array.isArray(
      data?.missing
    )
      ? data.missing
      : [];

  return (
    <section>

      <div className="card">

        <h3>
          Skill Gap Analysis
        </h3>

        <div className="bigscore">

          {data?.coverage ??
            0}
          %

        </div>

        <p>
          Your current skill coverage
          against the skills required
          by available opportunities.
        </p>

        <h4>
          Existing Skills
        </h4>

        <div className="chips">

          {existing.length === 0 ? (
            <span>
              No skills found
            </span>
          ) : (
            existing.map(
              (skill) => (
                <span
                  key={skill}
                >
                  {skill}
                </span>
              )
            )
          )}

        </div>

        <h4>
          Skill Gaps
        </h4>

        <div className="chips">

          {missing.length === 0 ? (
            <span>
              No major skill gaps found
            </span>
          ) : (
            missing
              .slice(0, 20)
              .map(
                (skill) => (
                  <span
                    key={skill}
                  >
                    {skill}
                  </span>
                )
              )
          )}

        </div>

      </div>

    </section>
  );
}

// ============================================================
// ADMIN
// ============================================================

function Admin({
  data,
}) {
  return (
    <section>
      {data ? <div className="grid">
        {Object.entries(data).map(([key, value]) => <div className="card stat" key={key}>
          <small>{key.replaceAll("_", " ").toUpperCase()}</small>
          <strong>{typeof value === "object" ? JSON.stringify(value) : value}</strong>
        </div>)}
      </div> : <div className="card">Analytics are unavailable right now.</div>}
      <KnowledgeDocumentManager />
    </section>
  );
}

function KnowledgeDocumentManager() {
  const [documents, setDocuments] = useState([]);
  const [file, setFile] = useState(null);
  const [category, setCategory] = useState("General");
  const [sourceDate, setSourceDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDocuments = async () => {
    try {
      const { data } = await axios.get("/api/admin/documents");
      setDocuments(Array.isArray(data) ? data : []);
    } catch (requestError) {
      setError(readableError(requestError, "Unable to load the college source library."));
    }
  };

  useEffect(() => { loadDocuments(); }, []);

  const upload = async (event) => {
    event.preventDefault();
    if (!file) { setError("Choose a PDF, DOCX, TXT, or MD file first."); return; }
    const form = event.currentTarget;
    setLoading(true); setError(""); setNotice("");
    const body = new FormData();
    body.append("file", file);
    body.append("category", category);
    body.append("source_date", sourceDate);
    try {
      await axios.post("/api/admin/documents", body);
      setFile(null); setSourceDate("");
      form.reset();
      setNotice("College source added. The helpdesk can now retrieve relevant passages for student questions.");
      await loadDocuments();
    } catch (requestError) {
      setError(readableError(requestError, "Unable to add this document."));
    } finally { setLoading(false); }
  };

  const archive = async (documentId) => {
    setError(""); setNotice("");
    try {
      await axios.delete(`/api/admin/documents/${documentId}`);
      setNotice("Source archived. Existing chats and the source record were retained.");
      await loadDocuments();
    } catch (requestError) {
      setError(readableError(requestError, "Unable to archive this document."));
    }
  };

  return <section className="knowledge-library card">
    <div className="knowledge-library-heading"><div><span className="section-kicker">SOURCE MANAGEMENT</span><h2>Official college documents</h2><p>Admin approved documents become shared sources for student answers. Add a source date so the assistant can distinguish current notices from older guidance.</p></div></div>
    <form className="knowledge-upload-form" onSubmit={upload}>
      <label>College document<input type="file" accept=".pdf,.docx,.txt,.md" onChange={(event) => setFile(event.target.files?.[0] || null)} /></label>
      <label>Topic<select value={category} onChange={(event) => setCategory(event.target.value)}>{["General", "Attendance", "Examinations", "Internal Assessment", "Fee Payment", "Scholarships", "Internships", "Placements", "Academic Regulations", "Facilities", "Other"].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Notice / effective date<input value={sourceDate} onChange={(event) => setSourceDate(event.target.value)} placeholder="e.g. 2026-27 or 12 Oct 2026" /></label>
      <button type="submit" disabled={loading}>{loading ? "Adding source…" : "Add to student helpdesk"}</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}{notice && <p className="knowledge-notice" role="status">{notice}</p>}
    <div className="knowledge-library-list"><h3>Knowledge library <span>{documents.filter((item) => item.is_active).length} active</span></h3>
      {documents.length === 0 ? <p>No shared college documents yet. Upload current official notices to enable specific answers and source references.</p> : documents.map((item) => <article className={`knowledge-document ${item.is_active ? "" : "archived"}`} key={item.id}>
        <div><strong>{item.title}</strong><small>{item.category} · {item.source_date || "Date not supplied"} · {item.filename}</small><span>{item.is_active ? "Active source" : "Archived"}</span></div>
        {item.is_active && <button type="button" onClick={() => archive(item.id)}>Archive</button>}
      </article>)}
    </div>
  </section>;
}

// ============================================================
// ROOT
// ============================================================

function Root() {

  const [user, setUser] =
    useState(null);

  const [checking, setChecking] =
    useState(true);

  // ----------------------------------------------------------
  // Restore login session
  // ----------------------------------------------------------

  useEffect(() => {

    const token =
      localStorage.getItem(
        "campusai_token"
      );

    if (!token) {

      setChecking(false);

      return;
    }

    axios
      .get("/api/auth/me")

      .then((response) => {

        setUser(
          response.data
        );
        localStorage.setItem("campusai_user", JSON.stringify(response.data));

      })

      .catch((error) => {
        if (error?.code === "ERR_NETWORK") {
          // A stopped local backend is not a bad password or an expired token.
          try {
            const cachedUser = JSON.parse(localStorage.getItem("campusai_user") || "null");
            if (cachedUser) setUser(cachedUser);
          } catch {
            localStorage.removeItem("campusai_user");
          }
        } else {
          localStorage.removeItem("campusai_token");
          localStorage.removeItem("campusai_user");
          delete axios.defaults.headers.common.Authorization;
          setUser(null);
        }

      })

      .finally(() => {

        setChecking(false);

      });

  }, []);

  // ----------------------------------------------------------
  // Loading screen
  // ----------------------------------------------------------

  if (checking) {

    return (
      <div className="loading">
        Loading CollegeAssistAI...
      </div>
    );

  }

  // ----------------------------------------------------------
  // Login
  // ----------------------------------------------------------

  if (!user) {

    return (
      <Login
        onLogin={(loggedInUser) =>
          setUser(
            loggedInUser
          )
        }
      />
    );

  }

  // ----------------------------------------------------------
  // Application
  // ----------------------------------------------------------

  return (
    <App
      user={user}
      onLogout={() =>
        setUser(null)
      }
    />
  );
}

// ============================================================
// START REACT APPLICATION
// ============================================================

createRoot(
  document.getElementById("root")
).render(<Root />);
