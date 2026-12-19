import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import {
  Bot,
  Award,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  RotateCcw,
  Code2,
  ShieldAlert,
  BookOpen,
  ArrowLeft,
  FolderGit2,
  Target,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

function renderComplexityBadge(label, value) {
  if (!value) return null;
  return (
    <div className="px-3 py-1.5 rounded-lg bg-slate-900/90 text-slate-100 border border-powder-blue/30 text-[11px] font-mono">
      <span className="text-powder-blue font-bold mr-1.5">{label}:</span>
      <span>{value}</span>
    </div>
  );
}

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
  const [finishing, setFinishing] = useState(false);
  const [currentEvaluation, setCurrentEvaluation] = useState(null);
  const [reportCard, setReportCard] = useState(location.state?.session?.reportCard || null);
  const [showFullReview, setShowFullReview] = useState(false);

  useEffect(() => {
    if (sessionId) {
      fetchSessionDetails();
    }
  }, [sessionId]);

  const fetchSessionDetails = async () => {
    try {
      if (!session) setLoading(true);
      setError(null);
      const res = await api.get(`/interview/${sessionId}`);
      if (res.data.success && res.data.session) {
        const fetched = res.data.session;
        setSession(fetched);

        if (fetched.status === 'Completed' && fetched.reportCard) {
          setReportCard(fetched.reportCard);
          return;
        }

        const qs = fetched.questions || [];
        const firstUnansweredIndex = qs.findIndex((q) => !q.evaluation && !q.ai_evaluation && !q.userAnswer && !q.user_answer);
        if (firstUnansweredIndex !== -1) {
          setCurrentQIndex(firstUnansweredIndex);
          setCurrentEvaluation(null);
          setUserAnswer('');
        } else if (qs.length > 0) {
          const lastIdx = qs.length - 1;
          setCurrentQIndex(lastIdx);
          setUserAnswer(qs[lastIdx]?.userAnswer || qs[lastIdx]?.user_answer || '');
          setCurrentEvaluation(qs[lastIdx]?.evaluation || qs[lastIdx]?.ai_evaluation || null);
        }
      }
    } catch (err) {
      console.error('Failed to load interview session:', err);
      if (!session) {
        setError(err.response?.data?.message || 'Failed to load interview session.');
      }
    } finally {
      setLoading(false);
    }
  };

  const questions = session?.questions || [];
  const currentQ = questions[currentQIndex];
  const isCodingQuestion =
    currentQ &&
    (String(currentQ.questionType || '').toLowerCase() === 'coding' || Boolean(currentQ.codingProblem));

  const handleLoadStarterCode = () => {
    if (currentQ?.codingProblem?.starterCode) {
      setUserAnswer(currentQ.codingProblem.starterCode);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!userAnswer.trim() || !currentQ) return;
    setEvaluating(true);
    setError(null);

    try {
      const res = await api.post(`/interview/${sessionId}/answer`, {
        questionId: currentQ.id || currentQ.question_id,
        questionText: currentQ.questionText || currentQ.question,
        userAnswer: userAnswer.trim(),
        role: session?.role || session?.targetRole,
        technology: session?.technology,
        experienceLevel: session?.experienceLevel,
        questionType: currentQ.questionType,
        expectedKeyPoints: currentQ.expectedKeyPoints || currentQ.expected_answer_points,
        codingProblem: currentQ.codingProblem
      });

      if (res.data.success && res.data.evaluation) {
        setCurrentEvaluation(res.data.evaluation);
        setSession((prev) => {
          if (!prev) return prev;
          const updatedQs = [...(prev.questions || [])];
          if (updatedQs[currentQIndex]) {
            updatedQs[currentQIndex] = {
              ...updatedQs[currentQIndex],
              userAnswer: userAnswer.trim(),
              user_answer: userAnswer.trim(),
              evaluation: res.data.evaluation,
              ai_evaluation: res.data.evaluation,
              score: res.data.evaluation.score,
              attemptCount: res.data.attemptCount || (updatedQs[currentQIndex].attemptCount || 0) + 1
            };
          }
          return { ...prev, questions: updatedQs };
        });
      } else {
        setError(res.data.message || 'Evaluation returned no result.');
      }
    } catch (err) {
      console.error('Error submitting answer:', err);
      setError(err.response?.data?.message || 'Failed to evaluate answer. Please retry.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleRetryAnswer = () => {
    setCurrentEvaluation(null);
    setError(null);
  };

  const handleNextQuestion = () => {
    setError(null);
    if (currentQIndex + 1 < questions.length) {
      const nextIdx = currentQIndex + 1;
      const nextQ = questions[nextIdx];
      setCurrentQIndex(nextIdx);
      setUserAnswer(nextQ?.userAnswer || nextQ?.user_answer || '');
      setCurrentEvaluation(nextQ?.evaluation || nextQ?.ai_evaluation || null);
    } else {
      finishInterview();
    }
  };

  const finishInterview = async () => {
    setFinishing(true);
    setError(null);
    try {
      const res = await api.post(`/interview/${sessionId}/finish`);
      if (res.data.success && res.data.reportCard) {
        setReportCard(res.data.reportCard);
        setSession((prev) => (prev ? { ...prev, status: 'Completed', reportCard: res.data.reportCard } : prev));
      } else {
        setError(res.data.message || 'Could not finalize interview report.');
      }
    } catch (err) {
      console.error('Failed to finish interview:', err);
      setError(err.response?.data?.message || 'Failed to generate final interview report. Please retry.');
    } finally {
      setFinishing(false);
    }
  };

  if (loading && !session && !reportCard) {
    return (
      <div className="glass-card p-12 rounded-2xl border border-slate-200 dark:border-white/10 text-center space-y-4 max-w-xl mx-auto my-12">
        <Loader2 className="w-10 h-10 text-powder-blue animate-spin mx-auto" />
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">Loading Interview Room...</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">Fetching session questions, coding problems, and candidate context.</p>
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="glass-card p-8 rounded-2xl border border-red-500/20 text-center space-y-4 max-w-xl mx-auto my-12">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">Interview Session Error</h3>
        <p className="text-xs text-red-500 font-medium">{error}</p>
        <div className="flex items-center justify-center gap-3">
          <button onClick={fetchSessionDetails} className="btn-secondary text-xs px-5 py-2.5 font-bold uppercase">
            Retry
          </button>
          <button onClick={() => navigate('/interview')} className="btn-primary text-xs px-6 py-2.5 font-bold uppercase">
            Back to Interview Prep
          </button>
        </div>
      </div>
    );
  }

  const answeredCount = questions.filter((q) => q.score !== null && q.score !== undefined).length;
  const progressPct = questions.length > 0 ? Math.round(((currentQIndex + 1) / questions.length) * 100) : 0;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/interview')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-powder-blue transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Interview Studio</span>
        </button>

        {session && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-soft-lavender dark:bg-slate-800 text-slate-800 dark:text-slate-200">
              {session.role || session.targetRole}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-powder-blue/15 text-slate-800 dark:text-powder-blue border border-powder-blue/30">
              {session.experienceLevel || 'Fresher'}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-warm-peach/20 text-amber-900 dark:text-warm-peach border border-warm-peach/30">
              {session.interviewType}
            </span>
          </div>
        )}
      </div>

      {/* FINAL REPORT CARD */}
      {reportCard ? (
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-white/10 space-y-6">
          <div className="text-center space-y-3">
            <div className="w-14 h-14 bg-gradient-to-tr from-powder-blue to-warm-peach text-slate-950 flex items-center justify-center mx-auto rounded-2xl font-bold shadow-lg shadow-powder-blue/20">
              <Award className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
              FINAL INTERVIEW REPORT
            </h2>
            {reportCard.readinessAssessment && (
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-powder-blue/20 border border-powder-blue/40 text-xs font-extrabold text-slate-900 dark:text-powder-blue">
                <Target className="w-3.5 h-3.5" />
                <span>Readiness: {reportCard.readinessAssessment.level}</span>
              </div>
            )}
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
              {reportCard.readinessAssessment?.summary || reportCard.summaryFeedback}
            </p>
          </div>

          {/* 5 Score Dimensions */}
          <div className={`grid grid-cols-2 ${reportCard.projectScore !== null && reportCard.projectScore !== undefined ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-3`}>
            <div className="glass-panel p-4 rounded-xl text-center border border-powder-blue/30">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Score</span>
              <div className="text-3xl font-black text-powder-blue mt-1">{reportCard.overallScore}/10</div>
            </div>
            <div className="glass-panel p-4 rounded-xl text-center border border-slate-200 dark:border-white/10">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Technical Knowledge</span>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{reportCard.technicalScore}/10</div>
            </div>
            <div className="glass-panel p-4 rounded-xl text-center border border-slate-200 dark:border-white/10">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Communication</span>
              <div className="text-2xl font-black text-warm-peach mt-1">{reportCard.communicationScore}/10</div>
            </div>
            <div className="glass-panel p-4 rounded-xl text-center border border-slate-200 dark:border-white/10">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Problem Solving</span>
              <div className="text-2xl font-black text-powder-blue mt-1">{reportCard.problemSolvingScore ?? reportCard.overallScore}/10</div>
            </div>
            {reportCard.projectScore !== null && reportCard.projectScore !== undefined && (
              <div className="glass-panel p-4 rounded-xl text-center border border-slate-200 dark:border-white/10 col-span-2 sm:col-span-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Project Explanation</span>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{reportCard.projectScore}/10</div>
              </div>
            )}
          </div>

          {/* Strong & Weak Areas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="glass-panel p-4 rounded-xl border border-emerald-500/20 space-y-2">
              <h4 className="text-xs font-extrabold uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Strong Areas
              </h4>
              {reportCard.strongAreas?.length > 0 ? (
                <ul className="space-y-1.5 pl-4 list-disc text-xs text-slate-700 dark:text-slate-200">
                  {reportCard.strongAreas.map((area, idx) => (
                    <li key={idx}>{area}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">Keep practicing to demonstrate strong domain consistency.</p>
              )}
            </div>

            <div className="glass-panel p-4 rounded-xl border border-warm-peach/30 space-y-2">
              <h4 className="text-xs font-extrabold uppercase text-amber-800 dark:text-warm-peach flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" /> Weak Areas
              </h4>
              {reportCard.weakAreas?.length > 0 ? (
                <ul className="space-y-1.5 pl-4 list-disc text-xs text-slate-700 dark:text-slate-200">
                  {reportCard.weakAreas.map((area, idx) => (
                    <li key={idx}>{area}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">No major weak areas flagged in this session.</p>
              )}
            </div>
          </div>

          {/* Questions Answered Incorrectly / Needs Review */}
          {Array.isArray(reportCard.incorrectQuestions) && reportCard.incorrectQuestions.length > 0 && (
            <div className="glass-panel p-5 rounded-xl border border-red-500/20 space-y-3">
              <h4 className="text-xs font-black uppercase text-red-600 dark:text-red-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> Questions Requiring Review ({reportCard.incorrectQuestions.length})
              </h4>
              <div className="space-y-3">
                {reportCard.incorrectQuestions.map((iq, idx) => (
                  <div key={iq.questionId || idx} className="p-3.5 rounded-xl bg-white/75 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        Q{iq.questionOrder}: {iq.questionText}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-300 font-black text-[11px] shrink-0">
                        {iq.score}/10
                      </span>
                    </div>
                    {Array.isArray(iq.missingPoints) && iq.missingPoints.length > 0 && (
                      <div className="text-[11px] text-amber-800 dark:text-warm-peach">
                        <strong>Missing:</strong> {iq.missingPoints.join(' • ')}
                      </div>
                    )}
                    {iq.improvedSampleAnswer && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-soft-lavender/40 dark:bg-slate-800/70 p-2.5 rounded-lg">
                        <strong>Sample Answer:</strong> {iq.improvedSampleAnswer}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Personalized Improvement Plan */}
          {Array.isArray(reportCard.improvementPlan) && reportCard.improvementPlan.length > 0 && (
            <div className="glass-panel p-5 rounded-xl border border-powder-blue/30 space-y-3">
              <h4 className="text-xs font-black uppercase text-powder-blue flex items-center gap-2">
                <BookOpen className="w-4 h-4" /> Personalized Improvement Plan
              </h4>
              <div className="space-y-2">
                {reportCard.improvementPlan.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-3 p-3 rounded-xl bg-white/65 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 text-xs">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-powder-blue/20 text-slate-900 dark:text-powder-blue shrink-0 mt-0.5">
                      {step.priority || 'Medium'}
                    </span>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{step.area}</div>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">{step.action}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Expandable Full Session Q&A Review */}
          {questions.length > 0 && (
            <div className="border-t border-slate-200 dark:border-white/10 pt-4 space-y-3">
              <button
                type="button"
                onClick={() => setShowFullReview((v) => !v)}
                className="w-full flex items-center justify-between p-3.5 rounded-xl glass-panel border border-slate-200 dark:border-white/10 text-xs font-extrabold text-slate-800 dark:text-white"
              >
                <span>Full Question-by-Question Transcript & Feedback ({questions.length} Questions)</span>
                {showFullReview ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showFullReview && (
                <div className="space-y-3">
                  {questions.map((q, idx) => (
                    <div key={q.id || idx} className="p-4 rounded-xl glass-panel border border-slate-200 dark:border-white/10 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          Q{idx + 1} ({q.questionType}): {q.questionText || q.question}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-powder-blue/20 text-slate-900 dark:text-powder-blue font-black shrink-0">
                          {q.score !== null && q.score !== undefined ? `${q.score}/10` : 'Unanswered'}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 font-mono whitespace-pre-wrap text-[11px]">
                        <strong className="font-sans">Your Answer:</strong> {q.userAnswer || q.user_answer || '(Not answered)'}
                      </div>
                      {q.evaluation?.constructiveFeedback && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          <strong>Feedback:</strong> {q.evaluation.constructiveFeedback}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-center pt-2">
            <button onClick={() => navigate('/interview')} className="btn-primary text-xs px-6 py-3 font-bold uppercase tracking-wider">
              START NEW INTERVIEW SESSION
            </button>
          </div>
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
        /* INTERACTIVE Q&A / CODING ROOM */
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-white/10 space-y-6">
          {/* Progress Header */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>QUESTION {currentQIndex + 1} OF {questions.length} ({answeredCount} EVALUATED)</span>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 bg-powder-blue/15 text-slate-900 dark:text-powder-blue border border-powder-blue/30 rounded-lg">
                  {currentQ?.questionType || 'Technical'}
                </span>
                <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 rounded-lg">
                  {currentQ?.difficulty || session?.difficulty || 'Medium'}
                </span>
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-powder-blue to-warm-peach transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              {questions.map((q, idx) => {
                const isDone = q.score !== null && q.score !== undefined;
                const isCurrent = idx === currentQIndex;
                return (
                  <button
                    key={q.id || idx}
                    type="button"
                    onClick={() => {
                      setCurrentQIndex(idx);
                      setUserAnswer(q.userAnswer || q.user_answer || '');
                      setCurrentEvaluation(q.evaluation || q.ai_evaluation || null);
                      setError(null);
                    }}
                    className={`w-7 h-7 rounded-lg text-[11px] font-black border transition ${
                      isCurrent
                        ? 'bg-powder-blue text-slate-950 border-powder-blue shadow-sm'
                        : isDone
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : 'bg-white/60 dark:bg-slate-900/50 text-slate-500 border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Question / Coding Problem Box */}
          <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-900 via-[#141c2e] to-slate-950 text-white border border-powder-blue/25 space-y-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-powder-blue">
                {isCodingQuestion ? <Code2 className="w-4 h-4 text-warm-peach" /> : <Bot className="w-4 h-4 text-warm-peach" />}
                <span>{isCodingQuestion ? 'Coding Problem Specification' : 'AI Interviewer'}</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {currentQ?.projectRef && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 bg-warm-peach/20 text-warm-peach rounded border border-warm-peach/30">
                    <FolderGit2 className="w-3 h-3" />
                    <span>{currentQ.projectRef}</span>
                  </span>
                )}
                {currentQ?.category && (
                  <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 bg-white/10 text-slate-300 rounded">
                    {currentQ.category}
                  </span>
                )}
              </div>
            </div>

            {isCodingQuestion && currentQ?.codingProblem ? (
              <div className="space-y-4">
                <h3 className="text-base font-extrabold text-white">{currentQ.codingProblem.title}</h3>
                <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {currentQ.codingProblem.description || currentQ.questionText}
                </p>

                {Array.isArray(currentQ.codingProblem.inputExamples) && currentQ.codingProblem.inputExamples.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-powder-blue">Input / Output Examples</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {currentQ.codingProblem.inputExamples.map((ex, idx) => (
                        <div key={idx} className="p-3 rounded-xl bg-black/40 border border-white/10 font-mono text-[11px] space-y-1">
                          <div><span className="text-slate-400">Input:</span> <span className="text-emerald-300">{ex.input}</span></div>
                          <div><span className="text-slate-400">Output:</span> <span className="text-powder-blue">{ex.output}</span></div>
                          {ex.explanation && (
                            <div className="font-sans text-[10px] text-slate-400">{ex.explanation}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {Array.isArray(currentQ.codingProblem.constraints) && currentQ.codingProblem.constraints.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-warm-peach">Constraints</div>
                    <ul className="list-disc list-inside text-[11px] font-mono text-slate-300 space-y-0.5">
                      {currentQ.codingProblem.constraints.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-warm-peach" />
                  <span>AI Static Code Review Mode: Submitted code is reviewed statically for correctness, edge cases, and Big-O complexity (no live sandbox code execution).</span>
                </div>
              </div>
            ) : (
              <p className="text-base font-bold text-white leading-relaxed">
                "{currentQ?.question || currentQ?.questionText}"
              </p>
            )}
          </div>

          {error && (
            <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-600 dark:text-red-300 font-medium flex items-center justify-between gap-2">
              <span>{error}</span>
            </div>
          )}

          {/* Answer Input OR Evaluation Feedback */}
          {!currentEvaluation ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    {isCodingQuestion
                      ? `Your Code Solution (${currentQ?.codingProblem?.language || session?.technology || 'Code'}) & Brief Approach`
                      : 'Your Answer / Explanation'}
                  </label>
                  {isCodingQuestion && currentQ?.codingProblem?.starterCode && (
                    <button
                      type="button"
                      onClick={handleLoadStarterCode}
                      className="text-[11px] font-bold text-powder-blue hover:underline"
                    >
                      Insert Starter Template
                    </button>
                  )}
                </div>
                <textarea
                  rows={isCodingQuestion ? 10 : 6}
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder={
                    isCodingQuestion
                      ? 'Write your code solution here and briefly mention your approach and complexity...'
                      : 'Structure your answer clearly: core concept, practical steps/example, edge cases, and tradeoffs...'
                  }
                  className={`input-field text-xs leading-relaxed ${isCodingQuestion ? 'font-mono' : 'font-medium'} resize-y`}
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={handleSubmitAnswer}
                  disabled={evaluating || !userAnswer.trim()}
                  className="btn-primary flex-1 py-3 text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2"
                >
                  {evaluating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isCodingQuestion ? 'AI REVIEWING CODE...' : 'AI EVALUATING ANSWER...'}</span>
                    </>
                  ) : (
                    <>
                      <span>{isCodingQuestion ? 'SUBMIT FOR AI CODE REVIEW' : 'SUBMIT ANSWER FOR SCORING'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {answeredCount > 0 && (
                  <button
                    type="button"
                    onClick={finishInterview}
                    disabled={finishing || evaluating}
                    className="btn-secondary px-5 py-3 text-xs font-bold uppercase tracking-wider"
                  >
                    {finishing ? 'Generating Report...' : 'Finish & View Report'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-1">
              <div className="glass-panel p-5 rounded-xl border border-slate-200 dark:border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
                  <div>
                    <span className="text-xs font-black uppercase text-slate-500">AI EVALUATION FEEDBACK</span>
                    {currentQ?.attemptCount > 1 && (
                      <span className="ml-2 px-2 py-0.5 rounded-full bg-soft-lavender dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        Attempt #{currentQ.attemptCount}
                      </span>
                    )}
                  </div>
                  <span className="text-xl font-black text-powder-blue">
                    SCORE: {currentEvaluation.score}/10
                  </span>
                </div>

                {/* Coding Static Review Banner & Complexity */}
                {currentEvaluation.executionMode === 'ai_static_review' && (
                  <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-900/5 dark:bg-slate-900/70 border border-powder-blue/25">
                    {currentEvaluation.executionNotice && (
                      <p className="text-[11px] font-semibold text-amber-800 dark:text-warm-peach">
                        {currentEvaluation.executionNotice}
                      </p>
                    )}
                    {currentEvaluation.codeReviewSummary && (
                      <p className="text-xs text-slate-700 dark:text-slate-200">{currentEvaluation.codeReviewSummary}</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {renderComplexityBadge('Time Complexity', currentEvaluation.timeComplexity)}
                      {renderComplexityBadge('Space Complexity', currentEvaluation.spaceComplexity)}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-1.5">
                    <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-400 tracking-wider">
                      What Was Correct
                    </span>
                    {(currentEvaluation.correctPoints || currentEvaluation.strengths)?.length > 0 ? (
                      <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1">
                        {(currentEvaluation.correctPoints || currentEvaluation.strengths).map((str, idx) => (
                          <li key={idx}>{str}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">Limited accurate points captured in this attempt.</p>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-warm-peach/10 border border-warm-peach/30 space-y-1.5">
                    <span className="text-[10px] font-black uppercase text-amber-800 dark:text-warm-peach tracking-wider">
                      What Was Missing / Gaps
                    </span>
                    {(currentEvaluation.missingPoints || currentEvaluation.weaknesses)?.length > 0 ? (
                      <ul className="list-disc list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1">
                        {(currentEvaluation.missingPoints || currentEvaluation.weaknesses).map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">No major gaps missed in this response.</p>
                    )}
                  </div>
                </div>

                {(currentEvaluation.constructiveFeedback || currentEvaluation.improvement_feedback) && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-black uppercase text-powder-blue tracking-wider">
                      Constructive Feedback
                    </span>
                    <p className="text-xs text-slate-700 dark:text-slate-200 font-medium leading-relaxed">
                      {currentEvaluation.constructiveFeedback || currentEvaluation.improvement_feedback}
                    </p>
                  </div>
                )}

                {(currentEvaluation.improvedSampleAnswer || currentEvaluation.ideal_answer) && (
                  <div className="space-y-1 text-xs">
                    <p className="font-black text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider">
                      Improved Sample Answer
                    </p>
                    <div className="p-3.5 bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 rounded-xl font-medium leading-relaxed whitespace-pre-wrap">
                      {currentEvaluation.improvedSampleAnswer || currentEvaluation.ideal_answer}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={handleRetryAnswer}
                  className="btn-secondary px-5 py-3 text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retry This Answer</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextQuestion}
                  disabled={finishing}
                  className="btn-primary flex-1 py-3 text-xs uppercase tracking-wider font-bold flex items-center justify-center gap-2"
                >
                  {finishing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>GENERATING FINAL REPORT...</span>
                    </>
                  ) : currentQIndex + 1 < questions.length ? (
                    <>
                      <span>NEXT QUESTION</span>
                      <ChevronRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      <span>COMPLETE & VIEW FINAL REPORT</span>
                      <Award className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
