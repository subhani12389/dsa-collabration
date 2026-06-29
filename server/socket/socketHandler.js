const { Session, Room, ProblemQueue } = require('../models/Schemas');

// In-memory active room sessions tracking
// Key: roomId -> Value: { problem, code, language, bruteForce, optimizedApproach, complexity, edgeCases, chat, members: { socketId: { userId, username, color, isSpeaking } }, startedAt }
const activeSessions = new Map();

// Helper to generate a random dark accent color for user cursors
const colors = [
  '#f87171', '#fb923c', '#fbbf24', '#34d399', '#2dd4bf', 
  '#38bdf8', '#818cf8', '#a78bfa', '#f472b6', '#e2e8f0'
];
let colorIdx = 0;
const getNextColor = () => {
  const color = colors[colorIdx];
  colorIdx = (colorIdx + 1) % colors.length;
  return color;
};

const socketHandler = (io) => {
  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    // Join room
    socket.on('join-room', async ({ roomId, userId, username }) => {
      socket.join(roomId);
      socket.roomId = roomId;
      socket.userId = userId;
      socket.username = username;

      // Initialize session state in memory if it doesn't exist
      if (!activeSessions.has(roomId)) {
        activeSessions.set(roomId, {
          problem: { title: 'No Problem Selected', link: '', difficulty: 'Medium' },
          code: '// Share your code here...\n',
          language: 'javascript',
          bruteForce: '',
          optimizedApproach: '',
          complexity: { time: '', space: '' },
          edgeCases: [],
          chat: [],
          members: {},
          startedAt: new Date()
        });
      }

      const session = activeSessions.get(roomId);
      const userColor = getNextColor();

      // Store member details
      session.members[socket.id] = {
        userId,
        username,
        color: userColor,
        isSpeaking: false
      };

      // Notify others in room of new join (for WebRTC connection setup)
      socket.to(roomId).emit('peer-joined', {
        socketId: socket.id,
        userId,
        username
      });

      // Send current session state to the newly joined user
      socket.emit('session-sync', {
        problem: session.problem,
        code: session.code,
        language: session.language,
        bruteForce: session.bruteForce,
        optimizedApproach: session.optimizedApproach,
        complexity: session.complexity,
        edgeCases: session.edgeCases,
        chat: session.chat,
        members: session.members
      });

      // Broadcast updated member list to room
      io.to(roomId).emit('room-members-update', session.members);
      console.log(`${username} joined room ${roomId}`);
    });

    // WebRTC Mesh Signaling: Relay Offer
    socket.on('offer', ({ targetSocketId, offer }) => {
      io.to(targetSocketId).emit('offer', {
        senderSocketId: socket.id,
        offer
      });
    });

    // WebRTC Mesh Signaling: Relay Answer
    socket.on('answer', ({ targetSocketId, answer }) => {
      io.to(targetSocketId).emit('answer', {
        senderSocketId: socket.id,
        answer
      });
    });

    // WebRTC Mesh Signaling: Relay ICE Candidate
    socket.on('ice-candidate', ({ targetSocketId, candidate }) => {
      io.to(targetSocketId).emit('ice-candidate', {
        senderSocketId: socket.id,
        candidate
      });
    });

    // Code Editor Changes
    socket.on('code-change', (newCode) => {
      const roomId = socket.roomId;
      if (roomId && activeSessions.has(roomId)) {
        const session = activeSessions.get(roomId);
        session.code = newCode;
        socket.to(roomId).emit('code-change', newCode);
      }
    });

    // Language selector changes
    socket.on('language-change', (newLanguage) => {
      const roomId = socket.roomId;
      if (roomId && activeSessions.has(roomId)) {
        const session = activeSessions.get(roomId);
        session.language = newLanguage;
        socket.to(roomId).emit('language-change', newLanguage);
      }
    });

    // Cursor Movement
    socket.on('cursor-move', (position) => {
      const roomId = socket.roomId;
      if (roomId && activeSessions.has(roomId)) {
        const session = activeSessions.get(roomId);
        const member = session.members[socket.id];
        if (member) {
          socket.to(roomId).emit('cursor-move', {
            socketId: socket.id,
            username: member.username,
            color: member.color,
            position // { lineNumber, column }
          });
        }
      }
    });

    // Thought Process Panel updates
    socket.on('thought-update', ({ field, value }) => {
      const roomId = socket.roomId;
      if (roomId && activeSessions.has(roomId)) {
        const session = activeSessions.get(roomId);
        if (field === 'complexity') {
          session.complexity = value; // { time, space }
        } else if (field === 'problem') {
          session.problem = value; // { title, link, difficulty }
        } else {
          session[field] = value; // bruteForce, optimizedApproach, edgeCases
        }
        socket.to(roomId).emit('thought-update', { field, value });
      }
    });

    // Text Chat: Send Message
    socket.on('send-message', async (messageText) => {
      const roomId = socket.roomId;
      if (roomId && activeSessions.has(roomId)) {
        const session = activeSessions.get(roomId);
        const member = session.members[socket.id];
        if (!member) return;

        const messageData = {
          userId: socket.userId,
          username: member.username,
          message: messageText,
          timestamp: new Date()
        };

        // Add to active session chat
        session.chat.push(messageData);

        // Broadcast to everyone in the room
        io.to(roomId).emit('receive-message', messageData);
      }
    });

    // Audio status: speaking/volume indicator
    socket.on('voice-activity', (isSpeaking) => {
      const roomId = socket.roomId;
      if (roomId && activeSessions.has(roomId)) {
        const session = activeSessions.get(roomId);
        if (session.members[socket.id]) {
          session.members[socket.id].isSpeaking = isSpeaking;
          socket.to(roomId).emit('voice-activity', {
            socketId: socket.id,
            isSpeaking
          });
        }
      }
    });

    // Problem Queue updates: when a client reorders or mutates the queue
    socket.on('queue-update', async () => {
      const roomId = socket.roomId;
      if (roomId) {
        // Fetch updated queue list from DB and broadcast to all room sockets
        const queue = await ProblemQueue.findOne({ roomId }).populate('problems.addedBy', 'username');
        if (queue) {
          io.to(roomId).emit('queue-update', queue.problems);
        }
      }
    });

    // Save session & End session (Stores in DB, cleans up active room in memory)
    socket.on('save-session', async ({ solvedByUserIds, understandingFeedback }) => {
      const roomId = socket.roomId;
      if (roomId && activeSessions.has(roomId)) {
        const session = activeSessions.get(roomId);
        const endTime = new Date();
        const durationSec = Math.round((endTime - session.startedAt) / 1000);

        try {
          // Prepare members array from active in-memory members
          const membersList = Object.values(session.members).map(m => m.userId);

          const newSession = new Session({
            roomId,
            members: membersList,
            problem: session.problem,
            code: session.code,
            language: session.language,
            bruteForce: session.bruteForce,
            optimizedApproach: session.optimizedApproach,
            complexity: session.complexity,
            edgeCases: session.edgeCases,
            chat: session.chat,
            duration: durationSec,
            startedAt: session.startedAt,
            endedAt: endTime,
            solvedBy: solvedByUserIds || []
          });

          const savedSession = await newSession.save();

          // If the problem was solved, let's update queue item status to 'Done' if it exists in queue
          const queue = await ProblemQueue.findOne({ roomId });
          if (queue) {
            const queueProblem = queue.problems.find(p => p.title.toLowerCase() === session.problem.title.toLowerCase());
            if (queueProblem) {
              queueProblem.status = 'Done';
              await queue.save();
              io.to(roomId).emit('queue-update', queue.problems);
            }
          }

          // Emit success back to room
          io.to(roomId).emit('session-saved', { sessionId: savedSession._id });

          // Reset the active session state for next round
          activeSessions.set(roomId, {
            problem: { title: 'No Problem Selected', link: '', difficulty: 'Medium' },
            code: '// Share your code here...\n',
            language: 'javascript',
            bruteForce: '',
            optimizedApproach: '',
            complexity: { time: '', space: '' },
            edgeCases: [],
            chat: [],
            members: session.members, // Keep active members
            startedAt: new Date()
          });

          // Sync reset state to client
          io.to(roomId).emit('session-sync', activeSessions.get(roomId));
        } catch (err) {
          console.error('Error saving session:', err);
          socket.emit('error', 'Failed to save session');
        }
      }
    });

    // Disconnect
    socket.on('disconnect', () => {
      const roomId = socket.roomId;
      if (roomId && activeSessions.has(roomId)) {
        const session = activeSessions.get(roomId);
        const member = session.members[socket.id];
        if (member) {
          console.log(`${member.username} disconnected from room ${roomId}`);
          delete session.members[socket.id];

          // Notify WebRTC clients that peer left
          socket.to(roomId).emit('peer-left', { socketId: socket.id });

          // Update room membership list
          io.to(roomId).emit('room-members-update', session.members);

          // If no one is left in the room, remove the active session from memory
          if (Object.keys(session.members).length === 0) {
            activeSessions.delete(roomId);
            console.log(`Room ${roomId} is empty. Deleted active session from memory.`);
          }
        }
      }
    });
  });
};

module.exports = socketHandler;
