import React, { useState, useEffect } from 'react';
import {
  HelpCircle,
  Plus,
  Edit2,
  Trash2,
  Save,
  X,
  Folder,
  MessageCircle,
  CheckCircle2,
  Clock,
  Send,
} from 'lucide-react';
import { getAdminAuthHeaders } from '@/lib/utils';
import { useToast } from '@/context/ToastContext';

export default function AdminFAQsPage() {
  const { showToast, showAlert } = useToast();
  const [activeTab, setActiveTab] = useState('faqs'); // faqs | questions
  const [faqs, setFaqs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Product Customer Q&As State
  const [questions, setQuestions] = useState([]);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);
  const [questionStatusFilter, setQuestionStatusFilter] = useState('ALL'); // ALL | PENDING | ANSWERED
  const [answerDrafts, setAnswerDrafts] = useState({});
  const [savingQuestionId, setSavingQuestionId] = useState(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState(null);
  const [formData, setFormData] = useState({
    question: '',
    answer: '',
    category: 'Rituals & Usage',
    order: 1,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'questions') {
        setActiveTab('questions');
      }
    } catch {}
    loadFaqs();
    loadProductQuestions();
  }, []);

  const loadProductQuestions = async () => {
    setIsLoadingQuestions(true);
    try {
      const res = await fetch('/api/admin/questions', {
        headers: getAdminAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        const rows = data.questions || [];
        setQuestions(rows);
        const drafts = {};
        rows.forEach((q) => {
          drafts[q.id] = q.answer || '';
        });
        setAnswerDrafts(drafts);
      }
    } catch {
      showToast('Error loading product questions', 'error');
    } finally {
      setIsLoadingQuestions(false);
    }
  };

  const handleSaveQuestionAnswer = async (q) => {
    const answerText = (answerDrafts[q.id] || '').trim();
    if (!answerText) {
      showToast('Please write an answer before saving', 'error');
      return;
    }
    setSavingQuestionId(q.id);
    try {
      const res = await fetch(`/api/admin/questions/${q.id}/answer`, {
        method: 'PATCH',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          answer: answerText,
          answeredBy: 'VedaPavitra Seva Team',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setQuestions((prev) =>
          prev.map((item) => (item.id === q.id ? { ...item, ...data.question } : item))
        );
        showToast(`Answer saved for "${q.productTitle}"`, 'success');
      } else {
        showToast(data.detail || 'Could not save answer', 'error');
      }
    } catch {
      showToast('Network error saving answer', 'error');
    } finally {
      setSavingQuestionId(null);
    }
  };

  const handleDeleteQuestion = (q) => {
    showAlert({
      title: 'Delete Customer Question',
      message: `Remove question on "${q.productTitle || 'Product'}": "${q.question}"?`,
      confirmText: 'Delete',
      type: 'danger',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/admin/questions/${q.id}`, {
            method: 'DELETE',
            headers: getAdminAuthHeaders(),
          });
          if (res.ok) {
            setQuestions((prev) => prev.filter((item) => item.id !== q.id));
            showToast('Question removed', 'info');
          } else {
            showToast('Failed to delete question', 'error');
          }
        } catch {
          showToast('Network error deleting question', 'error');
        }
      },
    });
  };

  const loadFaqs = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/admin/faqs');
      if (res.ok) {
        const data = await res.json();
        setFaqs(data.faqs || []);
      }
    } catch (err) {
      showToast('Error loading FAQs', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setEditingFaq(null);
    setFormData({
      question: '',
      answer: '',
      category: 'Rituals & Usage',
      order: faqs.length + 1,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (faq) => {
    setEditingFaq(faq);
    setFormData({
      question: faq.question || '',
      answer: faq.answer || '',
      category: faq.category || 'Rituals & Usage',
      order: faq.order || 1,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.question.trim() || !formData.answer.trim()) {
      showToast('Question and answer cannot be blank', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const url = editingFaq ? `/api/admin/faqs/${editingFaq.id}` : '/api/admin/faqs';
      const method = editingFaq ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to save FAQ');

      showToast(editingFaq ? 'FAQ updated successfully!' : 'New FAQ published!', 'success');
      setIsModalOpen(false);
      loadFaqs();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (faq) => {
    showAlert({
      title: 'Delete FAQ Confirmation',
      message: `Are you sure you want to permanently delete FAQ: "${faq.question}"?`,
      type: 'warning',
      confirmText: 'Delete FAQ',
      cancelText: 'Cancel',
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/admin/faqs/${faq.id}`, { method: 'DELETE' });
          if (res.ok) {
            setFaqs((prev) => prev.filter((f) => f.id !== faq.id));
            showToast('FAQ deleted successfully', 'info');
          } else {
            showToast('Failed to delete FAQ', 'error');
          }
        } catch (e) {
          showToast('Network error while deleting FAQ', 'error');
        }
      },
    });
  };

  const pendingQuestionCount = questions.filter((q) => (q.status || '').toUpperCase() !== 'ANSWERED').length;
  const filteredQuestions = questions.filter((q) => {
    if (questionStatusFilter === 'ALL') return true;
    return (q.status || 'PENDING').toUpperCase() === questionStatusFilter;
  });

  return (
    <div style={{ padding: '32px 36px', maxWidth: '1200px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#C8822A', fontWeight: 600 }}>
            Knowledge Base &amp; Customer Support
          </span>
          <h1 style={{ fontFamily: 'Georgia, serif', fontSize: '1.9rem', margin: '4px 0 0', color: '#1C1917' }}>
            FAQs &amp; Product Customer Q&amp;As
          </h1>
          <p style={{ color: '#6B635B', fontSize: '0.88rem', margin: '4px 0 0' }}>
            Manage general storefront FAQs and reply directly to customer questions linked to specific products and categories.
          </p>
        </div>

        {activeTab === 'faqs' && (
          <button
            onClick={handleOpenCreate}
            className="btn btn-primary"
            style={{ padding: '10px 20px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={16} /> Add New FAQ
          </button>
        )}
      </div>

      {/* Section Switcher Tabs */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '24px', borderBottom: '1px solid #EAE3D6', paddingBottom: '12px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setActiveTab('faqs')}
          style={{
            padding: '8px 18px',
            borderRadius: '999px',
            fontSize: '0.85rem',
            fontWeight: 600,
            border: activeTab === 'faqs' ? '1px solid #C8822A' : '1px solid #E5DCCB',
            backgroundColor: activeTab === 'faqs' ? '#1C1917' : '#FFF',
            color: activeTab === 'faqs' ? '#FFF' : '#57534E',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <HelpCircle size={15} /> General FAQs ({faqs.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('questions')}
          style={{
            padding: '8px 18px',
            borderRadius: '999px',
            fontSize: '0.85rem',
            fontWeight: 600,
            border: activeTab === 'questions' ? '1px solid #C8822A' : '1px solid #E5DCCB',
            backgroundColor: activeTab === 'questions' ? '#1C1917' : '#FFF',
            color: activeTab === 'questions' ? '#FFF' : '#57534E',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <MessageCircle size={15} /> Product Customer Q&amp;As ({questions.length})
          {pendingQuestionCount > 0 && (
            <span style={{ backgroundColor: '#EA580C', color: '#FFF', fontSize: '0.7rem', padding: '1px 7px', borderRadius: '999px' }}>
              {pendingQuestionCount} pending
            </span>
          )}
        </button>
      </div>

      {activeTab === 'questions' ? (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[
                { id: 'ALL', label: `All (${questions.length})` },
                { id: 'PENDING', label: `Pending Reply (${pendingQuestionCount})` },
                { id: 'ANSWERED', label: `Answered (${questions.length - pendingQuestionCount})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setQuestionStatusFilter(pill.id)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '999px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    border: questionStatusFilter === pill.id ? '1px solid #C8822A' : '1px solid #E5DCCB',
                    backgroundColor: questionStatusFilter === pill.id ? '#FDF6EC' : '#FFF',
                    color: questionStatusFilter === pill.id ? '#A3681C' : '#57534E',
                    cursor: 'pointer',
                  }}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadProductQuestions}
              className="btn btn-secondary"
              style={{ fontSize: '0.78rem', padding: '6px 12px' }}
            >
              Refresh Questions
            </button>
          </div>

          {isLoadingQuestions ? (
            <div style={{ padding: '48px 0', textAlign: 'center', color: '#C8822A', fontSize: '0.9rem' }}>
              Loading product questions...
            </div>
          ) : filteredQuestions.length === 0 ? (
            <div style={{ padding: '48px 24px', backgroundColor: '#FFF', borderRadius: '12px', border: '1px solid #EAE3D6', textAlign: 'center' }}>
              <MessageCircle size={36} color="#A8A29E" style={{ margin: '0 auto 12px' }} />
              <p style={{ color: '#6B635B', fontSize: '0.9rem', margin: 0 }}>
                No product questions matching this filter yet.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {filteredQuestions.map((q) => {
                const isAnswered = (q.status || '').toUpperCase() === 'ANSWERED';
                return (
                  <div
                    key={q.id}
                    style={{
                      backgroundColor: '#FFF',
                      border: '1px solid #EAE3D6',
                      borderRadius: '14px',
                      padding: '20px 22px',
                      boxShadow: '0 2px 10px rgba(28, 25, 23, 0.03)',
                    }}
                  >
                    {/* Exact Product & Category Context Header */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        paddingBottom: '14px',
                        marginBottom: '14px',
                        borderBottom: '1px solid #F3ECE0',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        {q.productImage ? (
                          <img
                            src={q.productImage}
                            alt={q.productTitle}
                            style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #EAE3D6' }}
                          />
                        ) : (
                          <div style={{ width: '48px', height: '48px', borderRadius: '8px', backgroundColor: '#FAF5EC', border: '1px solid #EAE3D6' }} />
                        )}
                        <div>
                          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#1C1917' }}>
                            {q.productTitle || q.productSlug}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '3px' }}>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: '999px',
                                backgroundColor: '#FDF6EC',
                                color: '#A3681C',
                                border: '1px solid #E8D5BF',
                              }}
                            >
                              Category: {q.categoryName || 'Storefront Product'}
                            </span>
                            {q.productSlug && (
                              <span style={{ fontSize: '0.72rem', color: '#78716C', fontFamily: 'monospace' }}>
                                /{q.productSlug}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '4px 10px',
                            borderRadius: '999px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            backgroundColor: isAnswered ? '#DCFCE7' : '#FFEDD5',
                            color: isAnswered ? '#166534' : '#C2410C',
                          }}
                        >
                          {isAnswered ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                          {isAnswered ? 'Answered' : 'Pending Reply'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q)}
                          title="Delete Question"
                          style={{
                            padding: '6px 8px',
                            borderRadius: '6px',
                            border: '1px solid #FECACA',
                            backgroundColor: '#FEF2F2',
                            color: '#DC2626',
                            cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Customer Question */}
                    <div style={{ marginBottom: '12px' }}>
                      <p style={{ fontSize: '0.96rem', fontWeight: 600, color: '#1C1917', margin: '0 0 4px' }}>
                        Q: {q.question}
                      </p>
                      <span style={{ fontSize: '0.76rem', color: '#78716C' }}>
                        Asked by <strong>{q.authorName || 'Devotee'}</strong> •{' '}
                        {q.createdAt ? new Date(q.createdAt).toLocaleString('en-IN') : 'Recently'}
                      </span>
                    </div>

                    {/* Admin Answer Box */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <textarea
                        rows={2}
                        placeholder="Write clear official VedaPavitra team answer for devotees..."
                        value={answerDrafts[q.id] ?? ''}
                        onChange={(e) => setAnswerDrafts({ ...answerDrafts, [q.id]: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border: '1px solid #D6CEBE',
                          fontSize: '0.86rem',
                          backgroundColor: '#FAF8F5',
                        }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.73rem', color: '#78716C' }}>
                          {q.answeredAt ? `Last answered ${new Date(q.answeredAt).toLocaleDateString('en-IN')}` : 'Visible immediately on product page after saving'}
                        </span>
                        <button
                          type="button"
                          disabled={savingQuestionId === q.id}
                          onClick={() => handleSaveQuestionAnswer(q)}
                          className="btn btn-primary"
                          style={{ padding: '7px 16px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                          <Send size={13} />
                          {savingQuestionId === q.id ? 'Saving...' : isAnswered ? 'Update Answer' : 'Post Answer'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : isLoading ? (
        <div style={{ padding: '48px 0', textAlign: 'center', color: '#C8822A', fontSize: '0.9rem' }}>
          Loading FAQs from database...
        </div>
      ) : faqs.length === 0 ? (
        <div style={{ padding: '48px 24px', backgroundColor: '#FFF', borderRadius: '12px', border: '1px solid #EAE3D6', textAlign: 'center' }}>
          <HelpCircle size={36} color="#A8A29E" style={{ margin: '0 auto 12px' }} />
          <p style={{ color: '#6B635B', fontSize: '0.9rem', marginBottom: '16px' }}>
            No FAQs recorded yet. Click below to add your first ritual FAQ.
          </p>
          <button onClick={handleOpenCreate} className="btn btn-primary" style={{ padding: '8px 18px', fontSize: '0.82rem' }}>
            + Create First FAQ
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {faqs.map((faq, index) => (
            <div
              key={faq.id || index}
              style={{
                backgroundColor: '#FFF',
                border: '1px solid #EAE3D6',
                borderRadius: '12px',
                padding: '20px 24px',
                boxShadow: 'var(--shadow-card-classic)',
                display: 'flex',
                justifyContent: 'space-between',
                gap: '20px',
                alignItems: 'flex-start',
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      padding: '3px 8px',
                      borderRadius: '4px',
                      backgroundColor: '#FDF6EC',
                      color: '#C8822A',
                      border: '1px solid #E8D5BF',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Folder size={11} /> {faq.category || 'Rituals & Usage'}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#8C827A' }}>
                    Order: #{faq.order || index + 1}
                  </span>
                </div>

                <h3 style={{ fontFamily: 'Georgia, serif', fontSize: '1.05rem', margin: '0 0 8px', color: '#1C1917' }}>
                  {faq.question}
                </h3>

                <p style={{ color: '#57534E', fontSize: '0.86rem', lineHeight: 1.6, margin: 0 }}>
                  {faq.answer}
                </p>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                <button
                  onClick={() => handleOpenEdit(faq)}
                  style={{
                    backgroundColor: '#FAF7F2',
                    border: '1px solid #D6CEBE',
                    borderRadius: '6px',
                    padding: '8px',
                    color: '#44403C',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                  title="Edit FAQ"
                >
                  <Edit2 size={15} />
                </button>
                <button
                  onClick={() => handleDelete(faq)}
                  style={{
                    backgroundColor: '#FEF2F2',
                    border: '1px solid #FECACA',
                    borderRadius: '6px',
                    padding: '8px',
                    color: '#DC2626',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                  title="Delete FAQ"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            backgroundColor: 'rgba(28, 25, 23, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <div
            style={{
              backgroundColor: '#FFF',
              borderRadius: '16px',
              border: '1.5px solid #C8822A',
              boxShadow: '0 24px 48px rgba(0,0,0,0.2)',
              width: '100%',
              maxWidth: '560px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                backgroundColor: '#1C1917',
                padding: '16px 24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid rgba(200, 130, 42, 0.3)',
              }}
            >
              <h2 style={{ fontFamily: 'Georgia, serif', color: '#FAF7F2', fontSize: '1.15rem', margin: 0 }}>
                {editingFaq ? 'Edit Ritual FAQ' : 'Add New FAQ'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#A8A29E', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#1C1917', marginBottom: '6px' }}>
                  Question *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Why is 100% bambooless agarbatti prescribed?"
                  value={formData.question}
                  onChange={(e) => setFormData({ ...formData, question: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '6px', border: '1px solid #D6CEBE', fontSize: '0.88rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#1C1917', marginBottom: '6px' }}>
                  Answer *
                </label>
                <textarea
                  required
                  rows={5}
                  placeholder="Provide detailed, authentic Gandhashastra / product explanation..."
                  value={formData.answer}
                  onChange={(e) => setFormData({ ...formData, answer: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '6px', border: '1px solid #D6CEBE', fontSize: '0.88rem', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#1C1917', marginBottom: '6px' }}>
                    Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '6px', border: '1px solid #D6CEBE', fontSize: '0.85rem' }}
                  >
                    <option value="Rituals & Usage">Rituals & Usage</option>
                    <option value="Ingredients & Vidhi">Ingredients & Vidhi</option>
                    <option value="Health & Purity">Health & Purity</option>
                    <option value="Shipping & Orders">Shipping & Orders</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#1C1917', marginBottom: '6px' }}>
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={formData.order}
                    onChange={(e) => setFormData({ ...formData, order: parseInt(e.target.value) || 1 })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '6px', border: '1px solid #D6CEBE', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn btn-secondary"
                  style={{ padding: '8px 18px', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn btn-primary"
                  style={{ padding: '8px 22px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Save size={15} /> {isSubmitting ? 'Saving...' : editingFaq ? 'Update FAQ' : 'Create FAQ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
