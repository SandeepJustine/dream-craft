/**
 * Live Class Signaling Server (WebRTC + chat over Socket.IO)
 *
 * Port: 3003 (fixed — the frontend connects via io("/?XTransformPort=3003"))
 *
 * This is the signaling channel ONLY. It does NOT relay media. Once two peers
 * exchange SDP offers/answers + ICE candidates through this server, they
 * establish a direct peer-to-peer WebRTC connection for audio/video/screen
 * share. (Mesh topology — works well for small classes of up to ~8
 * participants. For larger classes you'd want an SFU.)
 *
 * Events (client → server):
 *   'join-room'    { roomId, userId, userName, role, isMuted, isCameraOff } → join a room
 *   'offer'        { targetId, sdp }                  → send WebRTC offer to a specific peer
 *   'answer'       { targetId, sdp }                  → send WebRTC answer to a specific peer
 *   'ice-candidate'{ targetId, candidate }            → send ICE candidate to a specific peer
 *   'chat-message' { text }                            → broadcast chat to the whole room
 *   'media-state'  { isMuted, isCameraOff, isScreenSharing } → broadcast media state update
 *   'raise-hand'   { raised }                          → broadcast hand-raise state
 *   'leave-room'                                        → leave the current room
 *
 * Events (server → client):
 *   'room-users'   { users: [...] }                     → full list of users in the room (sent to the joiner)
 *   'user-joined'  { user }                             → a new peer joined (sent to everyone else)
 *   'user-left'    { userId }                           → a peer left (sent to everyone else)
 *   'offer'        { fromId, sdp }                      → WebRTC offer from a peer
 *   'answer'       { fromId, sdp }                      → WebRTC answer from a peer
 *   'ice-candidate'{ fromId, candidate }                → ICE candidate from a peer
 *   'chat-message' { id, userId, userName, text, timestamp } → chat message
 *   'media-state'  { userId, isMuted, isCameraOff, isScreenSharing } → peer media state changed
 *   'raise-hand'   { userId, raised }                   → peer hand-raise state changed
 */

import { createServer } from 'http'
import { Server } from 'socket.io'

const PORT = 3003

const httpServer = createServer()
const io = new Server(httpServer, {
  // DO NOT change the path — Caddy uses it to forward to this port.
  path: '/',
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingTimeout: 60000,
  pingInterval: 25000,
})

// In-memory room state. Keys = roomId, values = Map<socketId, User>.
// This is fine for a single-process signaling server. If you scale to
// multiple processes, move this to Redis.
interface RoomUser {
  userId: string
  userName: string
  role: 'instructor' | 'student' | 'admin'
  isMuted: boolean
  isCameraOff: boolean
  isScreenSharing: boolean
  handRaised: boolean
  joinedAt: number
}

const rooms = new Map<string, Map<string, RoomUser>>()

function getRoom(roomId: string): Map<string, RoomUser> {
  if (!rooms.has(roomId)) rooms.set(roomId, new Map())
  return rooms.get(roomId)!
}

function getUserRoom(socketId: string): { roomId: string; user: RoomUser } | null {
  for (const [roomId, users] of rooms.entries()) {
    const user = users.get(socketId)
    if (user) return { roomId, user }
  }
  return null
}

const genId = () => Math.random().toString(36).slice(2, 11)

