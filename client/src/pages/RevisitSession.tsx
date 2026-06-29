import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ChevronLeft, Calendar, Clock, Users, CheckCircle, AlertCircle, ArrowLeft } from 'lucide-react';
import SharedEditor from '../components/SharedEditor';

interface SessionDetail {
  _id: string;
  problem: { title: string; link: string; difficulty: string };
  code: string;
  language: string;
  bruteForce: string;
  optimizedApproach: string;
  complexity: { time: string; space: string };
  edgeCases: string[];
  chat: { username: string; message: string; timestamp: string }[];
  duration: number;
  endedAt: string;
  members: { username: string; college: string }[];
  solvedBy: { username: string }[];
}

const RevisitSession: React.FC = () => {
  const { id: sessionId } = useParams<{ id: string }>();
  const { token, apiUrl } = useAuth();
  const navigate = useNavigate();

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }
    fetchSessionDetails();
  }, [sessionId, token]);

  const fetchSessionDetails = async () => {
    try {
      const res = await fetch(`${apiUrl}/api/rooms/session/${sessionId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setSession(data);
      } else {
        alert(data.message || 'Failed to fetch session');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-darkBg flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-accentPurple"></div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-darkBg flex flex-col items-center justify-center p-6 text-center">
        <AlertCircle size={48} className="text-red-400 mb-4" />
        <h3 className="text-xl font-bold">Session Not Found</h3>
        <Link to="/" className="mt-4 text-accentPurple hover:underline flex items-center gap-1.5">
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-darkBg text-textPrimary overflow-hidden font-sans">
      {/* Top Header */}
      <header className="bg-darkSurface/80 border-b border-darkBorder px-6 py-4 shrink-0 flex justify-between items-center z-10">
        <div className="flex items-center gap-4">
          <Link to="/" className="text-textMuted hover:text-textPrimary transition-colors">
            <ChevronLeft size={20} />
          </Link>
          <div>
            <h2 className="font-bold text-base flex items-center gap-2">
              <span>Revisit: {session.problem.title}</span>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                session.problem.difficulty === 'Easy' ? 'bg-emerald-500/10 text-emerald-400' :
                session.problem.difficulty === 'Medium' ? 'bg-amber-500/10 text-amber-400' :
                'bg-red-500/10 text-red-400'
              }`}>
                {session.problem.difficulty}
              </span>
            </h2>
            <p className="text-[10px] text-textMuted font-mono">
              Session completed on {new Date(session.endedAt).toLocaleDateString()}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs text-textMuted">
          <span className="flex items-center gap-1.5">
            <Clock size={14} />
            Duration: {Math.round(session.duration / 60)} minutes
          </span>
          <span className="flex items-center gap-1.5">
            <Users size={14} />
            {session.members.length} participants
          </span>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Side: Thought Process Panel (Read Only) */}
        <aside className="w-[30%] bg-darkSurface/40 border-r border-darkBorder p-4 overflow-y-auto space-y-4 shrink-0">
          <h3 className="font-bold text-sm text-accentPurple uppercase tracking-wider mb-2">Saved Thought Process</h3>

          {/* Problem link */}
          {session.problem.link && (
            <div className="bg-[#1a1a29] border border-accentPurple/20 rounded-xl p-3">
              <a
                href={session.problem.link}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-textSecondary hover:underline block truncate"
              >
                LeetCode Problem Link
              </a>
            </div>
          )}

          {/* Brute force */}
          <div>
            <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-1">Brute Force Approach</h4>
            <div className="bg-[#161622] border border-darkBorder rounded-lg p-3 text-xs text-textPrimary whitespace-pre-wrap leading-relaxed">
              {session.bruteForce || 'No brute force approach documented.'}
            </div>
          </div>

          {/* Optimized */}
          <div>
            <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-1">Optimized Approach</h4>
            <div className="bg-[#161622] border border-darkBorder rounded-lg p-3 text-xs text-textPrimary whitespace-pre-wrap leading-relaxed">
              {session.optimizedApproach || 'No optimized approach documented.'}
            </div>
          </div>

          {/* Complexities */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-1">Time Complexity</h4>
              <div className="bg-[#161622] border border-darkBorder rounded-lg p-2.5 text-xs text-textPrimary text-center font-mono">
                {session.complexity.time || 'N/A'}
              </div>
            </div>
            <div>
              <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-1">Space Complexity</h4>
              <div className="bg-[#161622] border border-darkBorder rounded-lg p-2.5 text-xs text-textPrimary text-center font-mono">
                {session.complexity.space || 'N/A'}
              </div>
            </div>
          </div>

          {/* Edge cases */}
          {session.edgeCases.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-1.5">Edge Cases considered</h4>
              <ul className="list-disc list-inside space-y-1 text-xs text-textMuted">
                {session.edgeCases.map((edge, idx) => (
                  <li key={idx} className="text-textPrimary">{edge}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Solved status */}
          <div className="pt-2 border-t border-darkBorder/40">
            <h4 className="text-xs font-bold text-textMuted uppercase tracking-wider mb-2">Solved By</h4>
            <div className="space-y-1.5">
              {session.members.map((member, idx) => {
                const solved = session.solvedBy.some(s => s.username === member.username);
                return (
                  <div key={idx} className="flex items-center gap-2 text-xs">
                    {solved ? (
                      <CheckCircle size={14} className="text-emerald-500" />
                    ) : (
                      <AlertCircle size={14} className="text-textMuted" />
                    )}
                    <span className={solved ? 'text-textPrimary font-semibold' : 'text-textMuted'}>
                      {member.username} {solved ? '(Marked Solved)' : '(Revisiting)'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Center: Monaco Editor & Chat history */}
        <main className="flex-1 flex flex-col overflow-hidden p-4 gap-4">
          {/* Read Only Monaco Editor */}
          <div className="flex-1 min-h-[300px]">
            <SharedEditor
              socket={null}
              roomId=""
              code={session.code}
              language={session.language}
              onCodeChange={() => {}}
              onLanguageChange={() => {}}
              isReadOnly={true}
            />
          </div>
        </main>

        {/* Right Side: Chat Logs */}
        <aside className="w-80 bg-darkSurface/40 border-l border-darkBorder flex flex-col h-full overflow-hidden shrink-0">
          <div className="p-4 border-b border-darkBorder shrink-0 bg-[#161622]/40">
            <h3 className="font-bold text-xs uppercase tracking-wider text-accentPurple">Session Chat Log</h3>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {session.chat.map((msg, index) => (
              <div key={index} className="flex flex-col items-start">
                <span className="text-[9px] text-textMuted font-mono mb-1">
                  {msg.username} • {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <div className="max-w-[90%] rounded-xl px-3 py-2 text-xs bg-[#1a1a26] border border-darkBorder text-textPrimary rounded-tl-none">
                  {msg.message}
                </div>
              </div>
            ))}
            {session.chat.length === 0 && (
              <div className="text-center py-8 text-textMuted text-xs">
                No chat messages recorded in this session.
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default RevisitSession;
