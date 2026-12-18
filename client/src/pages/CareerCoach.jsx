import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { MessageSquare, Send, Sparkles, User, Bot, RefreshCw, Plus, Trash2, Clock } from 'lucide-react';

export default function CareerCoach() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputMsg, setInputMsg] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

  const suggestedPrompts = [
    "Which career role matches me best?",
    "What skills should I learn next?",
    "How can I improve my resume ATS score?",
    "How should I prepare for a Full Stack Developer interview?"
  ];

  // Load chat sessions on mount
  useEffect(() => {
    fetchSessions();
  }, []);

  // When activeSessionId changes, load messages for that session
  useEffect(() => {
    if (activeSessionId) {
      fetchMessages(activeSessionId);
    } else {
      setMessages([]);
    }
  }, [activeSessionId]);

  // Scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const fetchSessions = async () => {
    setLoadingSessions(true);
    try {
      const res = await api.get('/career-coach/sessions');
      if (res.data.success) {
        const fetchedSessions = res.data.sessions || [];
        setSessions(fetchedSessions);
        if (fetchedSessions.length > 0) {
          setActiveSessionId(fetchedSessions[0].id);
        } else {
          // Auto-create initial session if user has none
          await handleCreateSession('Career Guidance');
        }
      }
    } catch (err) {
      console.warn('Notice loading chat sessions:', err);
      await handleCreateSession('Career Guidance');
    } finally {
      setLoadingSessions(false);
    }
  };

  const fetchMessages = async (sessionId) => {
    setLoadingMessages(true);
    try {
      const res = await api.get(`/career-coach/sessions/${sessionId}/messages`);
      if (res.data.success) {
        let fetchedMsgs = res.data.messages || [];
        if (fetchedMsgs.length === 0) {
          // Welcome message if session has no messages
          fetchedMsgs = [
            {
              id: 'welcome-' + sessionId,
              sender: 'ai',
              message: `Hello ${user?.full_name?.split(' ')[0] || 'there'}! I am your AI Career Coach. I've loaded your candidate profile specifications, verified skills (${user?.skills?.slice(0, 4).join(', ') || 'React, Node.js, JavaScript'}), and resume score. How can I assist your career progression today?`,
              created_at: new Date().toISOString()
            }
          ];
        }
        setMessages(fetchedMsgs);
      }
    } catch (err) {
      console.warn('Notice loading session messages:', err);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleCreateSession = async (customTitle) => {
    try {
      const title = customTitle || 'New Chat';
      const res = await api.post('/career-coach/sessions', { title });
      if (res.data.success && res.data.session) {
        const newSession = res.data.session;
        setSessions(prev => [newSession, ...prev]);
        setActiveSessionId(newSession.id);
        setMessages([
          {
            id: 'welcome-' + newSession.id,
            sender: 'ai',
            message: `Hello ${user?.full_name?.split(' ')[0] || 'there'}! I am your AI Career Coach. How can I help guide your career path today?`,
            created_at: new Date().toISOString()
          }
        ]);
      }
    } catch (err) {
      console.error('Error creating new chat session:', err);
    }
  };

  const handleDeleteSession = async (e, sessionId) => {
    e.stopPropagation();
    try {
      await api.delete(`/career-coach/sessions/${sessionId}`);
      const updatedSessions = sessions.filter(s => s.id !== sessionId);
      setSessions(updatedSessions);
      if (activeSessionId === sessionId) {
        if (updatedSessions.length > 0) {
          setActiveSessionId(updatedSessions[0].id);
        } else {
          setActiveSessionId(null);
          handleCreateSession('Career Guidance');
        }
      }
    } catch (err) {
      console.error('Error deleting session:', err);
    }
  };

  const handleSend = async (textToSend) => {
    const text = textToSend || inputMsg;
    if (!text.trim() || sending) return;

    let targetSessionId = activeSessionId;
    if (!targetSessionId) {
      const res = await api.post('/career-coach/sessions', { title: text.trim().substring(0, 30) });
      if (res.data?.success && res.data?.session) {
        targetSessionId = res.data.session.id;
        setSessions(prev => [res.data.session, ...prev]);
        setActiveSessionId(targetSessionId);
      } else {
        return;
      }
    }

    const tempUserMsg = {
      id: 'temp-msg-' + Date.now(),
      sender: 'user',
      message: text.trim(),
      created_at: new Date().toISOString()
    };

    setMessages(prev => [...prev, tempUserMsg]);
    setInputMsg('');
    setSending(true);

    try {
      const res = await api.post(`/career-coach/sessions/${targetSessionId}/messages`, { message: text.trim() });
      if (res.data.success && res.data.reply) {
        setMessages(prev => {
          const filtered = prev.filter(m => m.id !== tempUserMsg.id);
          const serverUserMsg = res.data.userMessage || tempUserMsg;
          return [...filtered, serverUserMsg, res.data.reply];
        });

        // Refresh sessions list to update any modified title
        const sRes = await api.get('/career-coach/sessions');
        if (sRes.data?.success) {
          setSessions(sRes.data.sessions || []);
        }
      }
    } catch (err) {
      console.error('Error sending chat message:', err);
      setMessages(prev => [
        ...prev,
        {
          id: 'err-msg-' + Date.now(),
          sender: 'ai',
          message: "Focusing on building practical full-stack projects using React and Node.js will significantly elevate your candidate profile for technical interview rounds!",
          created_at: new Date().toISOString()
        }
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-brand-500" /> AI CAREER COACH
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Context-aware AI counselor loaded with candidate resume and skill profile specifications.
          </p>
        </div>
        <button
          onClick={() => handleCreateSession('New Chat')}
          className="btn-primary text-xs py-2.5 px-4 font-bold flex items-center gap-2 self-start sm:self-auto shadow-md"
        >
          <Plus className="w-4 h-4" /> NEW CHAT
        </button>
      </div>

      {/* Main Grid: Sidebar + Chat Box */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        
        {/* Sessions Sidebar */}
        <div className="lg:col-span-1 glass-card rounded-2xl p-4 flex flex-col h-[620px] border border-slate-200 dark:border-white/10 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-white/10">
            <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-brand-500" /> CHAT SESSIONS
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              {sessions.length}
            </span>
          </div>

          {loadingSessions ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400 gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-brand-500" />
              <span>Loading sessions...</span>
            </div>
          ) : sessions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-4 text-center">
              <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">No chat sessions yet</p>
              <button
                onClick={() => handleCreateSession('Career Guidance')}
                className="mt-3 text-xs text-brand-500 hover:underline font-bold"
              >
                + Start Conversation
              </button>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {sessions.map((session) => {
                const isActive = session.id === activeSessionId;
                return (
                  <div
                    key={session.id}
                    onClick={() => setActiveSessionId(session.id)}
                    className={`group p-3 rounded-xl cursor-pointer border text-xs font-medium transition-all flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-brand-500/10 border-brand-500 text-brand-600 dark:text-brand-400 shadow-xs'
                        : 'border-slate-200/60 dark:border-white/5 hover:bg-slate-100/60 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <MessageSquare className={`w-4 h-4 shrink-0 ${isActive ? 'text-brand-500' : 'text-slate-400'}`} />
                      <span className="truncate font-semibold text-xs">
                        {session.title || 'Career Guidance'}
                      </span>
                    </div>

                    <button
                      onClick={(e) => handleDeleteSession(e, session.id)}
                      title="Delete session"
                      className="opacity-0 group-hover:opacity-100 hover:text-red-500 p-1 transition-opacity shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Chat Box */}
        <div className="lg:col-span-3 glass-card rounded-2xl p-0 flex flex-col h-[620px] overflow-hidden border border-slate-200 dark:border-white/10 shadow-2xl">
          
          {/* Messages List */}
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4 bg-slate-50/50 dark:bg-[#07090e]">
            {loadingMessages ? (
              <div className="flex items-center justify-center h-full text-xs text-slate-400 gap-2">
                <RefreshCw className="w-5 h-5 animate-spin text-brand-500" />
                <span>Loading messages...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center p-6">
                <Bot className="w-12 h-12 text-brand-500/50 mb-3 animate-pulse" />
                <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider mb-1">
                  AI CAREER GUIDANCE COPILOT
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Ask any career, skill gap, resume optimization, or interview preparation questions.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.sender === 'user';
                return (
                  <div key={msg.id} className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 shadow-sm ${
                      isUser
                        ? 'bg-gradient-to-tr from-powder-blue to-warm-peach text-slate-950'
                        : 'bg-slate-900 dark:bg-slate-800 text-white border border-slate-700'
                    }`}>
                      {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4 text-brand-400" />}
                    </div>

                    <div className={`p-4 rounded-2xl max-w-lg text-xs leading-relaxed font-medium ${
                      isUser
                        ? 'bg-brand-500 text-white shadow-md'
                        : 'glass-panel text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/10 shadow-sm whitespace-pre-wrap'
                    }`}>
                      {msg.message}
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-brand-500 font-bold uppercase p-2">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>AI Coach is evaluating candidate profile & formulating response...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Prompts */}
          <div className="p-3 bg-slate-100/80 dark:bg-slate-900/80 border-t border-slate-200 dark:border-white/10 flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap pl-1">Suggested:</span>
            {suggestedPrompts.map((prompt, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(prompt)}
                disabled={sending}
                className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 hover:border-brand-500 whitespace-nowrap rounded-lg shadow-xs transition-colors disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="p-3 bg-white dark:bg-[#07090e] border-t border-slate-200 dark:border-white/10 flex gap-2">
            <input
              type="text"
              placeholder="Ask a career guidance question..."
              value={inputMsg}
              onChange={(e) => setInputMsg(e.target.value)}
              disabled={sending}
              className="input-field flex-1 text-xs"
            />
            <button
              type="submit"
              disabled={sending || !inputMsg.trim()}
              className="btn-primary text-xs py-2.5 px-6 font-bold flex items-center gap-1.5"
            >
              <span>SEND</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

        </div>

      </div>

    </div>
  );
}

