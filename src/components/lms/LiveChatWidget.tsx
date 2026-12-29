'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { MessageCircle, X, Send, Minimize2 } from 'lucide-react'

interface ChatMessage {
  id: string
  sessionId: string
  senderType: string
  senderId: string | null
  content: string
  createdAt: string
}

interface ChatSession {
  id: string
  visitorName: string
  visitorEmail: string | null
  status: string
  createdAt: string
  messages: ChatMessage[]
}

export function LiveChatWidget() {
  const [isOpen, setIsOpen] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [visitorName, setVisitorName] = useState('')
  const [visitorEmail, setVisitorEmail] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputMessage, setInputMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [lastSeenMessageCount, setLastSeenMessageCount] = useState(0)
  const [hasUnread, setHasUnread] = useState(false)
  // Admin toggle: read once on mount. Defaults to ON (enabled) to preserve
  // existing behaviour before the setting existed.
  const [enabled, setEnabled] = useState<boolean | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Check the admin "live chat widget" toggle from site settings.
  // When disabled (livechat_enabled === 'false'), the widget stops appearing
  // on the website entirely. Defaults to enabled when unset.
  useEffect(() => {
    let cancelled = false
    async function checkEnabled() {
      try {
        const res = await fetch('/api/settings')
        if (!res.ok) {
          if (!cancelled) setEnabled(true)
          return
        }
        const data: Array<{ key: string; value: string }> = await res.json()
        if (cancelled) return
        const flag = data.find((s) => s.key === 'livechat_enabled')?.value
        setEnabled(flag ? flag === 'true' : true)
      } catch {
        if (!cancelled) setEnabled(true)
      }
    }
    checkEnabled()
    return () => {
      cancelled = true
    }
  }, [])

  // Load sessionId from localStorage on mount
  useEffect(() => {
    try {
      const savedSessionId = localStorage.getItem('liveChatSessionId')
      if (savedSessionId) {
        setSessionId(savedSessionId)
      }
    } catch {
      // localStorage not available
    }
  }, [])

  // While we're checking the toggle, render nothing. When the admin has
  // disabled live chat, render nothing on the public site.
  // (NOTE: this early return is intentionally placed AFTER all hooks below
  //  to comply with the React rules-of-hooks. The hooks still run but are
  //  harmless when the widget is disabled because sessionId stays null.)

  // Fetch messages when session exists and chat is open
  const fetchMessages = useCallback(async () => {
    if (!sessionId) return
    try {
      const res = await fetch(`/api/live-chat?action=messages&sessionId=${sessionId}`)
      if (res.ok) {
        const data = await res.json()
        const sessionMessages = data.session?.messages || []
        setMessages(sessionMessages)

        // Check for new staff messages (unread detection)
        const staffMessageCount = sessionMessages.filter(
          (m: ChatMessage) => m.senderType === 'admin' || m.senderType === 'instructor'
        ).length

        if (!isOpen && staffMessageCount > lastSeenMessageCount) {
          setHasUnread(true)
        }

        // Update last seen count when chat is open
        if (isOpen) {
          setLastSeenMessageCount(staffMessageCount)
          setHasUnread(false)
        }
      } else {
        // Session might have been deleted or invalid
        const data = await res.json()
        if (data.error === 'Session not found') {
          setSessionId(null)
          setMessages([])
          try {
            localStorage.removeItem('liveChatSessionId')
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // Network error, silently fail
    }
  }, [sessionId, isOpen, lastSeenMessageCount])

  // Start session - create new chat session
  const handleStartChat = async () => {
    if (!visitorName.trim()) return
    setIsCreating(true)
    try {
      const res = await fetch('/api/live-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-session',
          visitorName: visitorName.trim(),
          visitorEmail: visitorEmail.trim() || undefined,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        const newSessionId = data.session.id
        setSessionId(newSessionId)
        try {
          localStorage.setItem('liveChatSessionId', newSessionId)
        } catch {
          // ignore
        }
        setMessages([])
      }
    } catch {
      // Network error
    } finally {
      setIsCreating(false)
    }
  }

  // Send message
  const handleSendMessage = async () => {
    if (!inputMessage.trim() || !sessionId) return
    const messageText = inputMessage.trim()
    setInputMessage('')
    setIsLoading(true)

    try {
      const res = await fetch('/api/live-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-message',
          sessionId,
          senderType: 'visitor',
          content: messageText,
        }),
      })

      if (res.ok) {
        await fetchMessages()
      }
    } catch {
      // Re-add message to input on failure
      setInputMessage(messageText)
    } finally {
      setIsLoading(false)
    }
  }

  // Auto-scroll to bottom of messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Polling for messages every 3 seconds when chat is open and session exists
  useEffect(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current)
      pollIntervalRef.current = null
    }

    if (sessionId) {
      // Fetch immediately
      fetchMessages()

      pollIntervalRef.current = setInterval(fetchMessages, 3000)
    }

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
      }
    }
  }, [sessionId, fetchMessages])

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen && sessionId) {
      setTimeout(() => inputRef.current?.focus(), 300)
    }
  }, [isOpen, sessionId])

  const toggleChat = () => {
    setIsOpen((prev) => !prev)
    if (!isOpen) {
      // Opening chat — clear unread
      setHasUnread(false)
      const staffMsgCount = messages.filter(
        (m) => m.senderType === 'admin' || m.senderType === 'instructor'
      ).length
      setLastSeenMessageCount(staffMsgCount)
    }
  }

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  // While we're checking the toggle, render nothing. When the admin has
  // disabled live chat, render nothing on the public site.
  if (enabled === null || enabled === false) return null

  return (
    <>
      {/* Chat Panel */}
      <div
        className={`fixed bottom-24 right-4 sm:right-6 z-50 w-80 transition-all duration-300 ease-in-out ${
          isOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <div className="bg-card border border-border rounded-t-2xl rounded-b-2xl shadow-2xl flex flex-col max-h-[28rem] overflow-hidden">
          {/* Header */}
          <div className="bg-primary text-primary-foreground px-4 py-3 flex items-center justify-between rounded-t-2xl flex-shrink-0">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5" />
              <div>
                <h3 className="font-semibold text-sm">DreamCraft Support</h3>
                <p className="text-xs opacity-80">
                  {sessionId ? (messages.length > 0 ? 'Online' : 'We\'ll reply shortly') : 'Chat with us'}
                </p>
              </div>
            </div>
            <button
              onClick={toggleChat}
              className="p-1 hover:bg-primary-foreground/20 rounded transition-colors"
              aria-label="Minimize chat"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
          </div>

          {/* Content Area */}
          {!sessionId ? (
            /* Start Chat Form */
            <div className="p-4 flex-1">
              <div className="text-center mb-4">
                <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-3">
                  <MessageCircle className="h-6 w-6 text-primary" />
                </div>
                <h4 className="font-semibold text-sm text-foreground">Start a Conversation</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  Fill in your details and we&apos;ll get back to you as soon as possible.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="chat-name" className="text-xs font-medium text-muted-foreground mb-1 block">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="chat-name"
                    type="text"
                    value={visitorName}
                    onChange={(e) => setVisitorName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && visitorName.trim()) handleStartChat()
                    }}
                    placeholder="Your name"
                    className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/50 transition-colors"
                    disabled={isCreating}
                  />
                </div>

                <div>
                  <label htmlFor="chat-email" className="text-xs font-medium text-muted-foreground mb-1 block">
                    Email
                  </label>
                  <input
                    id="chat-email"
                    type="email"
                    value={visitorEmail}
                    onChange={(e) => setVisitorEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && visitorName.trim()) handleStartChat()
                    }}
                    placeholder="you@example.com (optional)"
                    className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-primary/50 transition-colors"
                    disabled={isCreating}
                  />
                </div>

                <button
                  onClick={handleStartChat}
                  disabled={!visitorName.trim() || isCreating}
                  className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isCreating ? (
                    <>
                      <div className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                      Starting...
                    </>
                  ) : (
                    'Start Chat'
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* Messages Area */
            <>
              <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0" style={{ maxHeight: '18rem' }}>
                {messages.length === 0 && (
                  <div className="text-center py-6">
                    <div className="w-10 h-10 bg-amber-100 dark:bg-amber-900/30 rounded-full flex items-center justify-center mx-auto mb-2">
                      <MessageCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Send a message to start the conversation.
                      <br />A support agent will respond shortly.
                    </p>
                  </div>
                )}

                {messages.map((msg) => {
                  const isVisitor = msg.senderType === 'visitor'
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isVisitor ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm ${
                          isVisitor
                            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-100 rounded-bl-md'
                            : 'bg-primary/10 dark:bg-primary/20 text-foreground rounded-br-md'
                        }`}
                      >
                        {!isVisitor && (
                          <p className="text-[10px] font-semibold text-primary mb-0.5">
                            {msg.senderType === 'admin' ? 'Admin' : 'Instructor'}
                          </p>
                        )}
                        <p className="break-words leading-relaxed">{msg.content}</p>
                        <p className={`text-[10px] mt-1 ${isVisitor ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground'}`}>
                          {formatTime(msg.createdAt)}
                        </p>
                      </div>
                    </div>
                  )
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Input */}
              <div className="p-3 border-t border-border flex-shrink-0">
                <div className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && inputMessage.trim()) {
                        e.preventDefault()
                        handleSendMessage()
                      }
                    }}
                    placeholder="Type a message..."
                    className="flex-1 px-3 py-2 text-sm border border-border rounded-full bg-background focus:outline-none focus:ring-2 focus:ring-primary/50 transition-colors"
                    disabled={isLoading}
                  />
                  <button
                    onClick={handleSendMessage}
                    disabled={!inputMessage.trim() || isLoading}
                    className="p-2 bg-primary text-primary-foreground rounded-full hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
                    aria-label="Send message"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Floating Button */}
      <button
        onClick={toggleChat}
        className={`fixed bottom-6 right-4 sm:right-6 z-50 w-14 h-14 bg-primary text-primary-foreground rounded-full shadow-lg hover:shadow-xl hover:scale-110 active:scale-95 transition-all duration-200 flex items-center justify-center ${
          isOpen ? 'rotate-0' : 'hover:rotate-12'
        }`}
        aria-label={isOpen ? 'Close chat' : 'Open chat'}
      >
        {isOpen ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        {/* Unread indicator */}
        {hasUnread && !isOpen && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-orange-500 rounded-full border-2 border-background animate-pulse" />
        )}
      </button>
    </>
  )
}
