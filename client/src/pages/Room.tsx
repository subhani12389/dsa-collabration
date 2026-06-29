import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { io, Socket } from 'socket.io-client';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { 
  Users, Award, ChevronLeft, ChevronRight, MessageSquare, BookOpen, 
  Send, Plus, Trash2, CheckCircle2, Circle, Settings, AlertTriangle, ArrowRight 
} from 'lucide-react';
import SharedEditor from '../components/SharedEditor';
import WebRTCHandler from '../components/WebRTCHandler';

interface Problem {
  _id?: string;
  title: string;
  link: string;
  difficulty: string;
  status: 'Todo' | 'In Progress' | 'Done';
  addedBy?: { _id: string; username: string } | string;
}

interface ChatMessage {
  userId: string;
  username: string;
  message: string;
  timestamp: string;
}

interface RoomDetails {
  _id: string;
  name: string;
  topic: string;
  weeklyGoal: number;
  members: { _id: string; username: string; college: string; leetcodeHandle: string }[];
}

const Room: React.FC = () => {
  const { id: roomId } = useParams<{ id: string }>();
  const { user, token, apiUrl } = useAuth();
  const navigate = useNavigate();

  const [socket, setSocket] = useState<Socket | null>(null);
  
  // Layout views
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarTab, setRightSidebarTab] = useState<'thought' | 'chat'>('thought');
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);

  // States
  const [roomDetails, setRoomDetails] = useState<RoomDetails | null>(null);
  const [weeklySolved, setWeeklySolved] = useState(0);
  const [onlineMembers, setOnlineMembers] = useState<{ [socketId: string]: any }>({});
  
  // Real-time states
  const [problem, setProblem] = useState({ title: 'No Problem Selected', link: '', difficulty: 'Medium' });
  const [code, setCode] = useState('// Share your code here...\n');
  const [language, setLanguage] = useState('javascript');
  const [bruteForce, setBruteForce] = useState('');
  const [optimizedApproach, setOptimizedApproach] = useState('');
  const [complexity, setComplexity] = useState({ time: '', space: '' });
  const [edgeCases, setEdgeCases] = useState<string[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  
  // Chat typing
  const [messageInput, setMessageInput] = useState('');
  
  // Problem Queue States
  const [queueProblems, setQueueProblems] = useState<Problem[]>([]);
  const [newProblemForm, setNewProblemForm] = useState({ title: '', link: '', difficulty: 'Medium' });
  const [showAddProblem, setShowAddProblem] = useState(false);

  // Accountability & End Session Modal
  const [showEndSessionModal, setShowEndSessionModal] = useState(false);
  const [solvedByUserIds, setSolvedByUserIds] = useState<string[]>([]);
  const [understandingFeedback, setUnderstandingFeedback] = useState<{ [userId: string]: string }>({});

  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }

    // Load static Room metadata
    fetchRoomMetadata();

    // Connect Socket.IO
    const newSocket = io(apiUrl);
    setSocket(newSocket);

    newSocket.emit('join-room', {
      roomId,
      userId: user?.id,
      username: user?.username
    });

    // Real-time synchronization listeners
    newSocket.on('session-sync', (syncState) => {
      setProblem(syncState.problem);
      setCode(syncState.code);
      setLanguage(syncState.language);
      setBruteForce(syncState.bruteForce);
      setOptimizedApproach(syncState.optimizedApproach);
      setComplexity(syncState.complexity);
      setEdgeCases(syncState.edgeCases || []);
      setChatMessages(syncState.chat || []);
    });

    newSocket.on('room-members-update', (members) => {
      setOnlineMembers(members);
    });

    newSocket.on('thought-update', ({ field, value }) => {
      if (field === 'bruteForce') setBruteForce(value);
      if (field === 'optimizedApproach') setOptimizedApproach(value);
      if (field === 'complexity') setComplexity(value);
      if (field === 'edgeCases') setEdgeCases(value);
      if (field === 'problem') setProblem(value);
    });

    newSocket.on('receive-message', (msg: ChatMessage) => {
      setChatMessages(prev => [...prev, msg]);
      setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    });

    newSocket.on('queue-update', (updatedQueue: Problem[]) => {
      setQueueProblems(updatedQueue);
    });

    newSocket.on('session-saved', ({ sessionId }) => {
      alert('Session saved successfully!');
      setShowEndSessionModal(false);
      // Reload weekly metrics
      fetchRoomMetadata();
    });

    return () => {
      newSocket.disconnect();
    };
  }, [roomId, token]);

  const fetchRoomMetadata = async () => {
    try {
      const res = await fetch(`${apiUrl}/api/rooms/${roomId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setRoomDetails(data.room);
        setQueueProblems(data.queue || []);
        setWeeklySolved(data.weeklySolvedCount || 0);
      }
    } catch (err) {
      console.error('Error fetching room details:', err);
    }
  };

  // Real-time sync emits
  const handleThoughtFieldChange = (field: string, value: any) => {
    if (socket) {
      socket.emit('thought-update', { field, value });
    }
  };

  const addEdgeCase = () => {
    const newList = [...edgeCases, ''];
    setEdgeCases(newList);
    handleThoughtFieldChange('edgeCases', newList);
  };

  const updateEdgeCase = (index: number, val: string) => {
    const newList = [...edgeCases];
    newList[index] = val;
    setEdgeCases(newList);
    handleThoughtFieldChange('edgeCases', newList);
  };

  const removeEdgeCase = (index: number) => {
    const newList = edgeCases.filter((_, i) => i !== index);
    setEdgeCases(newList);
    handleThoughtFieldChange('edgeCases', newList);
  };

  // Text Chat: handle sending messages (with slash command processing)
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim()) return;

    const input = messageInput.trim();
    setMessageInput('');

    // Check for LeetCode slash command: /problem <id>
    if (input.startsWith('/problem ')) {
      const problemId = input.replace('/problem ', '').trim();
      if (problemId && !isNaN(Number(problemId))) {
        if (socket) {
          socket.emit('send-message', `Fetching LeetCode problem #${problemId}...`);
        }
        
        try {
          const res = await fetch(`https://leetcode-api-pied.vercel.app/problem/${problemId}`);
          if (!res.ok) throw new Error('Problem not found');
          const data = await res.json();
          
          const newProblem = {
            title: `${problemId}. ${data.title}`,
            link: `https://leetcode.com/problems/${data.titleSlug}/`,
            difficulty: data.difficulty || 'Medium'
          };

          // Update problem in memory + sync via socket
          setProblem(newProblem);
          if (socket) {
            socket.emit('thought-update', { field: 'problem', value: newProblem });
            socket.emit('send-message', `🎯 Imported Problem: ${newProblem.title} (${newProblem.difficulty})`);
          }
        } catch (err) {
          if (socket) {
            socket.emit('send-message', `❌ Error: Could not find LeetCode problem #${problemId}.`);
          }
        }
      } else {
        if (socket) {
          socket.emit('send-message', `❌ Invalid command. Use /problem <number>`);
        }
      }
    } else {
      // Standard chat message
      if (socket) {
        socket.emit('send-message', input);
      }
    }
  };

  // Problem Queue: add problem to queue
  const handleAddQueueProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProblemForm.title) return;

    try {
      const res = await fetch(`${apiUrl}/api/rooms/${roomId}/queue`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(newProblemForm)
      });
      const data = await res.json();

      if (res.ok) {
        setQueueProblems(data);
        setNewProblemForm({ title: '', link: '', difficulty: 'Medium' });
        setShowAddProblem(false);
        if (socket) socket.emit('queue-update');
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Problem Queue: delete problem
  const handleDeleteQueueProblem = async (problemId: string) => {
    try {
      const res = await fetch(`${apiUrl}/api/rooms/${roomId}/queue/${problemId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setQueueProblems(data);
        if (socket) socket.emit('queue-update');
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Problem Queue: toggle problem status
  const handleToggleStatus = async (prob: Problem) => {
    const nextStatusMap: { [key: string]: 'Todo' | 'In Progress' | 'Done' } = {
      'Todo': 'In Progress',
      'In Progress': 'Done',
      'Done': 'Todo'
    };
    const nextStatus = nextStatusMap[prob.status];

    try {
      const res = await fetch(`${apiUrl}/api/rooms/${roomId}/queue/${prob._id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: nextStatus })
      });
      const data = await res.json();
      if (res.ok) {
        setQueueProblems(data);
        if (socket) socket.emit('queue-update');

        // If marked in progress, auto set it as active problem
        if (nextStatus === 'In Progress' || nextStatus === 'Done') {
          const newActive = { title: prob.title, link: prob.link, difficulty: prob.difficulty };
          setProblem(newActive);
          if (socket) socket.emit('thought-update', { field: 'problem', value: newActive });
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Problem Queue: drag and drop reordering
  const handleDragEnd = async (result: any) => {
    if (!result.destination) return;

    const items = Array.from(queueProblems);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    setQueueProblems(items);

    try {
      const res = await fetch(`${apiUrl}/api/rooms/${roomId}/queue/reorder`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ problems: items })
      });
      const data = await res.json();
      if (res.ok) {
        setQueueProblems(data);
        if (socket) socket.emit('queue-update');
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Save / End Co-Learning Session
  const handleOpenEndSession = () => {
    // pre-fill solvedBy with members who solved it
    setSolvedByUserIds(roomDetails?.members.map(m => m._id) || []);
    setShowEndSessionModal(true);
  };

  const handleToggleSolvedByUser = (userId: string) => {
    if (solvedByUserIds.includes(userId)) {
      setSolvedByUserIds(prev => prev.filter(id => id !== userId));
    } else {
      setSolvedByUserIds(prev => [...prev, userId]);
    }
  };

  const handleFeedbackChange = (userId: string, val: string) => {
    setUnderstandingFeedback(prev => ({
      ...prev,
      [userId]: val
    }));
  };

  const handleSaveSession = () => {
    if (socket) {
      socket.emit('save-session', {
        solvedByUserIds,
        understandingFeedback
      });
    }
  };

  const activeGoalProgress = roomDetails ? Math.min(Math.round((weeklySolved / roomDetails.weeklyGoal) * 100), 100) : 0;

  return (
    <div className="h-screen flex flex-col bg-darkBg text-textPrimary overflow-hidden font-sans">
      {/* Top Header */}
      <header className="bg-darkSurface/80 border-b border-darkBorder px-6 py-3 shrink-0 flex justify-between items-center z-25">
        <div className="flex items-center gap-4">
          <Link to="/" className="text-textMuted hover:text-textPrimary transition-colors">
            <ChevronLeft size={20} />
          </Link>
          <div>
            <h2 className="font-bold text-base text-textPrimary flex items-center gap-2">
              <span>{roomDetails?.name || 'Loading Room...'}</span>
              <span className="bg-accentPurple/10 text-accentPurple border border-accentPurple/25 text-[10px] px-2 py-0.5 rounded font-mono">
                {roomDetails?.topic}
              </span>
            </h2>
            <p className="text-[10px] text-textMuted font-mono">Room ID: {roomId}</p>
          </div>
        </div>

        {/* Presence Indicators */}
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-textMuted font-mono uppercase tracking-wider">Online:</span>
            <div className="flex -space-x-2">
              {Object.values(onlineMembers).map((peer: any, idx) => (
                <div
                  key={idx}
                  style={{ backgroundColor: peer.color, borderColor: '#1e1e2e' }}
                  className="w-7 h-7 rounded-full border-2 flex items-center justify-center font-bold text-xs text-darkBg cursor-help shadow-lg"
                  title={`${peer.username} ${peer.isSpeaking ? '(Speaking)' : ''}`}
                >
                  {peer.username.slice(0, 2).toUpperCase()}
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={handleOpenEndSession}
            className="bg-emerald-600 hover:bg-emerald-500 text-textPrimary px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all shadow-md shadow-emerald-600/20"
          >
            End & Save Session
          </button>
        </div>
      </header>

      {/* Main Workspace Frame */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* LEFT PANEL: Room Details + Problem Queue */}
        {leftSidebarOpen ? (
          <aside className="w-80 bg-darkSurface/40 border-r border-darkBorder flex flex-col h-full overflow-hidden z-20 shrink-0">
            {/* Weekly Goal Progress */}
            <div className="p-4 border-b border-darkBorder/60 bg-darkSurface/20">
              <div className="flex justify-between items-center text-xs font-semibold text-textMuted mb-2">
                <span>Room Goal Progress</span>
                <span className="font-mono">{weeklySolved} / {roomDetails?.weeklyGoal || 5} Done</span>
              </div>
              <div className="w-full bg-[#161622] rounded-full h-2 overflow-hidden border border-darkBorder/40">
                <div
                  style={{ width: `${activeGoalProgress}%` }}
                  className="bg-accentPurple h-full rounded-full transition-all duration-500 shadow-md shadow-accentPurple/50"
                ></div>
              </div>
            </div>

            {/* Problem Queue Header */}
            <div className="p-4 border-b border-darkBorder/40 flex justify-between items-center shrink-0">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <BookOpen size={16} className="text-accentPurple" />
                <span>Problem Queue</span>
              </h3>
              <button
                onClick={() => setShowAddProblem(!showAddProblem)}
                className="text-accentPurple hover:text-accentPurpleHover transition-colors cursor-pointer"
              >
                <Plus size={18} />
              </button>
            </div>

            {/* Add Problem Form overlay-style */}
            {showAddProblem && (
              <form onSubmit={handleAddQueueProblem} className="p-4 bg-darkSurface/80 border-b border-darkBorder/80 space-y-3 shrink-0">
                <input
                  type="text"
                  required
                  placeholder="LeetCode title or ID"
                  value={newProblemForm.title}
                  onChange={e => setNewProblemForm({ ...newProblemForm, title: e.target.value })}
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-1.5 text-xs text-textPrimary focus:outline-none focus:border-accentPurple"
                />
                <input
                  type="text"
                  placeholder="Link (optional)"
                  value={newProblemForm.link}
                  onChange={e => setNewProblemForm({ ...newProblemForm, link: e.target.value })}
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-1.5 text-xs text-textPrimary focus:outline-none focus:border-accentPurple"
                />
                <select
                  value={newProblemForm.difficulty}
                  onChange={e => setNewProblemForm({ ...newProblemForm, difficulty: e.target.value })}
                  className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-1.5 text-xs text-textPrimary focus:outline-none"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setShowAddProblem(false)}
                    className="bg-transparent border border-darkBorder text-textMuted px-2.5 py-1 rounded text-[11px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bg-accentPurple text-textPrimary px-3 py-1 rounded text-[11px] font-bold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            {/* Drag & Drop Queue list */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              <DragDropContext onDragEnd={handleDragEnd}>
                <Droppable droppableId="problem-queue">
                  {(provided) => (
                    <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-2">
                      {queueProblems.map((prob, index) => (
                        <Draggable key={prob._id || index} draggableId={prob._id || String(index)} index={index}>
                          {(provided) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              className="glass rounded-xl p-3 border border-darkBorder/60 hover:border-darkBorder transition-all flex flex-col justify-between"
                            >
                              <div className="flex justify-between items-start gap-2">
                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                  prob.difficulty === 'Easy' ? 'bg-emerald-500/10 text-emerald-400' :
                                  prob.difficulty === 'Medium' ? 'bg-amber-500/10 text-amber-400' :
                                  'bg-red-500/10 text-red-400'
                                }`}>
                                  {prob.difficulty}
                                </span>

                                <button
                                  onClick={() => handleDeleteQueueProblem(prob._id!)}
                                  className="text-textMuted hover:text-red-400 transition-colors cursor-pointer"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>

                              <h4 className="font-bold text-xs text-textPrimary mt-2 line-clamp-1">
                                {prob.link ? (
                                  <a href={prob.link} target="_blank" rel="noopener noreferrer" className="hover:underline">
                                    {prob.title}
                                  </a>
                                ) : (
                                  prob.title
                                )}
                              </h4>

                              <div className="flex justify-between items-center text-[10px] mt-3 pt-2 border-t border-darkBorder/20 text-textMuted">
                                <button
                                  onClick={() => handleToggleStatus(prob)}
                                  className="flex items-center gap-1 hover:text-accentPurple transition-colors"
                                >
                                  {prob.status === 'Done' ? (
                                    <CheckCircle2 size={12} className="text-emerald-500" />
                                  ) : prob.status === 'In Progress' ? (
                                    <Circle size={12} className="text-amber-500 fill-amber-500/20" />
                                  ) : (
                                    <Circle size={12} />
                                  )}
                                  <span>{prob.status}</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </DragDropContext>

              {queueProblems.length === 0 && (
                <div className="text-center py-8 text-textMuted text-xs">
                  No problems in queue. Click the + icon above to plan your session!
                </div>
              )}
            </div>
          </aside>
        ) : null}

        {/* Collapser Toggle button Left */}
        <button
          onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
          className="absolute left-0 top-1/2 -translate-y-1/2 bg-darkSurface border-r border-t border-b border-darkBorder p-1 rounded-r-lg z-30 text-textMuted hover:text-textPrimary cursor-pointer"
        >
          {leftSidebarOpen ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
        </button>

        {/* CENTER PANEL: Screen share + Monaco Code editor */}
        <main className="flex-1 flex flex-col overflow-hidden p-4 gap-4">
          {/* Active WebRTC Mesh streams */}
          <div className="h-2/5 min-h-[220px]">
            <WebRTCHandler
              socket={socket}
              roomId={roomId!}
              userId={user!.id}
              username={user!.username}
              roomMembers={onlineMembers}
            />
          </div>

          {/* Monaco Editor code pad */}
          <div className="flex-1 min-h-[300px]">
            <SharedEditor
              socket={socket}
              roomId={roomId!}
              code={code}
              language={language}
              onCodeChange={setCode}
              onLanguageChange={setLanguage}
            />
          </div>
        </main>

        {/* RIGHT PANEL: Collapsible Thought Panel + Chat */}
        {rightSidebarOpen ? (
          <aside className="w-96 bg-darkSurface/40 border-l border-darkBorder flex flex-col h-full overflow-hidden z-20 shrink-0">
            {/* Tab Selector */}
            <div className="flex border-b border-darkBorder shrink-0 bg-[#161622]/40">
              <button
                onClick={() => setRightSidebarTab('thought')}
                className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all cursor-pointer ${
                  rightSidebarTab === 'thought'
                    ? 'border-accentPurple text-accentPurple bg-darkSurface/20'
                    : 'border-transparent text-textMuted hover:text-textPrimary'
                }`}
              >
                Thought Process
              </button>
              <button
                onClick={() => setRightSidebarTab('chat')}
                className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all cursor-pointer ${
                  rightSidebarTab === 'chat'
                    ? 'border-accentPurple text-accentPurple bg-darkSurface/20'
                    : 'border-transparent text-textMuted hover:text-textPrimary'
                }`}
              >
                Text Chat
              </button>
            </div>

            {/* TAB CONTENT: Thought Process */}
            {rightSidebarTab === 'thought' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Active Problem Card */}
                <div className="bg-[#1a1a29] border border-accentPurple/20 rounded-xl p-4">
                  <span className="text-[9px] uppercase font-mono tracking-wider text-accentPurple">Active Problem</span>
                  <h3 className="font-extrabold text-sm text-textPrimary mt-1">{problem.title}</h3>
                  {problem.link && (
                    <a
                      href={problem.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-textSecondary hover:underline mt-1 inline-flex items-center gap-1"
                    >
                      <span>LeetCode Link</span>
                      <ArrowRight size={10} />
                    </a>
                  )}
                </div>

                {/* Problem Statement input */}
                <div>
                  <label className="block text-xs font-bold text-textMuted uppercase tracking-wider mb-1.5">Problem Statement / Context</label>
                  <textarea
                    value={problem.title === 'No Problem Selected' ? '' : problem.title}
                    onChange={(e) => {
                      const updated = { ...problem, title: e.target.value };
                      setProblem(updated);
                      handleThoughtFieldChange('problem', updated);
                    }}
                    placeholder="Describe the problem, constraints, or paste LeetCode description..."
                    className="w-full h-24 bg-[#161622] border border-darkBorder rounded-lg p-2.5 text-xs text-textPrimary focus:outline-none focus:border-accentPurple resize-none"
                  />
                </div>

                {/* Brute Force Approach */}
                <div>
                  <label className="block text-xs font-bold text-textMuted uppercase tracking-wider mb-1.5">Brute Force Approach</label>
                  <textarea
                    value={bruteForce}
                    onChange={(e) => {
                      setBruteForce(e.target.value);
                      handleThoughtFieldChange('bruteForce', e.target.value);
                    }}
                    placeholder="Outline your initial thoughts, simple loop, O(2^n) or O(n^2) ideas..."
                    className="w-full h-24 bg-[#161622] border border-darkBorder rounded-lg p-2.5 text-xs text-textPrimary focus:outline-none focus:border-accentPurple resize-none"
                  />
                </div>

                {/* Optimized Approach */}
                <div>
                  <label className="block text-xs font-bold text-textMuted uppercase tracking-wider mb-1.5">Optimized Approach</label>
                  <textarea
                    value={optimizedApproach}
                    onChange={(e) => {
                      setOptimizedApproach(e.target.value);
                      handleThoughtFieldChange('optimizedApproach', e.target.value);
                    }}
                    placeholder="Describe how to optimize (HashMap, Two Pointers, DP, etc.)..."
                    className="w-full h-24 bg-[#161622] border border-darkBorder rounded-lg p-2.5 text-xs text-textPrimary focus:outline-none focus:border-accentPurple resize-none"
                  />
                </div>

                {/* Complexity input fields */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-textMuted uppercase tracking-wider mb-1.5">Time Complexity</label>
                    <input
                      type="text"
                      placeholder="e.g. O(n log n)"
                      value={complexity.time}
                      onChange={(e) => {
                        const updated = { ...complexity, time: e.target.value };
                        setComplexity(updated);
                        handleThoughtFieldChange('complexity', updated);
                      }}
                      className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-2 text-xs text-textPrimary focus:outline-none focus:border-accentPurple"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-textMuted uppercase tracking-wider mb-1.5">Space Complexity</label>
                    <input
                      type="text"
                      placeholder="e.g. O(n)"
                      value={complexity.space}
                      onChange={(e) => {
                        const updated = { ...complexity, space: e.target.value };
                        setComplexity(updated);
                        handleThoughtFieldChange('complexity', updated);
                      }}
                      className="w-full bg-[#161622] border border-darkBorder rounded-lg px-3 py-2 text-xs text-textPrimary focus:outline-none focus:border-accentPurple"
                    />
                  </div>
                </div>

                {/* Edge Cases bullets */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-bold text-textMuted uppercase tracking-wider">Edge Cases</label>
                    <button
                      onClick={addEdgeCase}
                      className="text-xs text-accentPurple hover:underline cursor-pointer"
                    >
                      + Add Case
                    </button>
                  </div>

                  <div className="space-y-2">
                    {edgeCases.map((edge, index) => (
                      <div key={index} className="flex gap-2 items-center">
                        <input
                          type="text"
                          placeholder="e.g. Empty array, negative values"
                          value={edge}
                          onChange={(e) => updateEdgeCase(index, e.target.value)}
                          className="flex-1 bg-[#161622] border border-darkBorder rounded-lg px-3 py-1.5 text-xs text-textPrimary focus:outline-none"
                        />
                        <button
                          onClick={() => removeEdgeCase(index)}
                          className="text-textMuted hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: Chat Panel */}
            {rightSidebarTab === 'chat' && (
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {chatMessages.map((msg, index) => {
                    const isSelf = msg.userId === user?.id;
                    return (
                      <div key={index} className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
                        <span className="text-[10px] text-textMuted font-mono mb-1">{msg.username}</span>
                        <div
                          className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                            isSelf
                              ? 'bg-accentPurple text-textPrimary rounded-tr-none'
                              : 'bg-[#1a1a26] border border-darkBorder text-textPrimary rounded-tl-none'
                          }`}
                        >
                          {msg.message}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatBottomRef} />
                </div>

                {/* Chat Input */}
                <form onSubmit={handleSendMessage} className="p-3 border-t border-darkBorder bg-darkSurface/30 flex gap-2 shrink-0">
                  <input
                    type="text"
                    placeholder="Type a message or /problem <ID>..."
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    className="flex-1 bg-[#161622] border border-darkBorder rounded-lg px-3 py-2 text-xs text-textPrimary focus:outline-none focus:border-accentPurple"
                  />
                  <button
                    type="submit"
                    className="bg-accentPurple hover:bg-accentPurpleHover text-textPrimary p-2 rounded-lg cursor-pointer transition-colors"
                  >
                    <Send size={14} />
                  </button>
                </form>
              </div>
            )}
          </aside>
        ) : null}

        {/* Collapser Toggle button Right */}
        <button
          onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
          className="absolute right-0 top-1/2 -translate-y-1/2 bg-darkSurface border-l border-t border-b border-darkBorder p-1 rounded-l-lg z-30 text-textMuted hover:text-textPrimary cursor-pointer"
        >
          {rightSidebarOpen ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* Save Session & End Session Modal */}
      {showEndSessionModal && roomDetails && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="w-full max-w-lg bg-darkSurface border border-darkBorder rounded-2xl p-6 shadow-2xl overflow-y-auto max-h-[85vh]">
            <div className="flex items-center gap-3 text-amber-400 mb-3">
              <AlertTriangle size={24} />
              <h3 className="text-xl font-bold text-textPrimary">End Co-Learning Session</h3>
            </div>
            
            <p className="text-xs text-textMuted mb-6">
              This will save the current problem details, approaches, edge cases, and code pad changes to your room history database, then refresh the room.
            </p>

            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-2">Who solved this problem?</h4>
                <div className="space-y-2">
                  {roomDetails.members.map(member => (
                    <label key={member._id} className="flex items-center gap-3 bg-[#161622] px-3 py-2.5 rounded-xl border border-darkBorder/40 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={solvedByUserIds.includes(member._id)}
                        onChange={() => handleToggleSolvedByUser(member._id)}
                        className="rounded border-darkBorder accent-accentPurple focus:ring-0"
                      />
                      <span className="text-xs">{member.username}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-2">Did you fully understand the problem?</h4>
                <div className="space-y-3">
                  {roomDetails.members.map(member => (
                    <div key={member._id} className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-textMuted">{member.username}'s understanding:</label>
                      <select
                        value={understandingFeedback[member._id] || 'Yes'}
                        onChange={(e) => handleFeedbackChange(member._id, e.target.value)}
                        className="bg-[#161622] border border-darkBorder rounded-lg px-3 py-1.5 text-xs text-textPrimary focus:outline-none"
                      >
                        <option value="Yes">Yes, fully understood</option>
                        <option value="Partially">Partially understood</option>
                        <option value="No">No, need to revisit</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-3 justify-end pt-6 mt-6 border-t border-darkBorder/40">
              <button
                type="button"
                onClick={() => setShowEndSessionModal(false)}
                className="bg-transparent border border-darkBorder hover:bg-darkBorder/40 px-4 py-2 rounded-lg text-xs text-textMuted cursor-pointer font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSession}
                className="bg-emerald-600 hover:bg-emerald-500 text-textPrimary px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition-all shadow-md shadow-emerald-600/20"
              >
                Save & Restart Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Room;
