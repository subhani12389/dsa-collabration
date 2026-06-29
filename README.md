# DSA Co-Lab | Real-Time Collaboration Platform for Peer Co-Learning

## 🎯 Purpose & Vision
Students in Tier 2/3 colleges often lack structured motivation, peer support, and active coding accountability when preparing for technical interviews and practicing Data Structures & Algorithms (DSA). 

**DSA Co-Lab** creates a focused, peer-to-peer virtual environment where 2–3 students can solve problems together in real time. Rather than coding in isolation, members can share their screens, talk through problems via WebRTC voice/video, sync their code in a shared editor, list their progress dynamically in a problem queue, and build solid accountability.

---

## 🚀 Key Features
1. **Simple Auth**: Fast signup/login with college name and LeetCode handles.
2. **Mesh WebRTC (Google STUN)**: Instant screen sharing (primary) and webcam grids for 2-3 users with zero server load.
3. **Shared Code Pad**: Collaborative Monaco Editor (same as VS Code) syncing cursor movements and syntax highlighting.
4. **Judge0 Code Executor**: Execute code runs directly in-browser using Judge0's public execution API.
5. **Real-time Thought Panel**: Shared canvas detailing Problem statements, Brute-Force and Optimized approaches, complex time/space complexity fields, and edge cases.
6. **Slash Command `/problem <number>`**: Automatic fetching of LeetCode problem descriptions and titles directly via GraphQL proxy.
7. **Problem Queue (Room-level)**: Dynamic drag-and-drop roadmap of room problems with status markers (Todo, In Progress, Done).
8. **Dashboard & History**: Revisit saved sessions, track user metrics (total sessions, topics covered, and active streaks), and view stats with custom Recharts bar charts.

---

## 🏗️ Architecture & WebRTC Mesh Signaling
```
                         +-----------------------+
                         |   Socket.IO Signal    |
                         |   (Express Backend)   |
                         +-----------+-----------+
                                     |
                (Relay offer / answer / ice-candidate)
                                     |
                 +-------------------+-------------------+
                 |                                       |
        +--------+--------+                     +--------+--------+
        |     Client A    |<------------------->|     Client B    |
        | (Local webcam / |     WebRTC Peer     | (Local webcam / |
        |  Screen Share)  |     (Mesh Track)    |  Screen Share)  |
        +-----------------+                     +-----------------+
```
Since the maximum room capacity is capped at 3 members, the room operates in a **Mesh Topology**:
- When Client C joins, the socket server notifies existing members (`Client A` and `Client B`) via `peer-joined`.
- Existing members construct a new `RTCPeerConnection` mapping to Client C, send an `offer` containing media streams (webcam/screen/mic), and expect an `answer` in return.
- STUN candidate exchanges are mediated via socket handlers, allowing direct peer-to-peer media delivery without server traffic.

---

## 🛠️ Setup Instructions

### Option 1: Docker (Recommended)
Make sure you have Docker and Docker Compose installed.

1. **Clone the directory** and navigate to the project root.
2. **Run Docker Compose**:
   ```bash
   docker-compose up --build
   ```
3. Access the services:
   - **Frontend**: [http://localhost:3000](http://localhost:3000)
   - **Backend**: [http://localhost:5000](http://localhost:5000)
   - **MongoDB**: [http://localhost:27017](http://localhost:27017)

### Option 2: Local Development Setup
You will need Node.js (v18+) and a local MongoDB instance running.

#### 1. Setup Backend Server
```bash
cd server
npm install
npm run dev
```
By default, the server runs on [http://localhost:5000](http://localhost:5000). You can customize ports in `server/.env`.

#### 2. Setup Client App
```bash
cd client
npm install
npm run dev
```
By default, the frontend dev server runs on [http://localhost:3000](http://localhost:3000).

---

## 🤝 How to Collaborate
1. Register your account and log in.
2. Click **Create Collaboration Room**, specify a room name, choice of tag (e.g. Trees, DP, Arrays), a weekly target, and an optional password.
3. Share the Room ID or invite a friend to find the room in the dashboard list.
4. Add a problem using the queue sidebar or type `/problem 1` in the chat to auto-fetch LeetCode's "Two Sum" problem description.
5. Share your screen or enable your camera to start explaining your thoughts!
