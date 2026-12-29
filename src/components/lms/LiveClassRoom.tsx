'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'
import { useAppStore } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  MonitorUp,
  PhoneOff,
  Hand,
  MessageSquare,
  Users,
  Settings,
  Send,
  Copy,
  Check,
  Volume2,
  VolumeX,
  Pin,
  Grid3x3,
} from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────────────────────

interface Participant {
  socketId: string
  userId: string
  userName: string
  role: 'instructor' | 'student' | 'admin'
  isMuted: boolean
  isCameraOff: boolean
  isScreenSharing: boolean
  handRaised: boolean
  joinedAt: number
}

interface ChatMessage {
  id: string
  userId: string
  userName: string
  text: string
  timestamp: number
  role?: string
}

interface LiveClassRoomProps {
  roomId: string
  courseTitle: string
  classTitle: string
  onLeave: () => void
}

// WebRTC config — Google's public STUN servers (enables connections across
// NAT/firewalls). For production with symmetric-NAT users you'd add a TURN
// server (e.g. coturn) for relaying media when direct P2P fails.
const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function LiveClassRoom({ roomId, courseTitle, classTitle, onLeave }: LiveClassRoomProps) {
  const { currentUser } = useAppStore()

  // Socket + WebRTC state
  const socketRef = useRef<Socket | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const screenStreamRef = useRef<MediaStream | null>(null)
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map())
  const localVideoRef = useRef<HTMLVideoElement | null>(null)
  // Mirror of the refs into state for rendering (refs can't be read during render)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null)

  // Remote streams: Map<socketId, MediaStream>
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map())
  const remoteVideoRefs = useRef<Map<string, HTMLVideoElement | null>>(new Map())

  // Participants list (from socket events)
  const [participants, setParticipants] = useState<Map<string, Participant>>(new Map())

  // Local media state
  const [isMuted, setIsMuted] = useState(false)
  const [isCameraOff, setIsCameraOff] = useState(true) // start with camera off (privacy)
  const [isScreenSharing, setIsScreenSharing] = useState(false)
  const [handRaised, setHandRaised] = useState(false)

  // UI state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [activePanel, setActivePanel] = useState<'chat' | 'participants' | null>('chat')
  const [pinnedParticipant, setPinnedParticipant] = useState<string | null>(null) // socketId or 'local' or null
  const [layout, setLayout] = useState<'grid' | 'spotlight'>('grid')
  const [linkCopied, setLinkCopied] = useState(false)
  const [mediaError, setMediaError] = useState<string | null>(null)
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'error'>('connecting')

  // ── Helper: create a peer connection for a remote socket ──
  const createPeerConnection = useCallback((remoteSocketId: string): RTCPeerConnection => {
    const pc = new RTCPeerConnection(RTC_CONFIG)

    // Add local tracks to the new connection
    const localStream = localStreamRef.current
    if (localStream) {
      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream)
      })
    }

    // When remote track arrives, store the stream
    pc.ontrack = (event) => {
      const stream = event.streams[0]
      setRemoteStreams((prev) => {
        const next = new Map(prev)
        next.set(remoteSocketId, stream)
        return next
      })
    }

    // Send ICE candidates to the remote peer
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socketRef.current?.emit('ice-candidate', {
          targetId: remoteSocketId,
          candidate: event.candidate.toJSON(),
        })
      }
    }

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        // Try to restart ICE
        if (pc.connectionState === 'failed') {
          pc.restartIce()
        }
      }
    }

    peerConnectionsRef.current.set(remoteSocketId, pc)
    return pc
  }, [])

  // ── Helper: initiate a call to a remote socket (send offer) ──
  const callPeer = useCallback(async (remoteSocketId: string) => {
    const pc = createPeerConnection(remoteSocketId)
    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: true,
    })
    await pc.setLocalDescription(offer)
    socketRef.current?.emit('offer', { targetId: remoteSocketId, sdp: offer })
  }, [createPeerConnection])

  // ── Initialize: get local media + connect socket ──
  useEffect(() => {
    let cancelled = false

    async function init() {
      if (!currentUser) return
      try {
        // Request camera + mic. Start with camera off but mic on.
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        localStreamRef.current = stream
        setLocalStream(stream)
        // Start with camera off (privacy) — disable video track.
        // The useEffect above will attach the stream to the <video> element
        // (which is always rendered) and call play() when the camera is
        // toggled on. No need to set srcObject here.
        stream.getVideoTracks().forEach((t) => (t.enabled = false))
        setMediaError(null)

        // Connect to the signaling server
        const socket = io('/?XTransformPort=3003', {
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: 10,
        })
        socketRef.current = socket

        socket.on('connect', () => {
          setConnectionStatus('connected')
          socket.emit('join-room', {
            roomId,
            userId: currentUser.id,
            userName: currentUser.name,
            role: currentUser.role || 'student',
            isMuted: false,
            isCameraOff: true,
          })
        })

        socket.on('connect_error', () => {
          setConnectionStatus('error')
        })

        // Receive the full list of existing users → call each one (mesh)
        socket.on('room-users', (data: { users: Array<Participant & { socketId: string }> }) => {
          const map = new Map<string, Participant>()
          data.users.forEach((u) => {
            map.set(u.socketId, {
              socketId: u.socketId,
              userId: u.userId,
              userName: u.userName,
              role: u.role,
              isMuted: u.isMuted,
              isCameraOff: u.isCameraOff,
              isScreenSharing: u.isScreenSharing,
              handRaised: u.handRaised,
              joinedAt: u.joinedAt,
            })
          })
          setParticipants(map)
          // Initiate WebRTC calls to each existing participant
          data.users.forEach((u) => {
            callPeer(u.socketId)
          })
        })

        // A new user joined → they will call US (we just add them to the list)
        socket.on('user-joined', (data: { user: Participant & { socketId: string } }) => {
          setParticipants((prev) => {
            const next = new Map(prev)
            next.set(data.user.socketId, {
              socketId: data.user.socketId,
              userId: data.user.userId,
              userName: data.user.userName,
              role: data.user.role,
              isMuted: data.user.isMuted,
              isCameraOff: data.user.isCameraOff,
              isScreenSharing: data.user.isScreenSharing,
              handRaised: data.user.handRaised,
              joinedAt: data.user.joinedAt,
            })
            return next
          })
        })

        socket.on('user-left', (data: { socketId: string; userId: string }) => {
          setParticipants((prev) => {
            const next = new Map(prev)
            next.delete(data.socketId)
            return next
          })
          setRemoteStreams((prev) => {
            const next = new Map(prev)
            next.delete(data.socketId)
            return next
          })
          // Close + clean up the peer connection
          const pc = peerConnectionsRef.current.get(data.socketId)
          if (pc) {
            pc.close()
            peerConnectionsRef.current.delete(data.socketId)
          }
          if (pinnedParticipant === data.socketId) setPinnedParticipant(null)
        })

        // Receive an offer from a new peer → create answer
        socket.on('offer', async (data: { fromId: string; sdp: RTCSessionDescriptionInit }) => {
          let pc = peerConnectionsRef.current.get(data.fromId)
          if (!pc) {
            pc = createPeerConnection(data.fromId)
          }
          await pc.setRemoteDescription(new RTCSessionDescription(data.sdp))
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          socket.emit('answer', { targetId: data.fromId, sdp: answer })
        })

        // Receive an answer to our offer
        socket.on('answer', async (data: { fromId: string; sdp: RTCSessionDescriptionInit }) => {
          const pc = peerConnectionsRef.current.get(data.fromId)
          if (pc && pc.signalingState !== 'stable') {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp))
          }
        })

        // Receive an ICE candidate
        socket.on('ice-candidate', async (data: { fromId: string; candidate: RTCIceCandidateInit }) => {
          const pc = peerConnectionsRef.current.get(data.fromId)
          if (pc) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(data.candidate))
            } catch {
              // ignore — candidate may arrive before the remote description
            }
          }
        })

        // Chat message
        socket.on('chat-message', (msg: ChatMessage) => {
          setChatMessages((prev) => [...prev, msg])
        })

        // Media state update from a peer
        socket.on('media-state', (data: { userId: string; socketId: string; isMuted: boolean; isCameraOff: boolean; isScreenSharing: boolean }) => {
          setParticipants((prev) => {
            const next = new Map(prev)
            const p = next.get(data.socketId)
            if (p) {
              next.set(data.socketId, {
                ...p,
                isMuted: data.isMuted,
                isCameraOff: data.isCameraOff,
                isScreenSharing: data.isScreenSharing,
              })
            }
            return next
          })
        })

        // Hand raise update from a peer
        socket.on('raise-hand', (data: { userId: string; socketId: string; raised: boolean }) => {
          setParticipants((prev) => {
            const next = new Map(prev)
            const p = next.get(data.socketId)
            if (p) {
              next.set(data.socketId, { ...p, handRaised: data.raised })
            }
            return next
          })
          if (data.raised) {
            const p = participants.get(data.socketId)
            if (p) toast.info(`${p.userName} raised their hand`)
          }
        })

        socket.on('error-message', (data: { message: string }) => {
          toast.error(data.message)
        })
      } catch (err) {
        console.error('Failed to init media:', err)
        const msg = err instanceof Error ? err.message : 'Failed to access camera/microphone'
        setMediaError(msg)
        setConnectionStatus('error')
      }
    }

    init()

    return () => {
      cancelled = true
      // Cleanup on unmount
      socketRef.current?.emit('leave-room')
      socketRef.current?.disconnect()
      peerConnectionsRef.current.forEach((pc) => pc.close())
      peerConnectionsRef.current.clear()
      localStreamRef.current?.getTracks().forEach((t) => t.stop())
      screenStreamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [roomId, currentUser?.id])

  // ── Attach remote streams to video elements ──
  useEffect(() => {
    remoteStreams.forEach((stream, socketId) => {
      const el = remoteVideoRefs.current.get(socketId)
      if (el && el.srcObject !== stream) {
        el.srcObject = stream
      }
    })
  }, [remoteStreams])

  // ── Attach the LOCAL stream to the local <video> element ──
  // The <video> element is ALWAYS rendered (hidden via CSS when camera is
  // off), so this effect sets srcObject as soon as the stream is acquired.
  // It also re-runs when isCameraOff changes to call play() (the video
  // track's enabled state is toggled in toggleCamera, but the element
  // needs play() to start rendering).
  useEffect(() => {
    const el = localVideoRef.current
    const stream = localStream
    if (!el || !stream) return
    // Set srcObject immediately (even if camera is off — the track is
    // disabled but the element needs the stream attached so that when
    // the track is re-enabled, video appears instantly).
    if (el.srcObject !== stream) {
      el.srcObject = stream
    }
    // Only call play() when the camera is ON (otherwise we'd be playing
    // a disabled track, which is harmless but wasteful).
    if (!isCameraOff && !isScreenSharing) {
      el.play().catch(() => { /* autoplay may be blocked — ignore */ })
    }
  }, [localStream, isCameraOff, isScreenSharing])

  // ── Attach the screen-share stream to the local <video> element ──
  useEffect(() => {
    const el = localVideoRef.current
    if (!el) return
    if (isScreenSharing && screenStream) {
      if (el.srcObject !== screenStream) {
        el.srcObject = screenStream
      }
      el.play().catch(() => {})
    } else if (!isScreenSharing && localStream) {
      // Screen share stopped — restore the camera stream
      if (el.srcObject !== localStream) {
        el.srcObject = localStream
      }
      if (!isCameraOff) {
        el.play().catch(() => {})
      }
    }
  }, [screenStream, isScreenSharing, localStream, isCameraOff])

  // ── Toggle mute ──
  const toggleMute = () => {
    const stream = localStreamRef.current
    if (!stream) return
    const newMuted = !isMuted
    stream.getAudioTracks().forEach((t) => (t.enabled = !newMuted))
    setIsMuted(newMuted)
    socketRef.current?.emit('media-state', { isMuted: newMuted })
  }

  // ── Toggle camera ──
  const toggleCamera = () => {
    const stream = localStreamRef.current
    if (!stream) return
    const newOff = !isCameraOff
    // Enable/disable the video track
    stream.getVideoTracks().forEach((t) => (t.enabled = !newOff))
    setIsCameraOff(newOff)
    // Since the <video> element is now ALWAYS rendered (just hidden via CSS
    // when camera is off), the useEffect below will set srcObject + play()
    // automatically when isCameraOff changes. No need for rAF hacks.
    socketRef.current?.emit('media-state', { isCameraOff: newOff })
  }

  // ── Toggle screen share ──
  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      // Stop screen share, restore camera
      screenStreamRef.current?.getTracks().forEach((t) => t.stop())
      screenStreamRef.current = null
      setScreenStream(null)
      const camStream = localStreamRef.current
      if (camStream) {
        peerConnectionsRef.current.forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video')
          const camTrack = camStream.getVideoTracks()[0]
          if (sender && camTrack) sender.replaceTrack(camTrack)
        })
      }
      setIsScreenSharing(false)
      socketRef.current?.emit('media-state', { isScreenSharing: false })
      return
    }
    try {
      const newScreenStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: false,
      })
      screenStreamRef.current = newScreenStream
      setScreenStream(newScreenStream)
      const screenTrack = newScreenStream.getVideoTracks()[0]
      // Replace the camera track with the screen track in all peer connections
      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video')
        if (sender) sender.replaceTrack(screenTrack)
      })
      // The useEffect above will attach the screen stream to the local
      // <video> element automatically when isScreenSharing becomes true.
      // When the user stops sharing via the browser's native button
      screenTrack.onended = () => {
        toggleScreenShare() // restore camera
      }
      setIsScreenSharing(true)
      setIsCameraOff(false)
      socketRef.current?.emit('media-state', { isScreenSharing: true, isCameraOff: false })
    } catch (err) {
      toast.error('Screen share was cancelled')
    }
  }

  // ── Toggle hand raise ──
  const toggleHandRaise = () => {
    const newRaised = !handRaised
    setHandRaised(newRaised)
    socketRef.current?.emit('raise-hand', { raised: newRaised })
    toast.info(newRaised ? 'You raised your hand' : 'You lowered your hand')
  }

  // ── Send chat message ──
  const sendChat = () => {
    if (!chatInput.trim()) return
    socketRef.current?.emit('chat-message', { text: chatInput })
    setChatInput('')
  }

  // ── Leave the room ──
  const handleLeave = () => {
    socketRef.current?.emit('leave-room')
    socketRef.current?.disconnect()
    peerConnectionsRef.current.forEach((pc) => pc.close())
    peerConnectionsRef.current.clear()
    localStreamRef.current?.getTracks().forEach((t) => t.stop())
    screenStreamRef.current?.getTracks().forEach((t) => t.stop())
    onLeave()
  }

  // ── Copy room link ──
  const copyRoomLink = () => {
    const url = `${window.location.origin}/?liveClass=${roomId}`
    navigator.clipboard.writeText(url).then(() => {
      setLinkCopied(true)
      toast.success('Room link copied to clipboard')
      setTimeout(() => setLinkCopied(false), 2000)
    })
  }

  // ── Render a participant tile ──
  const renderTile = (key: string, name: string, isLocal: boolean, stream: MediaStream | null, muted: boolean, cameraOff: boolean, screenSharing: boolean, raised: boolean, role?: string) => {
    const isPinned = pinnedParticipant === key
    const isSpotlight = layout === 'spotlight' && (pinnedParticipant === key || (pinnedParticipant === null && isLocal))
    const showVideo = stream && !cameraOff
    return (
      <div
        key={key}
        className={`relative bg-zinc-900 rounded-xl overflow-hidden border-2 transition-all ${
          isPinned ? 'border-primary' : 'border-transparent'
        } ${isSpotlight ? 'col-span-full row-span-full' : ''}`}
        style={{ aspectRatio: isSpotlight ? 'auto' : '16/9', minHeight: isSpotlight ? '100%' : 120 }}
        onClick={() => setPinnedParticipant(isPinned ? null : key)}
      >
        {/* Video element — ALWAYS rendered (even when camera is off) so the
            ref is always available and srcObject can be set immediately
            during init. Hidden via CSS when camera is off or no stream. */}
        <video
          ref={isLocal ? localVideoRef : (el) => { remoteVideoRefs.current.set(key, el) }}
          autoPlay
          playsInline
          muted={isLocal}
          className={`w-full h-full object-cover ${showVideo ? '' : 'hidden'}`}
        />
        {/* Avatar overlay — shown when camera is off or no stream */}
        {!showVideo && (
          <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-900">
            <div className="flex flex-col items-center gap-2">
              <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-lg">
                {name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <span className="text-xs text-zinc-400">{cameraOff ? 'Camera off' : 'Connecting…'}</span>
            </div>
          </div>
        )}

        {/* Hand raise indicator */}
        {raised && (
          <div className="absolute top-2 left-2 bg-amber-500 text-white rounded-full p-1.5 animate-bounce shadow-lg" title="Hand raised">
            <Hand className="h-3.5 w-3.5" />
          </div>
        )}

        {/* Screen share indicator */}
        {screenSharing && (
          <div className="absolute top-2 right-2 bg-sky-500 text-white rounded-full px-2 py-0.5 text-[10px] font-medium flex items-center gap-1">
            <MonitorUp className="h-3 w-3" /> Sharing
          </div>
        )}

        {/* Name + mute indicator bar */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-white text-xs font-medium truncate">{name}{isLocal ? ' (You)' : ''}</span>
            {role === 'instructor' && (
              <Badge className="bg-emerald-500 text-white text-[9px] px-1 py-0 h-4">Instructor</Badge>
            )}
          </div>
          {muted && (
            <div className="bg-red-500/90 text-white rounded-full p-1" title="Muted">
              <MicOff className="h-3 w-3" />
            </div>
          )}
        </div>

        {/* Pin indicator (on hover) */}
        {!isSpotlight && (
          <div className={`absolute top-2 right-2 ${screenSharing ? 'hidden' : ''} opacity-0 hover:opacity-100 transition-opacity`}>
            <button className="bg-black/60 text-white rounded-full p-1" title={isPinned ? 'Unpin' : 'Pin'}>
              <Pin className={`h-3 w-3 ${isPinned ? 'fill-white' : ''}`} />
            </button>
          </div>
        )}
      </div>
    )
  }

  // ── Build the list of all tiles (local + remote) ──
  const allTiles: Array<{ key: string; name: string; isLocal: boolean; stream: MediaStream | null; muted: boolean; cameraOff: boolean; screenSharing: boolean; raised: boolean; role?: string }> = [
    {
      key: 'local',
      name: currentUser?.name || 'You',
      isLocal: true,
      stream: isScreenSharing ? screenStream : localStream,
      muted: isMuted,
      cameraOff: isScreenSharing ? false : isCameraOff,
      screenSharing: isScreenSharing,
      raised: handRaised,
      role: currentUser?.role,
    },
    ...Array.from(participants.entries()).map(([socketId, p]) => ({
      key: socketId,
      name: p.userName,
      isLocal: false,
      stream: remoteStreams.get(socketId) || null,
      muted: p.isMuted,
      cameraOff: p.isCameraOff,
      screenSharing: p.isScreenSharing,
      raised: p.handRaised,
      role: p.role,
    })),
  ]

  // ── Auto-pin screen sharer (adjusting state during render — React recommended) ──
  const sharer = allTiles.find((t) => t.screenSharing)
  const [prevSharerKey, setPrevSharerKey] = useState<string | undefined>(undefined)
  if (sharer?.key !== prevSharerKey) {
    setPrevSharerKey(sharer?.key)
    if (sharer) {
      setPinnedParticipant(sharer.key)
      setLayout('spotlight')
    } else if (pinnedParticipant && layout === 'spotlight') {
      // No more sharers — back to grid
      setPinnedParticipant(null)
      setLayout('grid')
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950 text-white flex flex-col">
      {/* ── Top bar ── */}
      <header className="flex items-center justify-between px-3 sm:px-4 py-2 bg-zinc-900 border-b border-zinc-800 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500/20 text-red-400 shrink-0">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold truncate">{classTitle}</h1>
            <p className="text-[11px] text-zinc-400 truncate">{courseTitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-zinc-800 text-zinc-300 border-zinc-700 text-[10px]">
            <Users className="h-3 w-3 mr-1" />
            {allTiles.length}
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={copyRoomLink}
            className="text-zinc-300 hover:text-white hover:bg-zinc-800 h-8 gap-1.5 text-xs"
          >
            {linkCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{linkCopied ? 'Copied' : 'Copy link'}</span>
          </Button>
        </div>
      </header>

      {/* ── Main area: video grid + side panel ── */}
      <div className="flex-1 flex min-h-0">
        {/* Video grid */}
        <div className="flex-1 p-2 sm:p-4 min-w-0">
          {mediaError ? (
            <div className="h-full flex flex-col items-center justify-center text-center">
              <div className="h-16 w-16 rounded-full bg-red-500/20 flex items-center justify-center mb-4">
                <VideoOff className="h-8 w-8 text-red-400" />
              </div>
              <h3 className="text-lg font-semibold mb-2">Camera/Mic Access Required</h3>
              <p className="text-sm text-zinc-400 max-w-md mb-4">{mediaError}</p>
              <p className="text-xs text-zinc-500">Please allow camera + microphone access in your browser, then reload.</p>
            </div>
          ) : connectionStatus === 'connecting' ? (
            <div className="h-full flex flex-col items-center justify-center">
              <div className="h-12 w-12 rounded-full border-4 border-zinc-700 border-t-primary animate-spin mb-4" />
              <p className="text-sm text-zinc-400">Connecting to the live class…</p>
            </div>
          ) : (
            <div
              className={`grid gap-2 h-full ${
                layout === 'spotlight' && pinnedParticipant
                  ? 'grid-cols-1 grid-rows-[1fr_auto]'
                  : allTiles.length <= 1
                    ? 'grid-cols-1'
                    : allTiles.length <= 4
                      ? 'grid-cols-2'
                      : allTiles.length <= 9
                        ? 'grid-cols-3'
                        : 'grid-cols-4'
              }`}
            >
              {/* Spotlight (pinned) tile */}
              {layout === 'spotlight' && pinnedParticipant && (() => {
                const t = allTiles.find((x) => x.key === pinnedParticipant)
                return t ? renderTile(t.key, t.name, t.isLocal, t.stream, t.muted, t.cameraOff, t.screenSharing, t.raised, t.role) : null
              })()}
              {/* Non-pinned tiles in a row at the bottom (spotlight mode) or all tiles (grid mode) */}
              {(layout === 'spotlight' && pinnedParticipant
                ? allTiles.filter((t) => t.key !== pinnedParticipant)
                : allTiles
              ).map((t) => (
                <div key={t.key} className={layout === 'spotlight' && pinnedParticipant ? 'h-24 sm:h-32' : ''}>
                  {renderTile(t.key, t.name, t.isLocal, t.stream, t.muted, t.cameraOff, t.screenSharing, t.raised, t.role)}
                </div>
              ))}
              {allTiles.length === 1 && (
                <div className="col-span-full flex items-center justify-center text-zinc-500 text-sm">
                  You're the only one here. Others will appear when they join.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Side panel (chat / participants) */}
        {activePanel && (
          <aside className="w-full sm:w-80 border-l border-zinc-800 bg-zinc-900 flex flex-col shrink-0 absolute sm:relative inset-y-0 right-0 top-0 sm:top-auto bottom-0 z-10 sm:z-auto sm:h-auto">
            {/* Panel tabs */}
            <div className="flex border-b border-zinc-800 shrink-0">
              <button
                onClick={() => setActivePanel('chat')}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-medium transition-colors ${
                  activePanel === 'chat' ? 'text-white border-b-2 border-primary bg-zinc-800/50' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <MessageSquare className="h-4 w-4" /> Chat
              </button>
              <button
                onClick={() => setActivePanel('participants')}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-medium transition-colors ${
                  activePanel === 'participants' ? 'text-white border-b-2 border-primary bg-zinc-800/50' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Users className="h-4 w-4" /> People ({allTiles.length})
              </button>
              <button
                onClick={() => setActivePanel(null)}
                className="px-3 text-zinc-400 hover:text-white"
                title="Close panel"
              >
                ✕
              </button>
            </div>

            {/* Chat panel */}
            {activePanel === 'chat' && (
              <>
                <ScrollArea className="flex-1 p-3">
                  <div className="space-y-3">
                    {chatMessages.length === 0 && (
                      <p className="text-xs text-zinc-500 text-center py-8">No messages yet. Say hello! 👋</p>
                    )}
                    {chatMessages.map((msg) => {
                      const isSelf = msg.userId === currentUser?.id
                      return (
                        <div key={msg.id} className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="text-[10px] font-medium text-zinc-300">{isSelf ? 'You' : msg.userName}</span>
                            {msg.role === 'instructor' && (
                              <Badge className="bg-emerald-500/20 text-emerald-400 text-[8px] px-1 py-0 h-3">Instructor</Badge>
                            )}
                            <span className="text-[9px] text-zinc-500">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          <div className={`max-w-[80%] rounded-lg px-2.5 py-1.5 text-xs ${
                            isSelf ? 'bg-primary text-primary-foreground' : 'bg-zinc-800 text-zinc-100'
                          }`}>
                            {msg.text}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </ScrollArea>
                <div className="p-3 border-t border-zinc-800 shrink-0">
                  <div className="flex items-center gap-2">
                    <Input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat() } }}
                      placeholder="Type a message…"
                      className="bg-zinc-800 border-zinc-700 text-white text-xs placeholder:text-zinc-500"
                    />
                    <Button size="icon" onClick={sendChat} disabled={!chatInput.trim()} className="bg-primary hover:bg-primary/90 h-9 w-9 shrink-0">
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </>
            )}

            {/* Participants panel */}
            {activePanel === 'participants' && (
              <ScrollArea className="flex-1 p-3">
                <div className="space-y-2">
                  {allTiles.map((t) => {
                    const isSelf = t.isLocal
                    return (
                      <div key={t.key} className="flex items-center gap-3 p-2 rounded-lg bg-zinc-800/50">
                        <div className="h-9 w-9 rounded-full bg-primary/20 flex items-center justify-center text-primary text-xs font-bold shrink-0">
                          {t.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-medium text-white truncate">{t.name}{isSelf ? ' (You)' : ''}</p>
                            {t.role === 'instructor' && (
                              <Badge className="bg-emerald-500/20 text-emerald-400 text-[8px] px-1 py-0 h-3">Instructor</Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {t.muted && <MicOff className="h-3 w-3 text-red-400" />}
                            {!t.muted && <Mic className="h-3 w-3 text-emerald-400" />}
                            {t.cameraOff ? <VideoOff className="h-3 w-3 text-zinc-500" /> : <VideoIcon className="h-3 w-3 text-emerald-400" />}
                            {t.screenSharing && <MonitorUp className="h-3 w-3 text-sky-400" />}
                            {t.raised && <Hand className="h-3 w-3 text-amber-400" />}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </ScrollArea>
            )}
          </aside>
        )}
      </div>

      {/* ── Bottom control bar ── */}
      <footer className="bg-zinc-900 border-t border-zinc-800 px-3 sm:px-4 py-3 flex items-center justify-center gap-2 sm:gap-3 shrink-0">
        {/* Mic */}
        <button
          onClick={toggleMute}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 w-12 sm:h-14 sm:w-14 rounded-full transition-colors ${
            isMuted ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30' : 'bg-zinc-800 text-white hover:bg-zinc-700'
          }`}
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        {/* Camera */}
        <button
          onClick={toggleCamera}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 w-12 sm:h-14 sm:w-14 rounded-full transition-colors ${
            isCameraOff ? 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700' : 'bg-zinc-700 text-white hover:bg-zinc-600'
          }`}
          title={isCameraOff ? 'Start video' : 'Stop video'}
        >
          {isCameraOff ? <VideoOff className="h-5 w-5" /> : <VideoIcon className="h-5 w-5" />}
        </button>

        {/* Screen share */}
        <button
          onClick={toggleScreenShare}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 w-12 sm:h-14 sm:w-14 rounded-full transition-colors ${
            isScreenSharing ? 'bg-sky-500 text-white hover:bg-sky-600' : 'bg-zinc-800 text-white hover:bg-zinc-700'
          }`}
          title={isScreenSharing ? 'Stop sharing' : 'Share screen'}
        >
          <MonitorUp className="h-5 w-5" />
        </button>

        {/* Hand raise */}
        <button
          onClick={toggleHandRaise}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 w-12 sm:h-14 sm:w-14 rounded-full transition-colors ${
            handRaised ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-zinc-800 text-white hover:bg-zinc-700'
          }`}
          title={handRaised ? 'Lower hand' : 'Raise hand'}
        >
          <Hand className="h-5 w-5" />
        </button>

        {/* Chat toggle */}
        <button
          onClick={() => setActivePanel(activePanel === 'chat' ? null : 'chat')}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 w-12 sm:h-14 sm:w-14 rounded-full transition-colors ${
            activePanel === 'chat' ? 'bg-primary text-primary-foreground' : 'bg-zinc-800 text-white hover:bg-zinc-700'
          }`}
          title="Chat"
        >
          <MessageSquare className="h-5 w-5" />
        </button>

        {/* Participants toggle */}
        <button
          onClick={() => setActivePanel(activePanel === 'participants' ? null : 'participants')}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 w-12 sm:h-14 sm:w-14 rounded-full transition-colors ${
            activePanel === 'participants' ? 'bg-primary text-primary-foreground' : 'bg-zinc-800 text-white hover:bg-zinc-700'
          }`}
          title="Participants"
        >
          <Users className="h-5 w-5" />
        </button>

        {/* Layout toggle */}
        <button
          onClick={() => setLayout(layout === 'grid' ? 'spotlight' : 'grid')}
          className="hidden sm:flex flex-col items-center justify-center gap-0.5 h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-zinc-800 text-white hover:bg-zinc-700 transition-colors"
          title={layout === 'grid' ? 'Spotlight view' : 'Grid view'}
        >
          {layout === 'grid' ? <Pin className="h-5 w-5" /> : <Grid3x3 className="h-5 w-5" />}
        </button>

        <Separator orientation="vertical" className="h-8 bg-zinc-700 mx-1" />

        {/* Leave */}
        <button
          onClick={handleLeave}
          className="flex items-center justify-center gap-1.5 h-12 sm:h-14 px-4 sm:px-6 rounded-full bg-red-500 text-white hover:bg-red-600 transition-colors font-medium text-sm"
          title="Leave call"
        >
          <PhoneOff className="h-5 w-5" />
          <span className="hidden sm:inline">Leave</span>
        </button>
      </footer>
    </div>
  )
}