io.on('connection', (socket) => {
  console.log(`[socket] connected: ${socket.id}`)

  // ── Join a room ──
  socket.on('join-room', (payload: { roomId: string; userId: string; userName: string; role: 'instructor' | 'student' | 'admin'; isMuted?: boolean; isCameraOff?: boolean }) => {
    const { roomId, userId, userName, role, isMuted = false, isCameraOff = true } = payload
    if (!roomId || !userId || !userName) {
      socket.emit('error-message', { message: 'roomId, userId, and userName are required' })
      return
    }

    // Leave any previous room first.
    const prev = getUserRoom(socket.id)
    if (prev) {
      leaveRoom(socket.id, prev.roomId)
    }

    const room = getRoom(roomId)
    const user: RoomUser = {
      userId,
      userName,
      role,
      isMuted,
      isCameraOff,
      isScreenSharing: false,
      handRaised: false,
      joinedAt: Date.now(),
    }
    room.set(socket.id, user)
    socket.join(roomId)
    console.log(`[socket] ${userName} (${role}) joined room ${roomId} — ${room.size} user(s)`)

    // Send the joiner the full list of existing users (so they can initiate
    // WebRTC offers to each one — mesh topology).
    const usersList = Array.from(room.entries()).map(([socketId, u]) => ({
      socketId,
      ...u,
    })).filter((u) => u.socketId !== socket.id) // exclude self
    socket.emit('room-users', { users: usersList })

    // Tell everyone else a new user joined (they'll receive an offer from the
    // new user, but this lets them show the participant immediately).
    socket.to(roomId).emit('user-joined', { user: { socketId: socket.id, ...user } })
  })

  // ── WebRTC signaling: offer / answer / ICE candidate ──
  socket.on('offer', (payload: { targetId: string; sdp: RTCSessionDescriptionInit }) => {
    const { targetId, sdp } = payload
    if (!targetId || !sdp) return
    io.to(targetId).emit('offer', { fromId: socket.id, sdp })
  })

  socket.on('answer', (payload: { targetId: string; sdp: RTCSessionDescriptionInit }) => {
    const { targetId, sdp } = payload
    if (!targetId || !sdp) return
    io.to(targetId).emit('answer', { fromId: socket.id, sdp })
  })

  socket.on('ice-candidate', (payload: { targetId: string; candidate: RTCIceCandidateInit }) => {
    const { targetId, candidate } = payload
    if (!targetId || !candidate) return
    io.to(targetId).emit('ice-candidate', { fromId: socket.id, candidate })
  })

  // ── Chat ──
  socket.on('chat-message', (payload: { text: string }) => {
    const { text } = payload
    if (!text || !text.trim()) return
    const ctx = getUserRoom(socket.id)
    if (!ctx) return
    const message = {
      id: genId(),
      userId: ctx.user.userId,
      userName: ctx.user.userName,
      text: text.trim().slice(0, 1000), // cap at 1000 chars
      timestamp: Date.now(),
      role: ctx.user.role,
    }
    // Broadcast to everyone in the room (including sender for confirmation)
    io.to(ctx.roomId).emit('chat-message', message)
  })

  // ── Media state updates (mute/unmute, camera on/off, screen share) ──
  socket.on('media-state', (payload: { isMuted?: boolean; isCameraOff?: boolean; isScreenSharing?: boolean }) => {
    const ctx = getUserRoom(socket.id)
    if (!ctx) return
    if (payload.isMuted !== undefined) ctx.user.isMuted = payload.isMuted
    if (payload.isCameraOff !== undefined) ctx.user.isCameraOff = payload.isCameraOff
    if (payload.isScreenSharing !== undefined) ctx.user.isScreenSharing = payload.isScreenSharing
    socket.to(ctx.roomId).emit('media-state', {
      userId: ctx.user.userId,
      socketId: socket.id,
      isMuted: ctx.user.isMuted,
      isCameraOff: ctx.user.isCameraOff,
      isScreenSharing: ctx.user.isScreenSharing,
    })
  })

  // ── Hand raise ──
  socket.on('raise-hand', (payload: { raised: boolean }) => {
    const ctx = getUserRoom(socket.id)
    if (!ctx) return
    ctx.user.handRaised = payload.raised
    socket.to(ctx.roomId).emit('raise-hand', {
      userId: ctx.user.userId,
      socketId: socket.id,
      raised: payload.raised,
    })
  })

  // ── Leave room ──
  socket.on('leave-room', () => {
    const ctx = getUserRoom(socket.id)
    if (!ctx) return
    leaveRoom(socket.id, ctx.roomId)
  })

  // ── Disconnect (browser closed / network drop) ──
  socket.on('disconnect', () => {
    const ctx = getUserRoom(socket.id)
    if (ctx) {
      leaveRoom(socket.id, ctx.roomId)
    }
    console.log(`[socket] disconnected: ${socket.id}`)
  })
})

function leaveRoom(socketId: string, roomId: string) {
  const room = rooms.get(roomId)
  if (!room) return
  const user = room.get(socketId)
  room.delete(socketId)
  io.to(roomId).emit('user-left', { socketId, userId: user?.userId })
  if (room.size === 0) {
    rooms.delete(roomId)
    console.log(`[socket] room ${roomId} emptied + removed`)
  }
}

httpServer.listen(PORT, () => {
  console.log(`✓ Live class signaling server running on port ${PORT}`)
  console.log('  Connect from frontend via: io("/?XTransformPort=3003")')
})
