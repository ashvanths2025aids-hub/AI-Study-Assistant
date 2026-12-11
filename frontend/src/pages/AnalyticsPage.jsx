import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, BarChart3, CheckCircle2, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyticsApi } from '../services/api';
import StatCard from '../components/StatCard';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';

export default function AnalyticsPage() {
  const [performance, setPerformance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await analyticsApi.performance();
      setPerformance(data.performance);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load performance analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading) {
    return <LoadingSpinner label="Loading performance analytics..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadAnalytics} />;
  }

  if (!performance || performance.totalAttempts === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="No quiz attempts recorded yet"
        description="Generate and complete a quiz from your study materials to unlock subject breakdowns and progress charts."
        action={
          <Link to="/quiz/generate" className="btn-primary">
            Generate a Quiz
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Quizzes Completed"
          value={performance.totalAttempts}
          icon={CheckCircle2}
          accent="indigo"
        />
        <StatCard
          title="Average Percentage"
          value={`${performance.averagePercentage}%`}
          icon={TrendingUp}
          accent="emerald"
        />
        <StatCard
          title="Highest Score"
          value={`${performance.highestScore}%`}
          icon={Award}
          accent="amber"
        />
        <StatCard
          title="Lowest Score"
          value={`${performance.lowestScore}%`}
          icon={BarChart3}
          accent="violet"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900">Progress Over Time</h3>
          <p className="text-xs text-slate-500 mb-4">Score percentage across sequential attempts</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={performance.progressTimeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="attempt" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="percentage"
                  name="Score (%)"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#4f46e5' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-900">Subject-Wise Performance</h3>
          <p className="text-xs text-slate-500 mb-4">Average and best score per subject</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={performance.subjectPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="subject" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="averagePercentage" name="Average (%)" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="bestScore" name="Best (%)" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Quiz History Table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Quiz Attempt History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-100">
              <tr>
                <th className="px-5 py-3 font-medium">Quiz</th>
                <th className="px-5 py-3 font-medium">Subject</th>
                <th className="px-5 py-3 font-medium">Difficulty</th>
                <th className="px-5 py-3 font-medium">Score</th>
                <th className="px-5 py-3 font-medium">Percentage</th>
                <th className="px-5 py-3 font-medium">Completed</th>
                <th className="px-5 py-3 font-medium text-right">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {performance.quizHistory.map((item) => (
                <tr key={item._id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-medium text-slate-900">{item.title}</td>
                  <td className="px-5 py-3 text-slate-600">{item.subject}</td>
                  <td className="px-5 py-3">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {item.difficulty}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    {item.score}/{item.totalQuestions}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`font-semibold ${
                        item.percentage >= 60 ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {item.percentage}%
                    </span>
                  </td>
                  <td className="px-5 py-3 text-slate-500">
                    {new Date(item.completedAt).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link
                      to={`/quiz/results/${item._id}`}
                      className="text-xs font-medium text-indigo-600 hover:underline"
                    >
                      View Review
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

