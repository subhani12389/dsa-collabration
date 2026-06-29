const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Session, Room } = require('../models/Schemas');
const authMiddleware = require('../middleware/authMiddleware');

// JWT Token Generator helper
const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, username: user.username, email: user.email },
    process.env.JWT_SECRET || 'fallback_secret',
    { expiresIn: '7d' }
  );
};

// @route   POST api/auth/register
// @desc    Register a new user
router.post('/register', async (req, res) => {
  try {
    const { username, email, password, college, leetcodeHandle } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ message: 'Please enter all required fields' });
    }

    // Check if user exists
    let userExists = await User.findOne({ $or: [{ email }, { username }] });
    if (userExists) {
      return res.status(400).json({ message: 'Username or email already exists' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create user
    const newUser = new User({
      username,
      email,
      passwordHash,
      college: college || '',
      leetcodeHandle: leetcodeHandle || ''
    });

    const savedUser = await newUser.save();
    const token = generateToken(savedUser);

    res.status(201).json({
      token,
      user: {
        id: savedUser._id,
        username: savedUser.username,
        email: savedUser.email,
        college: savedUser.college,
        leetcodeHandle: savedUser.leetcodeHandle
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST api/auth/login
// @desc    Authenticate user and get token
router.post('/login', async (req, res) => {
  try {
    const { usernameOrEmail, password } = req.body;

    if (!usernameOrEmail || !password) {
      return res.status(400).json({ message: 'Please enter all fields' });
    }

    // Check for user
    const user = await User.findOne({
      $or: [{ email: usernameOrEmail }, { username: usernameOrEmail }]
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // Validate password
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // Update streak if active on a new day
    const today = new Date().toISOString().split('T')[0];
    if (user.lastActiveDate !== today) {
      let newStreak = 1;
      if (user.lastActiveDate) {
        const lastDate = new Date(user.lastActiveDate);
        const currentDate = new Date(today);
        const diffTime = Math.abs(currentDate - lastDate);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          newStreak = user.streakCount + 1;
        }
      }
      user.streakCount = newStreak;
      user.lastActiveDate = today;
      await user.save();
    }

    const token = generateToken(user);
    res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        college: user.college,
        leetcodeHandle: user.leetcodeHandle,
        streakCount: user.streakCount
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET api/auth/me
// @desc    Get user profile
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT api/auth/profile
// @desc    Update user profile
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { college, leetcodeHandle, email } = req.body;
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (college !== undefined) user.college = college;
    if (leetcodeHandle !== undefined) user.leetcodeHandle = leetcodeHandle;
    if (email !== undefined) user.email = email;

    const updatedUser = await user.save();
    res.json({
      id: updatedUser._id,
      username: updatedUser.username,
      email: updatedUser.email,
      college: updatedUser.college,
      leetcodeHandle: updatedUser.leetcodeHandle,
      streakCount: updatedUser.streakCount
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET api/auth/stats
// @desc    Get dashboard statistics for a user
router.get('/stats', authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;

    // Get all sessions attended by the user
    const sessions = await Session.find({ members: userId }).populate('roomId', 'topic name');

    // Total sessions attended
    const totalSessions = sessions.length;

    // Problems solved (where user is in solvedBy)
    const solvedSessions = await Session.find({ solvedBy: userId }).distinct('problem.title');
    const problemsSolvedCount = solvedSessions.length;

    // Topic breakdown: mapping from room topic tag to count of sessions
    const topicBreakdown = {};
    sessions.forEach(session => {
      const topic = (session.roomId && session.roomId.topic) || 'General';
      topicBreakdown[topic] = (topicBreakdown[topic] || 0) + 1;
    });

    const topicChartData = Object.keys(topicBreakdown).map(topic => ({
      topic,
      count: topicBreakdown[topic]
    }));

    // Fetch user details for current streak
    const user = await User.findById(userId);

    // Past sessions list for history
    const pastSessions = sessions.map(s => ({
      id: s._id,
      problemTitle: s.problem.title,
      difficulty: s.problem.difficulty,
      topic: (s.roomId && s.roomId.topic) || 'General',
      roomName: (s.roomId && s.roomId.name) || 'Deleted Room',
      duration: s.duration,
      endedAt: s.endedAt,
      membersCount: s.members.length,
      isSolved: s.solvedBy.includes(userId)
    })).sort((a, b) => new Date(b.endedAt) - new Date(a.endedAt));

    res.json({
      totalSessions,
      problemsSolvedCount,
      topicChartData,
      streak: user ? user.streakCount : 0,
      pastSessions
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
