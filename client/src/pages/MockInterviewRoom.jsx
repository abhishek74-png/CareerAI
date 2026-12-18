import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import { Bot, User, Mic, Award, ArrowRight, Loader2, AlertCircle, CheckCircle2, ChevronRight } from 'lucide-react';

export default function MockInterviewRoom() {
  const location = useLocation();
  const navigate = useNavigate();
  const { id: sessionId } = useParams();

  const [session, setSession] = useState(location.state?.session || null);
  const [loading, setLoading] = useState(!location.state?.session);
  const [error, setError] = useState(null);

  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [currentEvaluation, setCurrentEvaluation] = useState(null);
  const [reportCard, setReportCard] = useState(null);

  useEffect(() => {
    if (sessionId) {
      fetchSessionDetails();
    }
  }, [sessionId]);

  const fetchSessionDetails = async () => {
    try {
      if (!session) setLoading(true);
      const res = await api.get(`/interview/${sessionId}`);
      if (res.data.success && res.data.session) {
        setSession(res.data.session);
        // Find index of first unanswered question if returning to an active session
        const questions = res.data.session.questions || [];
        const firstUnansweredIndex = questions.findIndex(q => !q.ai_evaluation && !q.user_answer);
        if (firstUnansweredIndex !== -1) {
          setCurrentQIndex(firstUnansweredIndex);
        }
      }
    } catch (err) {
      console.error('Failed to load interview session:', err);
      if (!session) {
        setError(err.response?.data?.message || 'Failed to load interview session');
      }
    } finally {
      setLoading(false);
    }
  };

  const questions = session?.questions || [];
  const currentQ = questions[currentQIndex];

  const handleSubmitAnswer = async () => {
    if (!userAnswer.trim() || !currentQ) return;
    setEvaluating(true);
    setError(null);

    try {
      const res = await api.post(`/interview/${sessionId}/answer`, {
        questionId: currentQ.id || currentQ.question_id,
        userAnswer: userAnswer.trim()
      });
      if (res.data.success && res.data.evaluation) {
        setCurrentEvaluation(res.data.evaluation);
        // Update session in local state with the saved answer & evaluation
        setSession(prev => {
          if (!prev) return prev;
          const updatedQs = [...(prev.questions || [])];
          if (updatedQs[currentQIndex]) {
            updatedQs[currentQIndex] = {
              ...updatedQs[currentQIndex],
              user_answer: userAnswer,
              ai_evaluation: res.data.evaluation,
              score: res.data.evaluation.score
            };
          }
          return { ...prev, questions: updatedQs };
        });
      }
    } catch (err) {
      console.error('Error submitting answer:', err);
      setError(err.response?.data?.message || 'Failed to evaluate answer. Please try again.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleNextQuestion = () => {
    setCurrentEvaluation(null);
    setUserAnswer('');
    setError(null);
    if (currentQIndex + 1 < questions.length) {
      setCurrentQIndex(prev => prev + 1);
    } else {
      finishInterview();
    }
  };

  const finishInterview = async () => {
    setLoading(true);
    try {
      const res = await api.post(`/interview/${sessionId}/finish`);
      if (res.data.success) {
        setReportCard(res.data.reportCard);
      }
    } catch (err) {
      console.error('Failed to finish interview:', err);
      // Generate client score fallback from question evaluations if available
      const evaluated = questions.filter(q => q.score !== undefined && q.score !== null);
      const avgScore = evaluated.length
        ? Math.round((evaluated.reduce((acc, q) => acc + (q.score || 0), 0) / evaluated.length) * 10) / 10
        : 7.5;
      
      setReportCard({
        overallScore: avgScore,
        technicalScore: Math.min(10, Math.round((avgScore + 0.3) * 10) / 10),
        communicationScore: Math.max(5, Math.round((avgScore - 0.2) * 10) / 10),
        confidenceScore: avgScore,
        strongAreas: ['Core Technical Concepts', 'Structured Reasoning'],
        weakAreas: ['Edge Case Validation'],
        summaryFeedback: 'Great effort completing the practice session! Review your individual question feedback to continue sharpening your answers.'
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading && !session && !reportCard) {
    return (
      <div className="glass-card p-12 rounded-2xl border border-slate-200 dark:border-white/10 text-center space-y-4 max-w-xl mx-auto my-12">
        <Loader2 className="w-10 h-10 text-brand-500 animate-spin mx-auto" />
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">Loading Interview Room...</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">Fetching session questions and candidate profile context.</p>
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="glass-card p-8 rounded-2xl border border-red-500/20 text-center space-y-4 max-w-xl mx-auto my-12">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">Interview Session Error</h3>
        <p className="text-xs text-red-500 font-medium">{error}</p>
        <button onClick={() => navigate('/interview')} className="btn-primary text-xs px-6 py-2.5 font-bold uppercase">
          Back to Interview Prep
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      
      {/* REPORT CARD */}
      {reportCard ? (
        <div className="glass-card p-8 rounded-2xl border border-slate-200 dark:border-white/10 space-y-6 text-center">
          <div className="w-14 h-14 bg-gradient-to-tr from-powder-blue to-warm-peach text-slate-950 flex items-center justify-center mx-auto rounded-2xl font-bold shadow-lg shadow-powder-blue/20">
            <Award className="w-7 h-7" />
          </div>

          <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white">PERFORMANCE REPORT CARD</h2>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 max-w-md mx-auto">{reportCard.summaryFeedback}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4">
            <div className="glass-panel p-4 rounded-xl">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Overall Score</span>
              <div className="text-3xl font-black text-powder-blue">{reportCard.overallScore}/10</div>
            </div>
            <div className="glass-panel p-4 rounded-xl">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Technical Score</span>
              <div className="text-3xl font-black text-powder-blue">{reportCard.technicalScore}/10</div>
            </div>
            <div className="glass-panel p-4 rounded-xl">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Communication</span>
              <div className="text-3xl font-black text-warm-peach">{reportCard.communicationScore}/10</div>
            </div>
            <div className="glass-panel p-4 rounded-xl">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Confidence</span>
              <div className="text-3xl font-black text-powder-blue/90">{reportCard.confidenceScore}/10</div>
            </div>
          </div>

          {reportCard.strongAreas?.length > 0 && (
            <div className="text-left glass-panel p-4 rounded-xl border border-slate-200 dark:border-white/10 space-y-2">
              <h4 className="text-xs font-bold uppercase text-powder-blue flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-powder-blue" /> Strongest Demonstrated Areas:
              </h4>
              <div className="flex flex-wrap gap-2">
                {reportCard.strongAreas.map((area, idx) => (
                  <span key={idx} className="px-2.5 py-1 bg-powder-blue/15 text-powder-blue border border-powder-blue/30 rounded-md text-[11px] font-medium">
                    {area}
                  </span>
                ))}
              </div>
            </div>
          )}

          {reportCard.weakAreas?.length > 0 && (
            <div className="text-left glass-panel p-4 rounded-xl border border-slate-200 dark:border-white/10 space-y-2">
              <h4 className="text-xs font-bold uppercase text-amber-500 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" /> Key Areas for Improvement:
              </h4>
              <div className="flex flex-wrap gap-2">
                {reportCard.weakAreas.map((area, idx) => (
                  <span key={idx} className="px-2.5 py-1 bg-amber-500/10 text-amber-500 border border-amber-500/20 rounded-md text-[11px] font-medium">
                    {area}
                  </span>
                ))}
              </div>
            </div>
          )}

          <button onClick={() => navigate('/interview')} className="btn-primary text-xs px-6 py-3 font-bold uppercase tracking-wider">
            PRACTICE ANOTHER SESSION ›
          </button>
        </div>
      ) : questions.length === 0 ? (
        <div className="glass-card p-8 rounded-2xl border border-slate-200 dark:border-white/10 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No Questions Found in Session</h3>
          <button onClick={() => navigate('/interview')} className="btn-primary text-xs px-6 py-2.5 font-bold uppercase">
            Return to Setup
          </button>
        </div>
      ) : (
        /* Q&A SESSION ROOM */
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-white/10 space-y-6">
          
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-white/10 pb-3">
            <span>QUESTION {currentQIndex + 1} OF {questions.length}</span>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-brand-500/10 text-brand-500 border border-brand-500/20 rounded-lg">
                {session?.target_role || session?.role || 'Technical'}
              </span>
              <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 rounded-lg">
                {currentQ?.difficulty || session?.difficulty || 'Medium'}
              </span>
            </div>
          </div>

          {/* AI Question Box */}
          <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-900 via-[#141c2e] to-slate-950 text-white border border-powder-blue/20 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-powder-blue">
                <Bot className="w-4 h-4 text-warm-peach" /> AI Technical Interviewer
              </div>
              {currentQ?.category && (
                <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 bg-white/10 text-slate-300 rounded">
                  {currentQ.category}
                </span>
              )}
            </div>
            <p className="text-base font-bold text-white leading-relaxed">
              "{currentQ?.question || currentQ?.questionText}"
            </p>

            {currentQ?.expected_answer_points && currentQ.expected_answer_points.length > 0 && (
              <div className="pt-2 border-t border-white/10">
                <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Key Focus Areas:</span>
                <ul className="list-disc list-inside text-xs text-slate-300 space-y-0.5 mt-1">
                  {currentQ.expected_answer_points.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-500 font-medium">
              {error}
            </div>
          )}

          {/* Answer Form */}
          {!currentEvaluation ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                  Your Answer / Technical Explanation:
                </label>
                <textarea
                  rows={5}
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder="Explain your approach, technical details, tools, and trade-offs clearly..."
                  className="input-field text-xs font-medium resize-none"
                />
              </div>

              <button
                onClick={handleSubmitAnswer}
                disabled={evaluating || !userAnswer.trim()}
                className="btn-primary w-full py-3 text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2"
              >
                {evaluating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    AI EVALUATING ANSWER...
                  </>
                ) : (
                  <>
                    SUBMIT ANSWER FOR SCORING <ChevronRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              <div className="glass-panel p-5 rounded-xl border border-slate-200 dark:border-white/10 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
                  <span className="text-xs font-bold uppercase text-slate-500">AI EVALUATION RESULT</span>
                  <span className="text-xl font-black text-powder-blue">
                    SCORE: {currentEvaluation.score}/10
                  </span>
                </div>

                {currentEvaluation.strengths && currentEvaluation.strengths.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-powder-blue tracking-wider">Strengths:</span>
                    <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                      {currentEvaluation.strengths.map((str, idx) => (
                        <li key={idx}>{str}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {currentEvaluation.weaknesses && currentEvaluation.weaknesses.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-amber-500 tracking-wider">Weaknesses / Gaps:</span>
                    <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                      {currentEvaluation.weaknesses.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {(currentEvaluation.improvement_feedback || currentEvaluation.improvementTips) && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-brand-500 tracking-wider">Improvement Feedback:</span>
                    <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                      {currentEvaluation.improvement_feedback || currentEvaluation.improvementTips}
                    </p>
                  </div>
                )}

                {(currentEvaluation.ideal_answer || currentEvaluation.idealAnswer) && (
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-slate-900 dark:text-white uppercase text-[10px] tracking-wider text-slate-400">
                      MODEL IDEAL ANSWER:
                    </p>
                    <p className="p-3 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 rounded-lg font-medium leading-relaxed">
                      {currentEvaluation.ideal_answer || currentEvaluation.idealAnswer}
                    </p>
                  </div>
                )}
              </div>

              <button
                onClick={handleNextQuestion}
                className="btn-primary w-full py-3 text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2"
              >
                {currentQIndex + 1 < questions.length ? (
                  <>
                    NEXT QUESTION <ChevronRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    COMPLETE SESSION & VIEW REPORT CARD <Award className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          )}

        </div>
      )}

    </div>
  );
}

