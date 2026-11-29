import { AlertCircle, Hash, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type {
  IssueCategory,
  IssueReport,
  IssueReportPrefill,
  IssueSeverity,
} from '../types/recx';

interface IssueReportModalProps {
  open: boolean;
  prefill?: IssueReportPrefill | null;
  auditToken?: string;
  onClose: () => void;
  onSubmitted: (report: IssueReport) => void;
}

export function IssueReportModal({
  open,
  prefill,
  auditToken,
  onClose,
  onSubmitted,
}: IssueReportModalProps) {
  const { t } = useI18n();
  const [category, setCategory] = useState<IssueCategory>('so_lieu');
  const [severity, setSeverity] = useState<IssueSeverity>('trung_binh');
  const [refLabel, setRefLabel] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCategory(prefill?.category || 'so_lieu');
    setSeverity(prefill?.severity || 'trung_binh');
    setRefLabel(prefill?.ref_label || '');
    setDescription(prefill?.description || '');
    setError(null);
  }, [open, prefill]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = contactEmail.trim();
    if (auditToken && cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError(
        t('Email liên hệ không đúng định dạng.', 'Please enter a valid email address.')
      );
      return;
    }
    if (description.trim().length < 5) {
      setError(
        t('Vui lòng nhập mô tả vấn đề (tối thiểu 5 ký tự).', 'Please describe the issue (min 5 chars).')
      );
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const basePayload = {
        category,
        severity,
        description: description.trim(),
        ref_type: prefill?.ref_type || (refLabel.trim() ? 'hourly_record' : 'general'),
        ref_label: refLabel.trim() || null,
        ref_hash: prefill?.ref_hash || null,
      };
      const created = auditToken
        ? await api.createAuditIssue(auditToken, {
            ...basePayload,
            reporter_contact_name: contactName.trim() || undefined,
            reporter_contact_email: contactEmail.trim() || undefined,
          })
        : await api.createIssue(basePayload);
      onSubmitted(created);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Không gửi được báo cáo.', 'Failed to submit report.')
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="issue-modal-title"
        className="bg-white border border-[#CFDABC] rounded-[10px] shadow-2xl max-w-lg w-full overflow-hidden text-[#1D251A]"
      >
        <div className="bg-[#265018] text-white px-4 sm:px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-[#F2A922] shrink-0" />
            <h2 id="issue-modal-title" className="text-[14.5px] font-bold truncate">
              {t('Báo vấn đề', 'Report issue')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Đóng (Esc)', 'Close (Esc)')}
            className="p-1 text-white/80 hover:text-white rounded hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-4 sm:p-5 space-y-3.5 text-[12.5px]">
          {auditToken && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="issue-contact-name" className="block text-[11.5px] font-semibold mb-1">
                  {t('Tên người gửi (tùy chọn)', 'Your name (optional)')}
                </label>
                <input
                  id="issue-contact-name"
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder={t('VD: Nguyễn Minh (Kiểm toán)', 'e.g. Alex Tran (Auditor)')}
                  className="w-full px-3 py-2 bg-white border border-[#CFDABC] rounded-[5px] text-[12px]"
                />
              </div>
              <div>
                <label htmlFor="issue-contact-email" className="block text-[11.5px] font-semibold mb-1">
                  {t('Email liên hệ (tùy chọn)', 'Email (optional)')}
                </label>
                <input
                  id="issue-contact-email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="auditor@company.com"
                  className="w-full px-3 py-2 bg-white border border-[#CFDABC] rounded-[5px] text-[12px]"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="issue-category" className="block text-[11.5px] font-semibold mb-1">
                {t('Loại vấn đề', 'Category')}
              </label>
              <select
                id="issue-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="w-full px-2.5 py-2 bg-[#FAFBF5] border border-[#CFDABC] rounded-[5px]"
              >
                <option value="so_lieu">{t('Số liệu & đối chiếu', 'Metering & reconciliation')}</option>
                <option value="thiet_bi">{t('Thiết bị IoT / kết nối', 'IoT gateway / telemetry')}</option>
                <option value="ho_so">{t('Hồ sơ I-REC / Scope 2', 'I-REC / Scope 2 dossier')}</option>
                <option value="khac">{t('Khác', 'Other')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="issue-severity" className="block text-[11.5px] font-semibold mb-1">
                {t('Mức độ', 'Severity')}
              </label>
              <select
                id="issue-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
                className="w-full px-2.5 py-2 bg-[#FAFBF5] border border-[#CFDABC] rounded-[5px]"
              >
                <option value="thap">{t('Thấp', 'Low')}</option>
                <option value="trung_binh">{t('Trung bình', 'Medium')}</option>
                <option value="cao">{t('Cao (ưu tiên xử lý)', 'High (urgent)')}</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="issue-ref" className="block text-[11.5px] font-semibold mb-1">
              {t('Giờ / bản ghi liên quan (tùy chọn)', 'Related hour / record (optional)')}
            </label>
            <input
              id="issue-ref"
              type="text"
              value={refLabel}
              onChange={(e) => setRefLabel(e.target.value)}
              placeholder={t(
                'VD: #5 · 15/01/2026 10:00–11:00 hoặc GW01 seq #1024',
                'e.g. #5 · 15/01/2026 10:00–11:00 or GW01 seq #1024'
              )}
              className="w-full px-3 py-2 bg-white border border-[#CFDABC] rounded-[5px] font-mono text-[12px]"
            />
            {prefill?.ref_hash && (
              <div className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-mono px-2 py-0.5 bg-[#EEF4E4] text-[#2A581B] border border-[#B8D496] rounded-[3px]">
                <Hash className="w-3 h-3" />
                SHA-256: {prefill.ref_hash.slice(0, 18)}…
              </div>
            )}
          </div>

          <div>
            <label htmlFor="issue-desc" className="block text-[11.5px] font-semibold mb-1">
              {t('Mô tả chi tiết *', 'Details *')}
            </label>
            <textarea
              id="issue-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t(
                'Nêu rõ hiện tượng, số liệu nghi vấn hoặc câu hỏi cần xác minh...',
                'Describe the discrepancy, telemetry issue, or audit question...'
              )}
              className="w-full px-3 py-2 bg-white border border-[#CFDABC] rounded-[5px] leading-relaxed"
            />
          </div>

          <div className="text-[11px] text-[#556250] bg-[#FAFBF5] border border-[#E5ECD9] rounded-[4px] px-3 py-2">
            {auditToken
              ? t(
                  'Câu hỏi được gửi tới Quản trị & Nhà máy, ghi vào nhật ký truy cập và hiện phản hồi ngay tại trang này.',
                  'Sent to Admin & Factory, logged in the audit trail, with responses displayed on this page.'
                )
              : t(
                  'Báo cáo được chuyển trực tiếp vào Hộp thư Quản trị và ghi nhận trong nhật ký truy cập.',
                  'Reports are routed directly to Admin Inbox and recorded in the access audit log.'
                )}
          </div>

          {error && (
            <div className="text-[12px] text-[#A8271E] font-medium bg-[#FDF0EF] border border-[#E4A19C] rounded-[4px] px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-[12px] font-semibold bg-[#F4F7EE] hover:bg-[#E7EFE0] text-[#2A581B] border border-[#CFDABC] rounded-[5px] cursor-pointer"
            >
              {t('Hủy', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[5px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {busy ? t('Đang gửi...', 'Sending...') : t('Gửi báo vấn đề', 'Submit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
