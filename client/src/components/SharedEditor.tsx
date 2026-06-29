import React, { useEffect, useRef, useState } from 'react';
import Editor, { Monaco } from '@monaco-editor/react';
import { Socket } from 'socket.io-client';
import { Play, Terminal } from 'lucide-react';

interface SharedEditorProps {
  socket: Socket | null;
  roomId: string;
  code: string;
  language: string;
  onCodeChange: (code: string) => void;
  onLanguageChange: (language: string) => void;
  isReadOnly?: boolean;
}

interface PeerCursor {
  socketId: string;
  username: string;
  color: string;
  position: { lineNumber: number; column: number } | null;
}

// Judge0 Language ID Mapping
const JUDGE0_LANG_IDS: { [key: string]: number } = {
  cpp: 54,        // C++ (GCC 9.2.0)
  java: 62,       // Java (OpenJDK 13.0.1)
  python: 71,     // Python (3.8.1)
  javascript: 63  // JavaScript (Node.js 12.14.0)
};

const SharedEditor: React.FC<SharedEditorProps> = ({
  socket,
  roomId,
  code,
  language,
  onCodeChange,
  onLanguageChange,
  isReadOnly = false
}) => {
  const editorRef = useRef<any>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const [stdout, setStdout] = useState<string>('');
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [stdin, setStdin] = useState<string>('');
  
  // Track remote cursors in state
  const [remoteCursors, setRemoteCursors] = useState<{ [socketId: string]: PeerCursor }>({});
  const decorationIdsRef = useRef<{ [socketId: string]: string[] }>({});

  // Helper: Inject custom CSS for remote user cursor colors
  const updateStyleForPeer = (socketId: string, color: string, username: string) => {
    const styleId = `peer-style-${socketId}`;
    let styleEl = document.getElementById(styleId) as HTMLStyleElement;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.innerHTML = `
      .cursor-${socketId} {
        background-color: ${color} !important;
        width: 2px !important;
      }
      .label-${socketId}::after {
        content: "${username}";
        position: absolute;
        top: -16px;
        left: 0;
        background-color: ${color} !important;
        color: #1e1e2e;
        font-size: 9px;
        font-weight: bold;
        font-family: sans-serif;
        padding: 0px 4px;
        border-radius: 2px;
        white-space: nowrap;
        pointer-events: none;
        box-shadow: 0 2px 4px rgba(0,0,0,0.3);
      }
    `;
  };

  const removeStyleForPeer = (socketId: string) => {
    const styleEl = document.getElementById(`peer-style-${socketId}`);
    if (styleEl) styleEl.remove();
  };

  useEffect(() => {
    if (!socket || isReadOnly) return;

    // Listen for code sync
    socket.on('code-change', (newCode: string) => {
      if (editorRef.current && editorRef.current.getValue() !== newCode) {
        // Preserving cursor selection position before updating text
        const selection = editorRef.current.getSelection();
        editorRef.current.setValue(newCode);
        if (selection) editorRef.current.setSelection(selection);
      }
      onCodeChange(newCode);
    });

    socket.on('language-change', (newLanguage: string) => {
      onLanguageChange(newLanguage);
    });

    // Listen for peer cursor moves
    socket.on('cursor-move', ({ socketId, username, color, position }) => {
      updateStyleForPeer(socketId, color, username);
      setRemoteCursors(prev => ({
        ...prev,
        [socketId]: { socketId, username, color, position }
      }));
    });

    // Clean up cursor on peer disconnect
    socket.on('peer-left', ({ socketId }) => {
      removeStyleForPeer(socketId);
      setRemoteCursors(prev => {
        const copy = { ...prev };
        delete copy[socketId];
        return copy;
      });
      if (decorationIdsRef.current[socketId] && editorRef.current) {
        editorRef.current.deltaDecorations(decorationIdsRef.current[socketId], []);
        delete decorationIdsRef.current[socketId];
      }
    });

    return () => {
      socket.off('code-change');
      socket.off('language-change');
      socket.off('cursor-move');
      socket.off('peer-left');
      Object.keys(remoteCursors).forEach(removeStyleForPeer);
    };
  }, [socket, isReadOnly]);

  // Update decorations in Monaco Editor when remote cursors state changes
  useEffect(() => {
    if (!editorRef.current || !monacoRef.current || isReadOnly) return;

    const monaco = monacoRef.current;
    const editor = editorRef.current;

    Object.keys(remoteCursors).forEach(socketId => {
      const peer = remoteCursors[socketId];
      const oldDecorations = decorationIdsRef.current[socketId] || [];

      if (!peer.position) {
        decorationIdsRef.current[socketId] = editor.deltaDecorations(oldDecorations, []);
        return;
      }

      const { lineNumber, column } = peer.position;

      // Define two decorations: one for caret line marker, one for name tag label
      const newDecorations = [
        {
          range: new monaco.Range(lineNumber, column, lineNumber, column + 1),
          options: {
            className: `remote-cursor-decoration cursor-${socketId}`,
            beforeContentClassName: `remote-cursor-label-decoration label-${socketId}`
          }
        }
      ];

      decorationIdsRef.current[socketId] = editor.deltaDecorations(oldDecorations, newDecorations);
    });
  }, [remoteCursors, isReadOnly]);

  const handleEditorDidMount = (editor: any, monaco: Monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    if (isReadOnly) return;

    // Track local cursor position changes and emit to socket
    editor.onDidChangeCursorPosition((e: any) => {
      if (socket) {
        socket.emit('cursor-move', {
          lineNumber: e.position.lineNumber,
          column: e.position.column
        });
      }
    });
  };

  const handleEditorChange = (value: string | undefined) => {
    const val = value || '';
    onCodeChange(val);
    if (socket && !isReadOnly) {
      socket.emit('code-change', val);
    }
  };

  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLang = e.target.value;
    onLanguageChange(newLang);
    if (socket && !isReadOnly) {
      socket.emit('language-change', newLang);
    }
  };

  // Run Code via Judge0 Public API
  const handleRunCode = async () => {
    if (!code || isRunning) return;
    setIsRunning(true);
    setStdout('Running code...');

    const langId = JUDGE0_LANG_IDS[language];
    if (!langId) {
      setStdout('Execution is not supported for this language.');
      setIsRunning(false);
      return;
    }

    try {
      // Judge0 CE Public API submission
      const response = await fetch('https://ce.judge0.com/submissions?base64_encoded=false&wait=true', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_code: code,
          language_id: langId,
          stdin: stdin
        })
      });

      const result = await response.json();

      if (result.stdout) {
        setStdout(result.stdout);
      } else if (result.stderr) {
        setStdout(`Runtime Error:\n${result.stderr}`);
      } else if (result.compile_output) {
        setStdout(`Compilation Error:\n${result.compile_output}`);
      } else if (result.status && result.status.description) {
        setStdout(`Status: ${result.status.description}`);
      } else {
        setStdout('Executed successfully, but returned no stdout.');
      }
    } catch (err: any) {
      setStdout(`Error running code: ${err.message || 'Network error'}`);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#1e1e2e] border border-darkBorder rounded-2xl overflow-hidden shadow-2xl">
      {/* Editor Header */}
      <div className="bg-[#181824] px-5 py-3 border-b border-darkBorder flex justify-between items-center shrink-0">
        <div className="flex items-center gap-3">
          <span className="w-3 h-3 rounded-full bg-red-500"></span>
          <span className="w-3 h-3 rounded-full bg-yellow-500"></span>
          <span className="w-3 h-3 rounded-full bg-green-500"></span>
          <span className="text-xs text-textMuted font-mono ml-2">shared_pad.{language === 'cpp' ? 'cpp' : language === 'java' ? 'java' : language === 'python' ? 'py' : 'js'}</span>
        </div>

        <div className="flex items-center gap-4">
          <select
            value={language}
            onChange={handleLanguageChange}
            disabled={isReadOnly}
            className="bg-[#2a2a3e] border border-darkBorder rounded-lg px-3 py-1.5 text-xs text-textPrimary focus:outline-none focus:border-accentPurple"
          >
            <option value="javascript">JavaScript</option>
            <option value="python">Python</option>
            <option value="cpp">C++</option>
            <option value="java">Java</option>
          </select>

          <button
            onClick={handleRunCode}
            disabled={isRunning}
            className="bg-accentPurple hover:bg-accentPurpleHover disabled:bg-accentPurple/40 text-textPrimary px-4 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all shadow-md shadow-accentPurple/25"
          >
            <Play size={12} />
            <span>{isRunning ? 'Running...' : 'Run Code'}</span>
          </button>
        </div>
      </div>

      {/* Editor Workarea */}
      <div className="flex-1 min-h-[300px]">
        <Editor
          height="100%"
          language={language === 'cpp' ? 'cpp' : language === 'java' ? 'java' : language === 'python' ? 'python' : 'javascript'}
          value={code}
          onChange={handleEditorChange}
          onMount={handleEditorDidMount}
          theme="vs-dark"
          options={{
            readOnly: isReadOnly,
            fontSize: 14,
            fontFamily: 'JetBrains Mono, Fira Code, monospace',
            minimap: { enabled: false },
            automaticLayout: true,
            cursorBlinking: 'smooth',
            cursorSmoothCaretAnimation: 'on',
            lineHeight: 22,
            padding: { top: 12, bottom: 12 }
          }}
        />
      </div>

      {/* Console Input & Output Drawer */}
      <div className="bg-[#151520] border-t border-darkBorder flex flex-col md:flex-row h-44 shrink-0 font-mono text-xs">
        <div className="flex-1 border-r border-darkBorder/60 p-3 flex flex-col h-full">
          <div className="flex items-center gap-1.5 text-textSecondary font-bold uppercase tracking-wider mb-1.5">
            <Terminal size={12} />
            <span>Stdin (Console Input)</span>
          </div>
          <textarea
            value={stdin}
            onChange={(e) => setStdin(e.target.value)}
            placeholder="Type custom inputs here..."
            className="flex-1 bg-[#1e1e2e] border border-darkBorder/50 rounded-lg p-2 text-textPrimary focus:outline-none focus:border-accentPurple resize-none"
          />
        </div>
        <div className="flex-1 p-3 flex flex-col h-full bg-[#13131c]">
          <div className="text-emerald-400 font-bold uppercase tracking-wider mb-1.5">Output</div>
          <pre className="flex-1 bg-[#1a1a26] border border-darkBorder/30 rounded-lg p-2 text-textPrimary overflow-y-auto whitespace-pre-wrap">
            {stdout || 'Console output will be displayed here after execution.'}
          </pre>
        </div>
      </div>
    </div>
  );
};

export default SharedEditor;
