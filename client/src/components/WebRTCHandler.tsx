import React, { useEffect, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import { Mic, MicOff, Video, VideoOff, Monitor, MonitorOff, User } from 'lucide-react';

interface WebRTCHandlerProps {
  socket: Socket | null;
  roomId: string;
  userId: string;
  username: string;
  roomMembers: { [socketId: string]: { userId: string; username: string; color: string; isSpeaking: boolean } };
}

interface PeerStream {
  socketId: string;
  username: string;
  color: string;
  stream: MediaStream;
}

const iceServers = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' }
  ]
};

const WebRTCHandler: React.FC<WebRTCHandlerProps> = ({
  socket,
  roomId,
  userId,
  username,
  roomMembers
}) => {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<{ [socketId: string]: PeerStream }>({});
  
  // Media states
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(false); // start off for comfort
  const [screenShared, setScreenShared] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localScreenVideoRef = useRef<HTMLVideoElement>(null);

  // WebRTC peer connections
  const pcsRef = useRef<{ [socketId: string]: RTCPeerConnection }>({});
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  // Audio Context for local speech detection
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const speechIntervalRef = useRef<any>(null);

  useEffect(() => {
    // 1. Get user media (Webcam + Audio)
    navigator.mediaDevices.getUserMedia({ audio: true, video: true })
      .then(stream => {
        // Disable video initially as configured
        stream.getVideoTracks().forEach(track => track.enabled = false);
        
        localStreamRef.current = stream;
        setLocalStream(stream);

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        // Setup speech level detection
        setupSpeechDetection(stream);
      })
      .catch(err => {
        console.error('Error accessing user media:', err);
        // Fallback to audio only if no camera
        navigator.mediaDevices.getUserMedia({ audio: true })
          .then(stream => {
            localStreamRef.current = stream;
            setLocalStream(stream);
            setupSpeechDetection(stream);
          })
          .catch(e => console.error('Audio only failed as well:', e));
      });

    return () => {
      // Cleanup streams
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(t => t.stop());
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(t => t.stop());
      }
      // Cleanup peer connections
      Object.values(pcsRef.current).forEach(pc => pc.close());
      pcsRef.current = {};

      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
      if (speechIntervalRef.current) {
        clearInterval(speechIntervalRef.current);
      }
    };
  }, []);

  // WebRTC Mesh logic triggered when socket connects
  useEffect(() => {
    if (!socket) return;

    // Listen for peer connection requests
    socket.on('peer-joined', ({ socketId, username: peerName }) => {
      console.log(`WebRTC: Peer joined: ${peerName} (${socketId})`);
      createPeerConnection(socketId, true);
    });

    socket.on('offer', async ({ senderSocketId, offer }) => {
      console.log(`WebRTC: Received offer from ${senderSocketId}`);
      const pc = createPeerConnection(senderSocketId, false);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('answer', { targetSocketId: senderSocketId, answer });
    });

    socket.on('answer', async ({ senderSocketId, answer }) => {
      console.log(`WebRTC: Received answer from ${senderSocketId}`);
      const pc = pcsRef.current[senderSocketId];
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
      }
    });

    socket.on('ice-candidate', async ({ senderSocketId, candidate }) => {
      const pc = pcsRef.current[senderSocketId];
      if (pc) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      }
    });

    socket.on('peer-left', ({ socketId }) => {
      console.log(`WebRTC: Peer left: ${socketId}`);
      if (pcsRef.current[socketId]) {
        pcsRef.current[socketId].close();
        delete pcsRef.current[socketId];
      }
      setRemoteStreams(prev => {
        const copy = { ...prev };
        delete copy[socketId];
        return copy;
      });
    });

    return () => {
      socket.off('peer-joined');
      socket.off('offer');
      socket.off('answer');
      socket.off('ice-candidate');
      socket.off('peer-left');
    };
  }, [socket, localStream]);

  const createPeerConnection = (peerSocketId: string, isCaller: boolean) => {
    if (pcsRef.current[peerSocketId]) {
      pcsRef.current[peerSocketId].close();
    }

    const pc = new RTCPeerConnection(iceServers);
    pcsRef.current[peerSocketId] = pc;

    // Add local tracks to peer connection
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    // Add screen track if screen is currently shared
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, screenStreamRef.current!);
      });
    }

    // Ice Candidate handling
    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        socket.emit('ice-candidate', {
          targetSocketId: peerSocketId,
          candidate: event.candidate
        });
      }
    };

    // Track stream updates from peer
    pc.ontrack = (event) => {
      console.log(`WebRTC: Received remote track from socketId: ${peerSocketId}`);
      const remoteStream = event.streams[0];

      // Find matching metadata from roomMembers
      const peerMeta = roomMembers[peerSocketId] || {
        username: 'Co-Lab Peer',
        color: '#7c6af7'
      };

      setRemoteStreams(prev => ({
        ...prev,
        [peerSocketId]: {
          socketId: peerSocketId,
          username: peerMeta.username,
          color: peerMeta.color,
          stream: remoteStream
        }
      }));
    };

    // Connection caller logic
    if (isCaller) {
      pc.onnegotiationneeded = async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          if (socket) {
            socket.emit('offer', { targetSocketId: peerSocketId, offer });
          }
        } catch (err) {
          console.error('Error creating offer:', err);
        }
      };
    }

    return pc;
  };

  // Local volume analyzer for pulsing mic indicator
  const setupSpeechDetection = (stream: MediaStream) => {
    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack) return;

    try {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      const source = audioContextRef.current.createMediaStreamSource(new MediaStream([audioTrack]));
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 512;
      source.connect(analyserRef.current);

      const bufferLength = analyserRef.current.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      let speaking = false;

      speechIntervalRef.current = setInterval(() => {
        if (!analyserRef.current || !audioEnabled) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        // Find average volume level
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const average = sum / bufferLength;

        const isNowSpeaking = average > 35; // Threshold
        if (isNowSpeaking !== speaking) {
          speaking = isNowSpeaking;
          if (socket) {
            socket.emit('voice-activity', speaking);
          }
        }
      }, 300);
    } catch (e) {
      console.warn('Web Audio API not supported or failed to init:', e);
    }
  };

  // Toggle audio
  const handleToggleMic = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioEnabled;
        setAudioEnabled(!audioEnabled);
        if (socket && audioEnabled) {
          socket.emit('voice-activity', false); // force off speaking state
        }
      }
    }
  };

  // Toggle webcam video
  const handleToggleVideo = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoEnabled;
        setVideoEnabled(!videoEnabled);
      }
    }
  };

  // Screen Share Toggle
  const handleToggleScreen = async () => {
    if (screenShared) {
      // Stop screen share
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(t => t.stop());
        screenStreamRef.current = null;
      }
      
      // Remove screen tracks from peer connections
      Object.keys(pcsRef.current).forEach(socketId => {
        const pc = pcsRef.current[socketId];
        const senders = pc.getSenders();
        senders.forEach(sender => {
          if (sender.track && sender.track.label.includes('screen')) {
            pc.removeTrack(sender);
          }
        });
      });

      setScreenStream(null);
      setScreenShared(false);
    } else {
      // Start screen share
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        screenStreamRef.current = stream;
        setScreenStream(stream);
        setScreenShared(true);

        if (localScreenVideoRef.current) {
          localScreenVideoRef.current.srcObject = stream;
        }

        // Add track to all active peer connections
        const screenTrack = stream.getVideoTracks()[0];
        Object.keys(pcsRef.current).forEach(socketId => {
          const pc = pcsRef.current[socketId];
          pc.addTrack(screenTrack, stream);
        });

        // Auto stop UI state if user clicks browser's stop screen sharing button
        screenTrack.onended = () => {
          handleToggleScreen(); // turn off
        };
      } catch (err) {
        console.error('Screen sharing canceled or failed:', err);
      }
    }
  };

  // Render video components for screen share
  const isAnyScreenShared = screenShared || Object.values(remoteStreams).some(s => s.stream.getVideoTracks().some(track => track.label.toLowerCase().includes('screen') || track.id.includes('screen')));

  return (
    <div className="flex flex-col h-full bg-[#1e1e2e] border border-darkBorder rounded-2xl overflow-hidden shadow-2xl p-4 gap-4">
      {/* Stream Area */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 relative min-h-[220px]">
        {/* Local Webcam Video (Small Draggable-style Preview tile in corner) */}
        {videoEnabled && (
          <div className="absolute bottom-2 right-2 w-28 h-20 md:w-36 md:h-24 rounded-lg overflow-hidden border-2 border-accentPurple shadow-lg z-20 bg-darkSurface">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover scale-x-[-1]"
            />
          </div>
        )}

        {/* Local Screen share OR placeholder card if empty */}
        {screenShared ? (
          <div className="border border-darkBorder rounded-xl overflow-hidden relative bg-black flex items-center justify-center">
            <video
              ref={localScreenVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
            <div className="absolute top-3 left-3 bg-accentPurple/80 text-textPrimary px-2.5 py-1 rounded text-[10px] font-bold uppercase">
              Your Screen
            </div>
          </div>
        ) : null}

        {/* Remote Peer Screen/Webcam Streams */}
        {Object.values(remoteStreams).map(peer => {
          // Check if peer stream has video track
          const hasVideo = peer.stream.getVideoTracks().length > 0;

          return (
            <div
              key={peer.socketId}
              className="border border-darkBorder rounded-xl overflow-hidden relative bg-[#151520] flex items-center justify-center min-h-[160px]"
            >
              {hasVideo ? (
                <video
                  ref={(el) => {
                    if (el) el.srcObject = peer.stream;
                  }}
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div
                    style={{ backgroundColor: `${peer.color}20`, color: peer.color, borderColor: peer.color }}
                    className="w-16 h-16 rounded-full border-2 flex items-center justify-center shadow-lg"
                  >
                    <User size={32} />
                  </div>
                  <span className="font-bold text-sm" style={{ color: peer.color }}>{peer.username}</span>
                  <span className="text-[10px] text-textMuted font-mono">Audio Connected</span>
                </div>
              )}

              {/* Speaker Indicator */}
              {roomMembers[peer.socketId]?.isSpeaking && (
                <div
                  style={{ borderColor: peer.color }}
                  className="absolute inset-0 border-4 rounded-xl voice-active pointer-events-none"
                ></div>
              )}

              {/* Label */}
              <div
                style={{ backgroundColor: peer.color }}
                className="absolute top-3 left-3 text-darkBg font-bold px-2 py-0.5 rounded text-[10px] uppercase shadow-md"
              >
                {peer.username}
              </div>
            </div>
          );
        })}

        {/* Placeholder Card if no screens are being shared */}
        {!screenShared && Object.keys(remoteStreams).length === 0 && (
          <div className="col-span-full border border-darkBorder border-dashed rounded-xl flex flex-col items-center justify-center p-8 bg-[#151520] min-h-[180px]">
            <div className="w-12 h-12 rounded-full bg-darkBorder/40 flex items-center justify-center text-textMuted mb-3">
              <Monitor size={24} />
            </div>
            <h4 className="font-bold text-sm text-textPrimary">No Screen Shared</h4>
            <p className="text-xs text-textMuted text-center mt-1 max-w-[260px]">
              Share your screen to walk your peers through code in your local IDE/browser.
            </p>
          </div>
        )}
      </div>

      {/* WebRTC Toolbar Controls */}
      <div className="bg-[#181824] border border-darkBorder/50 rounded-xl px-5 py-3 flex justify-between items-center shrink-0">
        <div className="flex items-center gap-1">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              audioEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
            }`}
          ></div>
          <span className="text-[10px] text-textMuted font-mono ml-2">Mesh Call Active</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleToggleMic}
            className={`p-2.5 rounded-lg border transition-all cursor-pointer ${
              audioEnabled
                ? 'bg-darkSurface border-darkBorder hover:bg-[#34344d]'
                : 'bg-red-500/20 border-red-500/40 text-red-400 hover:bg-red-500/35'
            }`}
            title={audioEnabled ? 'Mute Microphone' : 'Unmute Microphone'}
          >
            {audioEnabled ? <Mic size={16} /> : <MicOff size={16} />}
          </button>

          <button
            onClick={handleToggleVideo}
            className={`p-2.5 rounded-lg border transition-all cursor-pointer ${
              videoEnabled
                ? 'bg-darkSurface border-darkBorder hover:bg-[#34344d]'
                : 'bg-red-500/20 border-red-500/40 text-red-400 hover:bg-red-500/35'
            }`}
            title={videoEnabled ? 'Stop Camera' : 'Start Camera'}
          >
            {videoEnabled ? <Video size={16} /> : <VideoOff size={16} />}
          </button>

          <button
            onClick={handleToggleScreen}
            className={`p-2.5 rounded-lg border transition-all cursor-pointer ${
              screenShared
                ? 'bg-accentPurple border-accentPurple text-textPrimary hover:bg-accentPurpleHover'
                : 'bg-darkSurface border-darkBorder hover:bg-[#34344d]'
            }`}
            title={screenShared ? 'Stop Screen Share' : 'Share Screen'}
          >
            {screenShared ? <MonitorOff size={16} /> : <Monitor size={16} />}
          </button>
        </div>

        <span className="text-[10px] text-textMuted font-mono">STUN Server Hooked</span>
      </div>
    </div>
  );
};

export default WebRTCHandler;
