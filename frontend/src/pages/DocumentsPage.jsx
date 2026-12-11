import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  Loader2,
  MessageSquareText,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { documentsApi } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt'];
const MAX_SIZE_BYTES = 10 * 1024 * 1024;

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [subject, setSubject] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const fileInputRef = useRef(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await documentsApi.list();
      setDocuments(data.documents || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load uploaded documents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const validateAndSelectFile = (file) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!validExt) {
      toast.error('Only PDF, DOCX, and TXT files are supported.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      toast.error('File size must be 10MB or less.');
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Please choose a PDF, DOCX, or TXT file first.');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('subject', subject.trim() || 'General');

    setUploading(true);
    setUploadProgress(0);
    try {
      await documentsApi.upload(formData, (evt) => {
        if (evt.total) {
          setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      });
      toast.success('Document uploaded, chunked, and indexed!');
      setSelectedFile(null);
      setSubject('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      loadDocuments();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Document upload failed');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handlePreview = async (docId) => {
    setPreviewLoading(true);
    try {
      const { data } = await documentsApi.get(docId);
      setPreviewDoc(data.document);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load document text');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDelete = async (docId) => {
    try {
      await documentsApi.remove(docId);
      toast.success('Document deleted');
      if (previewDoc?._id === docId) setPreviewDoc(null);
      loadDocuments();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete document');
    }
  };

  const renderStatusBadge = (status) => {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          Indexed
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
          <XCircle className="h-3 w-3" />
          Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
        <Loader2 className="h-3 w-3 animate-spin" />
        Processing
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <form onSubmit={handleUpload} className="card p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Upload Study Material</h2>
          <p className="text-sm text-slate-500">
            Supported formats: PDF, DOCX, and TXT (max 10MB). Documents are automatically extracted,
            split into chunks, and embedded for RAG search.
          </p>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            validateAndSelectFile(e.dataTransfer.files?.[0]);
          }}
          className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-6 text-center transition hover:border-indigo-300"
        >
          <FileUp className="mx-auto h-8 w-8 text-indigo-500" />
          <p className="mt-2 text-sm font-medium text-slate-800">
            {selectedFile ? selectedFile.name : 'Drag & drop a study document here, or browse'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {selectedFile ? `${formatBytes(selectedFile.size)} selected` : 'PDF, DOCX, or TXT up to 10MB'}
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={(e) => validateAndSelectFile(e.target.files?.[0])}
            className="hidden"
            id="doc-file-input"
          />
          <label htmlFor="doc-file-input" className="btn-secondary mt-4 cursor-pointer">
            Choose File
          </label>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="doc-subject" className="block text-sm font-medium text-slate-700 mb-1">
              Subject
            </label>
            <input
              id="doc-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Machine Learning, Biology, History"
              className="input-field"
            />
          </div>

          <button type="submit" disabled={uploading || !selectedFile} className="btn-primary shrink-0">
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {uploadProgress < 100 ? `Uploading ${uploadProgress}%...` : 'Indexing embeddings...'}
              </>
            ) : (
              <>
                <FileUp className="h-4 w-4" />
                Upload & Index
              </>
            )}
          </button>
        </div>
      </form>

      {/* Documents List */}
      {loading ? (
        <LoadingSpinner label="Loading uploaded documents..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDocuments} />
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No study documents uploaded yet"
          description="Upload lecture slides, textbook chapters, or notes in PDF, DOCX, or TXT format to unlock AI Chat and Quiz Generation."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {documents.map((doc) => (
            <div key={doc._id} className="card p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 font-semibold text-xs uppercase">
                    {doc.fileType}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-slate-900">{doc.fileName}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{doc.subject || 'General'}</span>
                      <span>•</span>
                      <span>{formatBytes(doc.fileSize)}</span>
                      <span>•</span>
                      <span>{doc.chunkCount || 0} chunks</span>
                    </div>
                  </div>
                </div>
                {renderStatusBadge(doc.processingStatus)}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2">
                  <Link
                    to={`/chat?documentId=${doc._id}`}
                    className="btn-secondary py-1.5 px-2.5 text-xs"
                  >
                    <MessageSquareText className="h-3.5 w-3.5" />
                    Ask AI
                  </Link>
                  <Link
                    to={`/quiz/generate?documentId=${doc._id}`}
                    className="btn-secondary py-1.5 px-2.5 text-xs"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Quiz
                  </Link>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handlePreview(doc._id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title="View extracted text"
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc._id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete document"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      {previewLoading || previewDoc ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="card w-full max-w-2xl p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900 truncate">
                {previewDoc?.fileName || 'Loading document...'}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex-1 overflow-y-auto text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
              {previewLoading ? (
                <LoadingSpinner label="Loading extracted text..." />
              ) : (
                previewDoc?.extractedText || 'No extracted text available.'
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

