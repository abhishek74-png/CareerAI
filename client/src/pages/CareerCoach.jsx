import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import CoachMessageRenderer from '../components/CoachMessageRenderer';
import { MessageSquare, Send, Sparkles, User, Bot, RefreshCw, Plus, Trash2, Clock, AlertCircle } from 'lucide-react';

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
    "How can I improve my resume and ATS score based on my profile?",
    "Which fresher jobs in India fit me best and what skills am I missing?",
    "Build a step-by-step MERN stack learning plan tailored to my background.",
    "How should I prepare for technical and behavioral developer interviews?",
    "Create a 12-week career roadmap comparing my best target roles."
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

  const buildWelcomeMessage = (sessionId) => {
    const firstName = user?.full_name?.split(' ')[0] || 'there';
    const userSkills = Array.isArray(user?.skills) ? user.skills.filter(Boolean).slice(0, 5) : [];
    const skillsNote =
      userSkills.length > 0
        ? `Recorded profile skills: **${userSkills.join(', ')}**.`
        : 'No skills are recorded in your profile yet — if you have not uploaded and analyzed your resume, I will tell you what is missing and guide you with transparent next steps.';

    return {
      id: 'welcome-' + sessionId,
      sender: 'ai',
      message: `### AI Career Coach Ready\n\nHello ${firstName}! Ask about resume improvement, fresher jobs in India, MERN stack learning, interview preparation, or career planning.\n\n${skillsNote}`,
      created_at: new Date().toISOString()
    };
  };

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
          await handleCreateSession('Career Guidance');
        }
      }
    } catch (err) {
      console.error('Error loading chat sessions:', err);
      setMessages([
        {
          id: 'err-sessions-' + Date.now(),
          sender: 'error',
          retryAction: 'sessions',
          message: err?.response?.data?.message || 'Unable to load your Career Coach conversations. Please retry.',
          created_at: new Date().toISOString()
        }
      ]);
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
          fetchedMsgs = [buildWelcomeMessage(sessionId)];
        }
        setMessages(fetchedMsgs);
      }
    } catch (err) {
      console.error('Error loading session messages:', err);
      setMessages([
        {
          id: 'err-load-' + sessionId,
          sender: 'error',
          retrySessionId: sessionId,
          message: err?.response?.data?.message || 'Failed to load messages for this conversation.',
          created_at: new Date().toISOString()
        }
      ]);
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
        setMessages([buildWelcomeMessage(newSession.id)]);
      }
    } catch (err) {
      console.error('Error creating new chat session:', err);
      setMessages(prev => [
        ...prev.filter(m => m.sender !== 'error'),
        {
          id: 'err-create-' + Date.now(),
          sender: 'error',
          retryAction: 'sessions',
          message: err?.response?.data?.message || 'Could not start a new chat session. Please retry.',
          created_at: new Date().toISOString()
        }
      ]);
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

  const handleSend = async (textToSend, retryErrorId = null) => {
    const text = textToSend || inputMsg;
    if (!text.trim() || sending) return;

    const cleanText = text.trim();
    const tempUserMsg = {
      id: 'temp-msg-' + Date.now(),
      sender: 'user',
      message: cleanText,
      created_at: new Date().toISOString()
    };

    setMessages(prev => [
      ...prev.filter(m => m.id !== retryErrorId && m.sender !== 'error'),
      tempUserMsg
    ]);
    if (!textToSend) {
      setInputMsg('');
    }
    setSending(true);

    try {
      let targetSessionId = activeSessionId;
      if (!targetSessionId) {
        const res = await api.post('/career-coach/sessions', { title: cleanText.substring(0, 30) });
        if (res.data?.success && res.data?.session) {
          targetSessionId = res.data.session.id;
          setSessions(prev => [res.data.session, ...prev]);
          setActiveSessionId(targetSessionId);
        } else {
          throw new Error('Could not initialize a chat session.');
        }
      }

      const res = await api.post(`/career-coach/sessions/${targetSessionId}/messages`, { message: cleanText });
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
      } else {
        throw new Error(res.data?.message || 'Incomplete response received from AI Career Coach.');
      }
    } catch (err) {
      console.error('Error sending chat message:', err);
      const errMessage =
        err?.response?.data?.message ||
        err?.message ||
        'AI Career Coach could not generate a response right now. Please try again.';
      setMessages(prev => [
        ...prev.filter(m => m.id !== tempUserMsg.id),
        {
          id: 'err-msg-' + Date.now(),
          sender: 'error',
          failedText: cleanText,
          message: errMessage,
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
                if (msg.sender === 'error') {
                  return (
                    <div key={msg.id} className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-red-500/15 text-red-500 border border-red-500/30">
                        <AlertCircle className="w-4 h-4" />
                      </div>
                      <div className="p-4 rounded-2xl max-w-2xl text-xs leading-relaxed border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 space-y-2.5">
                        <p className="font-semibold">{msg.message}</p>
                        <button
                          type="button"
                          onClick={() => {
                            if (msg.retryAction === 'sessions') {
                              fetchSessions();
                            } else if (msg.retrySessionId) {
                              fetchMessages(msg.retrySessionId);
                            } else if (msg.failedText) {
                              handleSend(msg.failedText, msg.id);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500 text-white hover:bg-red-600 font-bold text-[11px] transition"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      </div>
                    </div>
                  );
                }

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

                    <div className={`p-4 rounded-2xl text-xs leading-relaxed font-medium ${
                      isUser
                        ? 'max-w-lg bg-brand-500 text-white shadow-md whitespace-pre-wrap'
                        : 'max-w-2xl w-full glass-panel text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/10 shadow-sm'
                    }`}>
                      {isUser ? msg.message : <CoachMessageRenderer message={msg.message} metadata={msg.metadata} />}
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

