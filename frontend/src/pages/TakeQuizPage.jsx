import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { quizApi } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorState from '../components/ErrorState';

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

export default function TakeQuizPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadQuiz = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await quizApi.get(id);
      setQuiz(data.quiz);
      setAnswers({});
      setCurrentIdx(0);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load quiz.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadQuiz();
  }, [loadQuiz]);

  if (loading) {
    return <LoadingSpinner label="Loading quiz questions..." />;
  }

  if (error || !quiz) {
    return <ErrorState message={error || 'Quiz not found.'} onRetry={loadQuiz} />;
  }

  const questions = quiz.questions || [];
  const currentQuestion = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const progressPercent = questions.length
    ? Math.round((answeredCount / questions.length) * 100)
    : 0;

  const handleSelectOption = (optionIdx) => {
    setAnswers((prev) => ({
      ...prev,
      [currentIdx]: optionIdx,
    }));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const formattedAnswers = questions.map((_, idx) => ({
        questionIndex: idx,
        selectedOption: answers[idx] ?? -1,
      }));
      const { data } = await quizApi.submit(quiz._id, formattedAnswers);
      toast.success(`Quiz submitted! Score: ${data.attempt.percentage}%`);
      navigate(`/quiz/results/${data.attempt._id}`, {
        state: { resultData: data },
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit quiz');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              to="/quiz/generate"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Quizzes
            </Link>
            <h2 className="text-lg font-bold text-slate-900">{quiz.title}</h2>
            <p className="text-xs text-slate-500">
              {quiz.subject} • {quiz.difficulty} • {questions.length} Questions
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500">
              Answered {answeredCount} of {questions.length}
            </p>
            <div className="mt-1.5 h-2 w-36 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Question Navigator */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {questions.map((_, idx) => {
            const isAnswered = answers[idx] !== undefined;
            const isCurrent = idx === currentIdx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                className={`h-8 w-8 rounded-lg text-xs font-semibold transition ${
                  isCurrent
                    ? 'bg-indigo-600 text-white'
                    : isAnswered
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Question Card */}
      {currentQuestion ? (
        <div className="card p-6 space-y-5">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Question {currentIdx + 1} of {questions.length}
            </span>
            <h3 className="mt-2 text-base sm:text-lg font-semibold text-slate-900 leading-snug">
              {currentQuestion.question}
            </h3>
          </div>

          <div className="space-y-2.5">
            {currentQuestion.options.map((opt, optIdx) => {
              const selected = answers[currentIdx] === optIdx;
              return (
                <button
                  key={optIdx}
                  type="button"
                  onClick={() => handleSelectOption(optIdx)}
                  className={`w-full flex items-center gap-3 rounded-xl border p-4 text-left text-sm transition ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 font-medium shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                      selected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {OPTION_LABELS[optIdx]}
                  </span>
                  <span className="flex-1">{opt}</span>
                  {selected ? <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0" /> : null}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="btn-secondary"
            >
              <ArrowLeft className="h-4 w-4" />
              Previous
            </button>

            <div className="flex items-center gap-2.5">
              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="btn-secondary"
                >
                  Next
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : null}

              <button
                type="button"
                disabled={submitting || answeredCount === 0}
                onClick={handleSubmit}
                className="btn-primary"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Grading...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Submit Quiz
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

