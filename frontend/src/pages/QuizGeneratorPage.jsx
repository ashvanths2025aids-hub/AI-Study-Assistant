import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  Play,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { documentsApi, quizApi } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';

const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

export default function QuizGeneratorPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialDocId = searchParams.get('documentId') || '';

  const [documents, setDocuments] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    documentId: initialDocId,
    subject: '',
    difficulty: 'Medium',
    numQuestions: 5,
    title: '',
  });
  const [generating, setGenerating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [docsRes, quizRes] = await Promise.all([
        documentsApi.list(),
        quizApi.list(),
      ]);
      const readyDocs = (docsRes.data.documents || []).filter(
        (d) => d.processingStatus === 'completed'
      );
      setDocuments(readyDocs);
      setQuizzes(quizRes.data.quizzes || []);

      if (readyDocs.length > 0) {
        const chosen =
          readyDocs.find((d) => d._id === initialDocId) || readyDocs[0];
        setForm((prev) => ({
          ...prev,
          documentId: prev.documentId || chosen._id,
          subject: prev.subject || chosen.subject || 'General',
        }));
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load quiz generator.');
    } finally {
      setLoading(false);
    }
  }, [initialDocId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDocumentChange = (docId) => {
    const doc = documents.find((d) => d._id === docId);
    setForm((prev) => ({
      ...prev,
      documentId: docId,
      subject: doc?.subject || prev.subject || 'General',
    }));
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!form.documentId) {
      toast.error('Please upload and select a study document first.');
      return;
    }

    setGenerating(true);
    try {
      const { data } = await quizApi.generate({
        documentId: form.documentId,
        subject: form.subject.trim() || 'General',
        difficulty: form.difficulty,
        numQuestions: Number(form.numQuestions),
        title: form.title.trim() || undefined,
      });
      toast.success('AI Quiz generated!');
      navigate(`/quiz/${data.quiz._id}/take`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate quiz');
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading quiz generator..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadData} />;
  }

  return (
    <div className="space-y-8">
      {documents.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No indexed study documents yet"
          description="Upload a PDF, DOCX, or TXT document first so Gemini can generate tailored multiple-choice quizzes from your materials."
          action={
            <Link to="/documents" className="btn-primary">
              Upload Study Material
            </Link>
          }
        />
      ) : (
        <form onSubmit={handleGenerate} className="card p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Generate a New AI Quiz</h2>
            <p className="text-sm text-slate-500">
              Select a study document, subject, difficulty level, and question count.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Study Document
              </label>
              <select
                value={form.documentId}
                onChange={(e) => handleDocumentChange(e.target.value)}
                required
                className="input-field"
              >
                {documents.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    {doc.fileName} ({doc.subject || 'General'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Subject
              </label>
              <input
                type="text"
                required
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="e.g., Data Structures"
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Difficulty
              </label>
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTIES.map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setForm({ ...form, difficulty: level })}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      form.difficulty === level
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Number of Questions (1–20)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={form.numQuestions}
                onChange={(e) => setForm({ ...form, numQuestions: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Custom Quiz Title <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Midterm Practice Set 1"
              className="input-field"
            />
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={generating} className="btn-primary">
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating questions with Gemini...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate & Start Quiz
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Existing Quizzes */}
      <div className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Your Generated Quizzes</h3>
        {quizzes.length === 0 ? (
          <div className="card p-6 text-center text-sm text-slate-500">
            No quizzes generated yet. Use the form above to generate your first AI quiz.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {quizzes.map((quiz) => (
              <div key={quiz._id} className="card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                      {quiz.subject}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {quiz.difficulty}
                    </span>
                  </div>
                  <h4 className="mt-3 text-sm font-semibold text-slate-900">{quiz.title}</h4>
                  <p className="mt-1 text-xs text-slate-500">
                    {quiz.questionCount || quiz.questions?.length || 0} MCQs • Source:{' '}
                    {quiz.documentName || 'Document'}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {new Date(quiz.createdAt).toLocaleDateString()}
                  </span>
                  <Link to={`/quiz/${quiz._id}/take`} className="btn-primary py-1.5 px-3 text-xs">
                    <Play className="h-3.5 w-3.5" />
                    Take Quiz
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

