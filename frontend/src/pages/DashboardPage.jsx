import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  FileText,
  FileUp,
  MessageSquareText,
  NotebookPen,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { analyticsApi } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import StatCard from '../components/StatCard';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorState from '../components/ErrorState';

const ACTIVITY_ICONS = {
  note: NotebookPen,
  document: FileText,
  quiz: CheckCircle2,
  chat: MessageSquareText,
};

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await analyticsApi.dashboard();
      setStats(data.stats);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load dashboard statistics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return <LoadingSpinner label="Loading your study dashboard..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadDashboard} />;
  }

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Actions */}
      <div className="card p-5 sm:p-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Welcome back, {user?.name?.split(' ')[0] || 'Student'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {user?.studyGoal
              ? `Current focus: ${user.studyGoal}`
              : 'Organize your study materials, chat with your documents, and test your mastery.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link to="/notes" className="btn-secondary">
            <Plus className="h-4 w-4" />
            New Note
          </Link>
          <Link to="/documents" className="btn-secondary">
            <FileUp className="h-4 w-4" />
            Upload Doc
          </Link>
          <Link to="/chat" className="btn-secondary">
            <MessageSquareText className="h-4 w-4" />
            AI Chat
          </Link>
          <Link to="/quiz/generate" className="btn-primary">
            <Sparkles className="h-4 w-4" />
            Generate Quiz
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Study Notes"
          value={stats?.totalNotes ?? 0}
          subtitle="Organized summaries & tags"
          icon={NotebookPen}
          accent="indigo"
        />
        <StatCard
          title="Uploaded Documents"
          value={stats?.totalDocuments ?? 0}
          subtitle="Indexed for RAG search"
          icon={FileText}
          accent="violet"
        />
        <StatCard
          title="Quizzes Completed"
          value={stats?.totalQuizzesCompleted ?? 0}
          subtitle={`${stats?.totalQuizzesGenerated ?? 0} quizzes generated`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Average Score"
          value={`${stats?.averageQuizScore ?? 0}%`}
          subtitle="Across all quiz attempts"
          icon={Award}
          accent="amber"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Quiz Score Trend</h3>
              <p className="text-xs text-slate-500">Your recent quiz attempt percentages</p>
            </div>
            <Link to="/analytics" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              Full analytics →
            </Link>
          </div>
          {stats?.scoreTrend?.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.scoreTrend}>
                  <defs>
                    <linearGradient id="scoreGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="percentage"
                    name="Score (%)"
                    stroke="#4f46e5"
                    strokeWidth={2}
                    fill="url(#scoreGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500">
              Complete a quiz to see your score trend chart.
            </div>
          )}
        </div>

        <div className="card p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Subject Performance</h3>
            <p className="text-xs text-slate-500">Average quiz score by subject</p>
          </div>
          {stats?.subjectBreakdown?.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.subjectBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="subject" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="averageScore" name="Avg Score (%)" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-500">
              Subject scores appear once you finish quizzes.
            </div>
          )}
        </div>
      </div>

      {/* Recent Activities */}
      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Recent Study Activity</h3>
            <p className="text-xs text-slate-500">Latest notes, uploads, chats, and quiz completions</p>
          </div>
        </div>

        {stats?.recentActivities?.length > 0 ? (
          <ul className="divide-y divide-slate-100">
            {stats.recentActivities.map((activity) => {
              const Icon = ACTIVITY_ICONS[activity.type] || FileText;
              return (
                <li key={activity.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{activity.title}</p>
                      <p className="truncate text-xs text-slate-500">{activity.subtitle}</p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {new Date(activity.timestamp).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-slate-500">
            No study activity yet. Start by creating a note or uploading a study document!
          </p>
        )}
      </div>
    </div>
  );
}

