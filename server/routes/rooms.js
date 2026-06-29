const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { Room, User, Session, ProblemQueue } = require('../models/Schemas');
const authMiddleware = require('../middleware/authMiddleware');

// @route   GET api/rooms
// @desc    Get all rooms (public list)
router.get('/', authMiddleware, async (req, res) => {
  try {
    const rooms = await Room.find()
      .populate('createdBy', 'username')
      .populate('members', 'username leetcodeHandle');
    
    // Don't return password hashes
    const sanitizedRooms = rooms.map(room => ({
      _id: room._id,
      name: room.name,
      topic: room.topic,
      createdBy: room.createdBy,
      membersCount: room.members.length,
      isPasswordProtected: !!room.passwordHash,
      weeklyGoal: room.weeklyGoal
    }));
    res.json(sanitizedRooms);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST api/rooms
// @desc    Create a new room
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { name, password, topic, weeklyGoal } = req.body;
    if (!name) {
      return res.status(400).json({ message: 'Room name is required' });
    }

    let passwordHash = null;
    if (password && password.trim() !== '') {
      const salt = await bcrypt.genSalt(10);
      passwordHash = await bcrypt.hash(password, salt);
    }

    const newRoom = new Room({
      name,
      passwordHash,
      topic: topic || 'General',
      createdBy: req.user.id,
      members: [req.user.id],
      weeklyGoal: weeklyGoal || 5
    });

    const savedRoom = await newRoom.save();

    // Initialize the ProblemQueue for this room
    const newQueue = new ProblemQueue({
      roomId: savedRoom._id,
      problems: []
    });
    await newQueue.save();

    res.status(201).json({
      _id: savedRoom._id,
      name: savedRoom.name,
      topic: savedRoom.topic,
      isPasswordProtected: !!savedRoom.passwordHash,
      weeklyGoal: savedRoom.weeklyGoal
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST api/rooms/join
// @desc    Verify credentials to join a room
router.post('/join', authMiddleware, async (req, res) => {
  try {
    const { roomId, password } = req.body;
    const room = await Room.findById(roomId);

    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    // Check if room is already full (max 3 members)
    if (room.members.length >= 3 && !room.members.includes(req.user.id)) {
      return res.status(400).json({ message: 'Room is full (maximum 3 members)' });
    }

    // Check password if configured
    if (room.passwordHash) {
      if (!password) {
        return res.status(401).json({ message: 'Password is required to join this room' });
      }
      const isMatch = await bcrypt.compare(password, room.passwordHash);
      if (!isMatch) {
        return res.status(401).json({ message: 'Incorrect room password' });
      }
    }

    // Add user to room members list if not already there
    if (!room.members.includes(req.user.id)) {
      room.members.push(req.user.id);
      await room.save();
    }

    res.json({ success: true, roomId: room._id });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET api/rooms/:id
// @desc    Get room details, weekly progress, and problem queue
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const room = await Room.findById(req.params.id)
      .populate('createdBy', 'username')
      .populate('members', 'username college leetcodeHandle');

    if (!room) {
      return res.status(404).json({ message: 'Room not found' });
    }

    // Fetch the room's problem queue
    let queue = await ProblemQueue.findOne({ roomId: room._id }).populate('problems.addedBy', 'username');
    if (!queue) {
      // Create if it doesn't exist for some reason
      queue = new ProblemQueue({ roomId: room._id, problems: [] });
      await queue.save();
    }

    // Fetch sessions completed in this room this week to calculate progress
    const startOfWeek = new Date();
    startOfWeek.setHours(0,0,0,0);
    // set to current week's Sunday
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());

    // count sessions solved in this room this week (where endedAt is after startOfWeek and solvedBy is not empty)
    const weeklySessions = await Session.find({
      roomId: room._id,
      endedAt: { $gte: startOfWeek },
      solvedBy: { $exists: true, $not: { $size: 0 } }
    });

    res.json({
      room: {
        _id: room._id,
        name: room.name,
        topic: room.topic,
        createdBy: room.createdBy,
        members: room.members,
        weeklyGoal: room.weeklyGoal,
        isPasswordProtected: !!room.passwordHash
      },
      queue: queue.problems,
      weeklySolvedCount: weeklySessions.length
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT api/rooms/:id/goal
// @desc    Update room's weekly goal
router.put('/:id/goal', authMiddleware, async (req, res) => {
  try {
    const { weeklyGoal } = req.body;
    const room = await Room.findById(req.params.id);
    if (!room) return res.status(404).json({ message: 'Room not found' });

    room.weeklyGoal = Number(weeklyGoal) || 5;
    await room.save();
    res.json(room);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST api/rooms/:id/queue
// @desc    Add problem to room queue
router.post('/:id/queue', authMiddleware, async (req, res) => {
  try {
    const { title, link, difficulty } = req.body;
    if (!title) return res.status(400).json({ message: 'Problem title is required' });

    const queue = await ProblemQueue.findOne({ roomId: req.params.id });
    if (!queue) return res.status(404).json({ message: 'Queue not found' });

    queue.problems.push({
      title,
      link: link || '',
      difficulty: difficulty || 'Medium',
      status: 'Todo',
      addedBy: req.user.id
    });

    await queue.save();
    const updatedQueue = await ProblemQueue.findOne({ roomId: req.params.id }).populate('problems.addedBy', 'username');
    res.json(updatedQueue.problems);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT api/rooms/:id/queue/:problemId
// @desc    Update problem in queue (status, difficulty)
router.put('/:id/queue/:problemId', authMiddleware, async (req, res) => {
  try {
    const { status, difficulty } = req.body;
    const queue = await ProblemQueue.findOne({ roomId: req.params.id });
    if (!queue) return res.status(404).json({ message: 'Queue not found' });

    const problem = queue.problems.id(req.params.problemId);
    if (!problem) return res.status(404).json({ message: 'Problem not found in queue' });

    if (status) problem.status = status;
    if (difficulty) problem.difficulty = difficulty;

    await queue.save();
    const updatedQueue = await ProblemQueue.findOne({ roomId: req.params.id }).populate('problems.addedBy', 'username');
    res.json(updatedQueue.problems);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE api/rooms/:id/queue/:problemId
// @desc    Delete problem from queue
router.delete('/:id/queue/:problemId', authMiddleware, async (req, res) => {
  try {
    const queue = await ProblemQueue.findOne({ roomId: req.params.id });
    if (!queue) return res.status(404).json({ message: 'Queue not found' });

    queue.problems.pull(req.params.problemId);
    await queue.save();
    const updatedQueue = await ProblemQueue.findOne({ roomId: req.params.id }).populate('problems.addedBy', 'username');
    res.json(updatedQueue.problems);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT api/rooms/:id/queue/reorder
// @desc    Reorder problem queue
router.put('/:id/queue/reorder', authMiddleware, async (req, res) => {
  try {
    const { problems } = req.body; // array of full items
    const queue = await ProblemQueue.findOne({ roomId: req.params.id });
    if (!queue) return res.status(404).json({ message: 'Queue not found' });

    queue.problems = problems;
    await queue.save();
    const updatedQueue = await ProblemQueue.findOne({ roomId: req.params.id }).populate('problems.addedBy', 'username');
    res.json(updatedQueue.problems);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET api/rooms/session/:id
// @desc    Fetch details of a single past session
router.get('/session/:id', authMiddleware, async (req, res) => {
  try {
    const session = await Session.findById(req.params.id)
      .populate('members', 'username college leetcodeHandle')
      .populate('solvedBy', 'username');
    if (!session) return res.status(404).json({ message: 'Session not found' });
    res.json(session);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
