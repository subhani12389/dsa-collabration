const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  college: { type: String, default: '' },
  leetcodeHandle: { type: String, default: '' },
  streakCount: { type: Number, default: 0 },
  lastActiveDate: { type: String, default: '' } // YYYY-MM-DD
}, { timestamps: true });

const RoomSchema = new mongoose.Schema({
  name: { type: String, required: true },
  passwordHash: { type: String, default: null }, // Optional password
  topic: { type: String, default: 'General' }, // Arrays, Trees, DP, Graphs, etc.
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  weeklyGoal: { type: Number, default: 5 } // Weekly target problem count
}, { timestamps: true });

const SessionSchema = new mongoose.Schema({
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  problem: {
    title: { type: String, required: true },
    link: { type: String, default: '' },
    difficulty: { type: String, default: 'Medium' } // Easy, Medium, Hard
  },
  code: { type: String, default: '' },
  language: { type: String, default: 'javascript' },
  bruteForce: { type: String, default: '' },
  optimizedApproach: { type: String, default: '' },
  complexity: {
    time: { type: String, default: '' },
    space: { type: String, default: '' }
  },
  edgeCases: [{ type: String }],
  chat: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    username: { type: String, required: true },
    message: { type: String, required: true },
    timestamp: { type: Date, default: Date.now }
  }],
  duration: { type: Number, default: 0 }, // in seconds
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date },
  solvedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true });

const ProblemQueueSchema = new mongoose.Schema({
  roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true, unique: true },
  problems: [{
    title: { type: String, required: true },
    link: { type: String, default: '' },
    difficulty: { type: String, default: 'Medium' }, // Easy, Medium, Hard
    status: { type: String, enum: ['Todo', 'In Progress', 'Done'], default: 'Todo' },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }]
}, { timestamps: true });

module.exports = {
  User: mongoose.model('User', UserSchema),
  Room: mongoose.model('Room', RoomSchema),
  Session: mongoose.model('Session', SessionSchema),
  ProblemQueue: mongoose.model('ProblemQueue', ProblemQueueSchema)
};
