import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Plus, Users, Calendar, Award, Flame, LogOut, Lock, BookOpen, Clock } from 'lucide-react';

interface Room {
  _id: string;
  name: string;
  topic: string;
  membersCount: number;
  isPasswordProtected: boolean;
  weeklyGoal: number;
}

interface PastSession {
  id: string;
  problemTitle: string;
  difficulty: string;
  topic: string;
  roomName: string;
  duration: number;
  endedAt: string;
  membersCount: number;
  isSolved: boolean;
}

const Dashboard: React.FC = () => {
  const { user, token, logout, apiUrl } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState({
    totalSessions: 0,
    problemsSolvedCount: 0,
    topicChartData: [] as { topic: string; count: number }[],
    streak: 0,
    pastSessions: [] as PastSession[]
  });
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals / forms
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    password: '',
    topic: 'Arrays',
    weeklyGoal: 5
  });

  const [joiningRoom, setJoiningRoom] = useState<Room | null>(null);
  const [joinPassword, setJoinPassword] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }
    fetchData();
  }, [token]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch stats
      const statsRes = await fetch(`${apiUrl}/api/auth/stats`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const statsData = await statsRes.json();

      // Fetch rooms
      const roomsRes = await fetch(`${apiUrl}/api/rooms`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const roomsData = await roomsRes.json();

      if (statsRes.ok) setStats(statsData);
      if (roomsRes.ok) setRooms(roomsData);
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${apiUrl}/api/rooms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(createForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create room');

      setShowCreateModal(false);
      setCreateForm({ name: '', password: '', topic: 'Arrays', weeklyGoal: 5 });
      fetchData();
      navigate(`/room/${data._id}`);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joiningRoom) return;
    setJoinError(null);

    try {
      const res = await fetch(`${apiUrl}/api/rooms/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ roomId: joiningRoom._id, password: joinPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to join room');

      setJoiningRoom(null);
      setJoinPassword('');
      navigate(`/room/${joiningRoom._id}`);
    } catch (err: any) {
      setJoinError(err.message || 'Incorrect password');
    }
  };

  const handleRoomClick = (room: Room) => {
    if (room.isPasswordProtected) {
      setJoiningRoom(room);
      setJoinPassword('');
      setJoinError(null);
    } else {
      navigate(`/room/${room._id}`);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-darkBg flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-accentPurple"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-darkBg pb-12">
      {/* Navbar */}
      <header className="border-b border-darkBorder bg-darkSurface/60 backdrop-blur-md sticky top-0 z-10 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accentPurple flex items-center justify-center font-bold text-lg text-textPrimary shadow-lg shadow-accentPurple/25">
            {user?.username.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="font-bold text-lg text-textPrimary">DSA Co-Lab</h1>
            <p className="text-xs text-textMuted">{user?.college || 'Co-learning Lounge'}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {user?.leetcodeHandle && (
            <span className="bg-[#f89f1b]/10 border border-[#f89f1b]/20 text-[#f89f1b] text-xs px-3 py-1.5 rounded-full font-mono">
              LeetCode: @{user.leetcodeHandle}
            </span>
          )}
          <button
            onClick={logout}
            className="flex items-center gap-2 hover:text-red-400 text-textMuted transition-all font-medium text-sm cursor-pointer"
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 mt-8 space-y-8">
        {/* Welcome Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight">Hey, {user?.username}!</h2>
            <p className="text-textMuted mt-1">Ready to solve problems with your team today?</p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="bg-accentPurple hover:bg-accentPurpleHover text-textPrimary px-5 py-2.5 rounded-xl font-medium flex items-center gap-2 cursor-pointer shadow-lg shadow-accentPurple/20 transition-all text-sm"
          >
            <Plus size={18} />
            <span>Create Collaboration Room</span>
          </button>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="glass rounded-2xl p-6 flex items-center gap-5 border border-darkBorder">
            <div className="p-4 rounded-xl bg-accentPurple/10 text-accentPurple">
              <Calendar size={24} />
            </div>
            <div>
              <p className="text-xs font-semibold text-textMuted uppercase tracking-wider">Sessions Attended</p>
              <h3 className="text-3xl font-extrabold mt-1">{stats.totalSessions}</h3>
            </div>
          </div>

          <div className="glass rounded-2xl p-6 flex items-center gap-5 border border-darkBorder">
            <div className="p-4 rounded-xl bg-emerald-500/10 text-emerald-400">
              <Award size={24} />
            </div>
            <div>
              <p className="text-xs font-semibold text-textMuted uppercase tracking-wider">Problems Solved</p>
              <h3 className="text-3xl font-extrabold mt-1">{stats.problemsSolvedCount}</h3>
            </div>
          </div>

          <div className="glass rounded-2xl p-6 flex items-center gap-5 border border-darkBorder">
            <div className="p-4 rounded-xl bg-amber-500/10 text-amber-400">
              <Flame size={24} />
            </div>
            <div>
              <p className="text-xs font-semibold text-textMuted uppercase tracking-wider">Session Streak</p>
              <h3 className="text-3xl font-extrabold mt-1">{stats.streak} {stats.streak === 1 ? 'day' : 'days'}</h3>
            </div>
          </div>

          <div className="glass rounded-2xl p-6 flex items-center gap-5 border border-darkBorder">
            <div className="p-4 rounded-xl bg-indigo-500/10 text-indigo-400">
              <Users size={24} />
            </div>
            <div>
              <p className="text-xs font-semibold text-textMuted uppercase tracking-wider">Active Rooms</p>
              <h3 className="text-3xl font-extrabold mt-1">{rooms.length}</h3>
            </div>
          </div>
        </div>

        {/* Charts & Topic Coverage */}
        {stats.topicChartData.length > 0 && (
          <div className="glass rounded-2xl p-6 border border-darkBorder">
            <h3 className="text-lg font-bold mb-4">Topic Coverage Breakdown</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.topicChartData}>
                  <XAxis dataKey="topic" stroke="#9ca3af" fontSize={12} tickLine={false} />
                  <YAxis stroke="#9ca3af" fontSize={12} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#2a2a3e', borderColor: '#3e3e56', color: '#f8f8f2' }}
                  />
                  <Bar dataKey="count" fill="#7c6af7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Bottom Section: Rooms and History */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Active Rooms */}
          <div className="lg:col-span-7 space-y-4">
            <h3 className="text-xl font-bold flex items-center gap-2">
              <BookOpen size={20} className="text-accentPurple" />
              <span>Available Collaboration Rooms</span>
            </h3>

            {rooms.length === 0 ? (
              <div className="glass rounded-2xl p-8 text-center border border-darkBorder">
                <p className="text-textMuted">No active rooms found. Create one to start collaborating!</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {rooms.map(room => (
                  <div
                    key={room._id}
                    onClick={() => handleRoomClick(room)}
                    className="glass rounded-2xl p-5 border border-darkBorder hover:border-accentPurple transition-all duration-300 cursor-pointer flex flex-col justify-between h-44 group relative overflow-hidden"
                  >
                    <div className="absolute top-0 right-0 w-24 h-24 bg-accentPurple/5 rounded-full filter blur-xl group-hover:bg-accentPurple/10 transition-all"></div>
                    <div>
                      <div className="flex justify-between items-start">
                        <span className="bg-accentPurple/15 text-accentPurple text-xs font-semibold px-2.5 py-1 rounded-md">
                          {room.topic}
                        </span>
                        {room.isPasswordProtected && (
                          <Lock size={14} className="text-textMuted" />
                        )}
                      </div>
                      <h4 className="font-bold text-lg text-textPrimary mt-3 group-hover:text-[#9785ff] transition-colors line-clamp-1">
                        {room.name}
                      </h4>
                    </div>

                    <div className="flex justify-between items-center text-xs text-textMuted border-t border-darkBorder/40 pt-3 mt-4">
                      <span className="flex items-center gap-1.5">
                        <Users size={14} />
                        {room.membersCount} / 3 members
                      </span>
                      <span>Goal: {room.weeklyGoal} / week</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Session History */}
          <div className="lg:col-span-5 space-y-4">
            <h3 className="text-xl font-bold flex items-center gap-2">
              <Clock size={20} className="text-accentPurple" />
              <span>Your Session History</span>
            </h3>

            {stats.pastSessions.length === 0 ? (
              <div className="glass rounded-2xl p-8 text-center border border-darkBorder">
                <p className="text-textMuted">No completed sessions yet. Join a room and save a session to start tracking!</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                {stats.pastSessions.map(session => (
                  <div
                    key={session.id}
                    className="glass rounded-xl p-4 border border-darkBorder flex justify-between items-center gap-4 hover:border-darkBorder/80 transition-all"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          session.difficulty === 'Easy' ? 'bg-emerald-500/10 text-emerald-400' :
                          session.difficulty === 'Medium' ? 'bg-amber-500/10 text-amber-400' :
                          'bg-red-500/10 text-red-400'
                        }`}>
                          {session.difficulty}
                        </span>
                        <span className="text-[10px] text-textMuted font-mono">
                          {session.topic}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm text-textPrimary truncate">{session.problemTitle}</h4>
                      <p className="text-[11px] text-textMuted mt-0.5">
                        {session.roomName} • {Math.round(session.duration / 60)}m
                      </p>
                    </div>

                    <button
                      onClick={() => navigate(`/revisit/${session.id}`)}
                      className="shrink-0 text-xs bg-darkBorder hover:bg-accentPurple hover:text-textPrimary text-textSecondary font-semibold px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                    >
                      Revisit
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Create Room Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="w-full max-w-md bg-darkSurface border border-darkBorder rounded-2xl p-6 shadow-2xl">
            <h3 className="text-xl font-bold mb-4">Create Collaboration Room</h3>
            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-textMuted mb-1.5">Room Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. DP Masters"
                  value={createForm.name}
                  onChange={e => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-2 text-sm text-textPrimary focus:outline-none focus:border-accentPurple"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-textMuted mb-1.5">Topic Tag</label>
                  <select
                    value={createForm.topic}
                    onChange={e => setCreateForm({ ...createForm, topic: e.target.value })}
                    className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-2 text-sm text-textPrimary focus:outline-none focus:border-accentPurple"
                  >
                    <option value="Arrays">Arrays</option>
                    <option value="Strings">Strings</option>
                    <option value="Linked Lists">Linked Lists</option>
                    <option value="Trees">Trees</option>
                    <option value="Graphs">Graphs</option>
                    <option value="DP">DP</option>
                    <option value="Recursion">Recursion</option>
                    <option value="Sorting">Sorting</option>
                    <option value="General">General</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-textMuted mb-1.5">Weekly Goal (Solved)</label>
                  <input
                    type="number"
                    min="1"
                    value={createForm.weeklyGoal}
                    onChange={e => setCreateForm({ ...createForm, weeklyGoal: Number(e.target.value) || 5 })}
                    className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-2 text-sm text-textPrimary focus:outline-none focus:border-accentPurple"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-textMuted mb-1.5">Room Password (Optional)</label>
                <input
                  type="password"
                  placeholder="Leave empty for public access"
                  value={createForm.password}
                  onChange={e => setCreateForm({ ...createForm, password: e.target.value })}
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-2 text-sm text-textPrimary focus:outline-none focus:border-accentPurple"
                />
              </div>

              <div className="flex gap-3 justify-end pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="bg-transparent border border-darkBorder hover:bg-darkBorder/40 px-4 py-2 rounded-lg text-sm text-textMuted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-accentPurple hover:bg-accentPurpleHover text-textPrimary px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join Password Modal */}
      {joiningRoom && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="w-full max-w-sm bg-darkSurface border border-darkBorder rounded-2xl p-6 shadow-2xl">
            <h3 className="text-xl font-bold mb-2">Room Password Required</h3>
            <p className="text-xs text-textMuted mb-4">The room "{joiningRoom.name}" is password protected.</p>
            <form onSubmit={handleJoinRoom} className="space-y-4">
              <div>
                <input
                  type="password"
                  required
                  placeholder="Enter room password"
                  value={joinPassword}
                  onChange={e => setJoinPassword(e.target.value)}
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-2 text-sm text-textPrimary focus:outline-none focus:border-accentPurple"
                />
              </div>

              {joinError && (
                <p className="text-xs text-red-400">{joinError}</p>
              )}

              <div className="flex gap-3 justify-end pt-3">
                <button
                  type="button"
                  onClick={() => setJoiningRoom(null)}
                  className="bg-transparent border border-darkBorder hover:bg-darkBorder/40 px-4 py-2 rounded-lg text-sm text-textMuted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-accentPurple hover:bg-accentPurpleHover text-textPrimary px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Join Room
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
