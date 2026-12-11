import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Award,
  BarChart3,
  CheckCircle2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { quizApi } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorState from '../components/ErrorState';

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

export default function QuizResultsPage() {
  const { attemptId } = useParams();
  const location = useLocation();
  const initialState = location.state?.resultData || null;

  const [result, setResult] = useState(initialState);
  const [loading, setLoading] = useState(!initialState);
  const [error, setError] = useState('');

  const loadAttempt = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await quizApi.getAttempt(attemptId);
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load quiz results.');
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    if (!result && attemptId) {
      loadAttempt();
    }
  }, [result, attemptId, loadAttempt]);

  if (loading) {
    return <LoadingSpinner label="Loading quiz results..." />;
  }

  if (error || !result) {
    return <ErrorState message={error || 'Results not found.'} onRetry={loadAttempt} />;
  }

  const { attempt, quiz, review = [] } = result;
  const passed = attempt.percentage >= 60;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Summary Banner */}
      <div className="card p-6 sm:p-8 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${
              passed ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
            }`}
          >
            <Award className="h-7 w-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                {quiz?.subject || 'Study'}
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {quiz?.difficulty || 'Medium'}
              </span>
            </div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">
              {quiz?.title || 'Quiz Results'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              You scored <span className="font-semibold text-slate-900">{attempt.score}</span> out
              of <span className="font-semibold text-slate-900">{attempt.totalQuestions}</span>{' '}
              questions correctly.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-3">
          <div
            className={`text-3xl font-extrabold tracking-tight ${
              passed ? 'text-emerald-600' : 'text-amber-600'
            }`}
          >
            {attempt.percentage}%
          </div>
          <div className="flex flex-wrap gap-2">
            {quiz?._id ? (
              <Link to={`/quiz/${quiz._id}/take`} className="btn-secondary py-1.5 px-3 text-xs">
                <RotateCcw className="h-3.5 w-3.5" />
                Retake Quiz
              </Link>
            ) : null}
            <Link to="/analytics" className="btn-primary py-1.5 px-3 text-xs">
              <BarChart3 className="h-3.5 w-3.5" />
              View Analytics
            </Link>
          </div>
        </div>
      </div>

      {/* Question Review */}
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Answer Breakdown & Explanations</h3>
        {review.map((item) => (
          <div key={item.questionIndex} className="card p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h4 className="text-sm sm:text-base font-semibold text-slate-900">
                <span className="text-slate-400 mr-2">Q{item.questionIndex + 1}.</span>
                {item.question}
              </h4>
              {item.isCorrect ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Correct
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                  <XCircle className="h-3.5 w-3.5" />
                  Incorrect
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {item.options.map((opt, optIdx) => {
                const isCorrectOpt = optIdx === item.correctAnswerIndex;
                const isSelectedOpt = optIdx === item.selectedOption;

                let style = 'border-slate-200 bg-white text-slate-700';
                if (isCorrectOpt) {
                  style = 'border-emerald-500 bg-emerald-50/70 text-emerald-900 font-medium';
                } else if (isSelectedOpt && !item.isCorrect) {
                  style = 'border-rose-400 bg-rose-50/70 text-rose-900';
                }

                return (
                  <div
                    key={optIdx}
                    className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm ${style}`}
                  >
                    <span className="text-xs font-bold">{OPTION_LABELS[optIdx]}.</span>
                    <span className="flex-1">{opt}</span>
                    {isCorrectOpt ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : isSelectedOpt ? (
                      <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                    ) : null}
                  </div>
                );
              })}
            </div>

            {item.explanation ? (
              <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-4 py-3 text-xs sm:text-sm text-slate-600">
                <span className="font-semibold text-slate-800">Explanation: </span>
                {item.explanation}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

