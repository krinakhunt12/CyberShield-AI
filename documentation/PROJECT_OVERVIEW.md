# CyberShield AI – Project Overview

**CyberShield AI – AI-Powered Endpoint Security and Real-Time Cyber Threat Detection System Using Machine Learning**
B.Tech IT final-year major project. Source requirements: `Untitled document.pdf` (master prompt, sections 1-41).

## 1. Feasibility analysis

| Area | Verdict | Notes |
|---|---|---|
| Web app (React + FastAPI + PostgreSQL) | Feasible | Standard stack, well documented. |
| Windows agent (psutil, watchdog, WMI, pywin32) | Feasible | Process/CPU/RAM/disk/network-connection metadata and USB events are all reachable from Python. |
| Network intrusion ML | Feasible **with a caveat** | CICIDS/UNSW flow features (bidirectional flow stats, IAT, TCP flags) cannot be reproduced from `psutil` connection lists. Live feature parity needs a flow collector (Scapy/Npcap, admin rights). **Decision:** MVP ships a clearly labelled *offline dataset replay*; live flow capture is a stretch goal. |
| Process anomaly detection | Feasible | Unsupervised (Isolation Forest / LOF) trained on our own authorised telemetry. Output is "unusual, investigate", never "malware". |
| USB monitoring | Feasible | WMI `Win32_DeviceChangeEvent` / `Win32_PnPEntity`. Monitoring only; enforcement is out of MVP scope. |
| Ransomware-like behaviour | Feasible with synthetic data | Watchdog in an isolated test folder; harmless synthetic generator. Python file watching is **not** a complete DLP/ransomware control and the UI must say so. |
| Phishing URL | Feasible | Lexical features only; never fetches the URL (SSRF safe). |
| Static malware (EMBER) | Optional, V3 | EMBER is ~1 M samples, large download. Use the 2018 feature vectors; no live malware. |
| Email / insider threat / GenAI assistant | Optional, V3 | RAG with local Ollama + rule-based fallback. |
| Hardware | OK | Everything runs on 8–16 GB RAM, CPU only. Train on a dataset sub-sample or Colab if needed. |
| Environment | **Action needed** | Dev machine has Python 3.14, no Docker, no PostgreSQL. ML libs (xgboost, lightgbm, shap, numba) and pywin32/PyInstaller may lack 3.14 wheels → use **Python 3.12** venvs for `machine-learning/` and `desktop-agent/`. Backend is developed against SQLite in tests and PostgreSQL in Docker/prod. |

## 2. Recommended MVP scope (Version 1, mandatory)

1. Auth + RBAC + org isolation + audit log  ← *Phase 1 (this repo state)*
2. Device registration, device credentials, heartbeat
3. Windows agent: metrics, processes, network connection metadata, USB events, offline queue
4. Network intrusion detection (binary, CICIDS2017 subset; **offline replay demo**, labelled)
5. Process anomaly detection (Isolation Forest on own telemetry)
6. Alerts + incident workflow (New → Acknowledged → Investigating → Resolved / False Positive)
7. WebSocket real-time alerts
8. Dashboard, device pages, threat center
9. Model evaluation page (real measured metrics only)

V2 (after MVP is tested): USB anomaly, phishing URL, ransomware-like detection, correlation, risk scoring, XAI (SHAP), reports.
V3 (optional): static malware, email, insider threat, GenAI assistant, browser extension, policy enforcement, multi-tenant SaaS.

**Research contribution:** does combining behavioural anomaly detection + supervised classification + rule-based correlation improve threat visibility while controlling false positives? (Evaluated rule-only vs ML-only vs hybrid.)

## 3. Principles (from the PDF)
- No fabricated data, accuracy or citations. Demo data is labelled *LIVE / REPLAY / SYNTHETIC*.
- Authorised, transparent monitoring only. No keystrokes, passwords, browser data, message content.
- No malware execution, no destructive actions, no automatic response without admin approval.
- Do not claim a feature works until implemented **and** tested (see `PROGRESS.md`).

## 4. Key risks & limitations
| Risk | Mitigation |
|---|---|
| Live/training feature mismatch for network ML | Replay mode, labelled; feature schema versioned and validated |
| Dataset size / download time | Sub-sample, stratified, document in ML plan |
| Python 3.14 wheel gaps | Use 3.12 for ML/agent |
| Anomaly detectors produce false positives | Report FP rate honestly; thresholds in policy; "needs investigation" wording |
| Scope creep (40+ modules) | MVP-first; V2/V3 gated on approval |
| Agent needs admin rights for event logs / USB | Document; degrade gracefully |
| Python agent can be killed by an admin/attacker | Documented limitation; not a tamper-proof EDR |
| No Docker/PostgreSQL locally yet | Install Docker Desktop or PostgreSQL 16; tests use SQLite |

## 5. Document map
`SRS.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `API_SPECIFICATION.md`, `ML_IMPLEMENTATION_PLAN.md`, `AGENT_DESIGN.md`, `UI_UX_GUIDELINES.md`, `SECURITY_STANDARDS.md`, `TESTING_STRATEGY.md`, `IMPLEMENTATION_ROADMAP.md`, `PROGRESS.md`.
