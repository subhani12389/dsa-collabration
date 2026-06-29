const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const roomRoutes = require('./routes/rooms');
const socketHandler = require('./socket/socketHandler');
const { sendWeeklySummary } = require('./services/emailService');

const app = express();
const server = http.createServer(app);

// Configure CORS
app.use(cors({
  origin: '*', // In production, replace with client URL
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  credentials: true
}));

app.use(express.json());

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date() });
});

// Trigger email summary manually for testing/admin purposes
app.post('/api/admin/send-weekly-summary', async (req, res) => {
  try {
    await sendWeeklySummary();
    res.json({ message: 'Weekly summary emails triggered successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Socket.IO Integration
const io = socketIo(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

socketHandler(io);

// Connect to MongoDB
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/dsa-colab';

mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('MongoDB Connected successfully.');
    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch(err => {
    console.error('Database connection error:', err);
    process.exit(1);
  });

// Weekly Email Summary Scheduler (Runs every Sunday at 11:59 PM)
// A simple interval check to avoid external heavy cron libraries in basic setup
setInterval(() => {
  const now = new Date();
  // Check if it's Sunday (day 0) and the time is 23:59
  if (now.getDay() === 0 && now.getHours() === 23 && now.getMinutes() === 59) {
    console.log('Triggering automated weekly summary emails...');
    sendWeeklySummary();
  }
}, 60000); // Check once a minute
