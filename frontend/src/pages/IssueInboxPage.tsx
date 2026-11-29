import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Hash,
  Inbox,
  MessageSquare,
  MessageSquarePlus,
  Send,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatDateTimeVn } from '../lib/format';
import { useI18n } from '../lib/i18n';
import type {
  DashboardPayload,
  IssueCategory,
  IssueReport,
  IssueReportPrefill,
  IssueSeverity,
  IssueStatus,
  NavTab,
  UserRole,
} from '../types/recx';

interface IssueInboxPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  focusedIssueId?: number | null;
  onClearFocus?: () => void;
  onIssueMutated?: (updated: IssueReport) => void;
  onNavigate: (tab: NavTab) => void;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  onOpenReportModal: (prefill?: IssueReportPrefill) => void;
}

export function IssueInboxPage({
  dashboard,
  role,
  focusedIssueId,
  onClearFocus,
  onIssueMutated,
  onNavigate,
  onRefresh,
  onNotify,
  onOpenReportModal,
}: IssueInboxPageProps) {
  const { lang, t } = useI18n();
  const isAdmin = role === 'quan_tri';
  const issues = dashboard.issue_reports || [];

  const [filter, setFilter] = useState<'all' | IssueStatus>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<number, IssueStatus>>({});
  const [followUpDrafts, setFollowUpDrafts] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    if (!focusedIssueId) return;
    setFilter('all');
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`issue-card-${focusedIssueId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusedIssueId]);

  const filtered = filter === 'all' ? issues : issues.filter((i) => i.status === filter);
  const openCount = issues.filter((i) => i.status !== 'da_xong').length;

  const categoryLabel = (c: IssueCategory) => {
    if (lang === 'en') {
      return { so_lieu: 'Metering', thiet_bi: 'IoT Device', ho_so: 'Dossier', khac: 'Other' }[c];
    }
    return { so_lieu: 'Số liệu', thiet_bi: 'Thiết bị IoT', ho_so: 'Hồ sơ', khac: 'Khác' }[c];
  };

  const severityMeta = (s: IssueSeverity) => {
    if (s === 'cao') {
      return {
        label: t('Cao', 'High'),
        cls: 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]',
      };
    }
    if (s === 'trung_binh') {
      return {
        label: t('Trung bình', 'Medium'),
        cls: 'bg-[#FEF6E4] text-[#945804] border-[#E5C17A]',
      };
    }
    return {
      label: t('Thấp', 'Low'),
      cls: 'bg-[#F4F5F0] text-[#556250] border-[#CFDABC]',
    };
  };

  const statusMeta = (s: IssueStatus) => {
    if (s === 'moi') {
      return {
        label: t('Mới', 'New'),
        cls: 'bg-[#FDF0EF] text-[#A8271E] border-[#E4A19C]',
      };
    }
    if (s === 'dang_xu_ly') {
      return {
        label: t('Đang xử lý', 'In progress'),
        cls: 'bg-[#FEF6E4] text-[#945804] border-[#E5C17A]',
      };
    }
    return {
      label: t('Đã xong', 'Resolved'),
      cls: 'bg-[#EEF4E4] text-[#2A581B] border-[#B8D496]',
    };
  };

  const roleBadge = (r: IssueReport['reporter_role']) => {
    const map: Record<IssueReport['reporter_role'], string> = {
      nha_may: t('Nhà máy', 'Factory'),
      don_vi_dang_ky: t('Đơn vị ĐK', 'Registrant'),
      kiem_toan_vien: t('Kiểm toán', 'Auditor'),
      quan_tri: t('Quản trị', 'Admin'),
      audit_link: t('Câu hỏi từ link kiểm toán', 'Audit link question'),
    };
    return map[r] || r;
  };

  const refTargetTab = (refType: IssueReport['ref_type']): { tab: NavTab; label: string } | null => {
    if (refType === 'hourly_record') {
      return { tab: 'reconciliation', label: t('Mở Đối chiếu nguồn', 'Open Reconciliation') };
    }
    if (refType === 'telemetry') {
      return { tab: 'tamper', label: t('Mở Nhật ký chống sửa', 'Open Integrity Log') };
    }
    if (refType === 'dossier') {
      return { tab: 'dossier', label: t('Mở Hồ sơ & báo cáo', 'Open Dossier') };
    }
    return null;
  };

  async function handleSaveAdminUpdate(item: IssueReport) {
    const nextStatus = statusDrafts[item.id] ?? item.status;
    const draftReply = (replyDrafts[item.id] ?? '').trim();
    setBusyId(item.id);
    try {
      const updated = await api.updateIssue(item.id, {
        status: nextStatus,
        ...(draftReply ? { admin_reply: draftReply } : {}),
      });
      onIssueMutated?.(updated);
      setStatusDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      setReplyDrafts((prev) => ({ ...prev, [item.id]: '' }));
      onClearFocus?.();
      onRefresh();
      onNotify(t(`Đã cập nhật vấn đề #${item.id}.`, `Updated issue #${item.id}.`));
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : t('Lỗi cập nhật vấn đề', 'Update failed'),
        'err'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendFollowUp(item: IssueReport) {
    const body = (followUpDrafts[item.id] ?? '').trim();
    if (body.length < 2) {
      onNotify(t('Nhập nội dung trao đổi (tối thiểu 2 ký tự).', 'Enter a reply (min 2 chars).'), 'err');
      return;
    }
    setBusyId(item.id);
    try {
      const updated = await api.replyIssue(item.id, body);
      onIssueMutated?.(updated);
      setFollowUpDrafts((prev) => ({ ...prev, [item.id]: '' }));
      onRefresh();
      onNotify(t(`Đã gửi phản hồi cho mục #${item.id}.`, `Reply posted on #${item.id}.`));
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : t('Lỗi gửi phản hồi', 'Reply failed'),
        'err'
      );
    } finally {
      setBusyId(null);
    }
  }

  const pageTitle = isAdmin
    ? t(`Hộp thư vấn đề (${openCount} chưa xử lý)`, `Issue Inbox (${openCount} open)`)
    : role === 'don_vi_dang_ky' || role === 'kiem_toan_vien'
      ? t(`Vấn đề & câu hỏi kiểm toán (${issues.length})`, `Issues & Audit Questions (${issues.length})`)
      : t(`Báo vấn đề & câu hỏi kiểm toán (${issues.length})`, `Issues & Audit Questions (${issues.length})`);

  const pageSubtitle = isAdmin
    ? t(
        'Ưu tiên mức Cao lên đầu · Tiếp nhận từ Nhà máy, Đơn vị ĐK, Kiểm toán và đường dẫn chỉ đọc.',
        'High severity first · Incoming reports from Factory, Registrant, Auditor, and audit links.'
      )
    : role === 'don_vi_dang_ky' || role === 'kiem_toan_vien'
      ? t(
          'Bao gồm vấn đề bạn gửi và các câu hỏi gửi đến từ đường dẫn kiểm toán chỉ đọc.',
          'Includes issues you submitted and questions submitted via read-only audit links.'
        )
      : t(
          'Theo dõi báo cáo bạn gửi, câu hỏi từ Kiểm toán viên về nhà máy và phản hồi từ Quản trị.',
          'Track your reports, auditor questions about your facility, and Admin responses.'
        );

  return (
    <div className="space-y-5">
      <section className="bg-white border border-[#CFDABC] rounded-[4px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5ECD9] pb-3">
          <div className="flex items-center gap-2.5">
            <Inbox className="w-5 h-5 text-[#2A581B] shrink-0" />
            <div>
              <h2 className="text-[15.5px] font-bold text-[#1D251A]">{pageTitle}</h2>
              <p className="text-[12px] text-[#556250]">{pageSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[4px] border border-[#CFDABC] overflow-hidden text-[11.5px]">
              {(
                [
                  { id: 'all', label: t(`Tất cả (${issues.length})`, `All (${issues.length})`) },
                  { id: 'moi', label: t('Mới', 'New') },
                  { id: 'dang_xu_ly', label: t('Đang xử lý', 'In progress') },
                  { id: 'da_xong', label: t('Đã xong', 'Resolved') },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1.5 font-medium cursor-pointer transition-colors ${
                    filter === tab.id
                      ? 'bg-[#2A581B] text-white'
                      : 'bg-[#FAFBF5] text-[#455540] hover:bg-[#EEF4E4]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {!isAdmin && (
              <button
                type="button"
                onClick={() => onOpenReportModal()}
                className="px-3.5 py-1.5 text-[12px] font-semibold bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                {t('Báo vấn đề', 'Report issue')}
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-[#FAFBF5] border border-[#E5ECD9] rounded-[4px] p-8 text-center space-y-2">
            <CheckCircle2 className="w-6 h-6 text-[#2A581B] mx-auto opacity-75" />
            <div className="text-[13.5px] font-semibold text-[#1D251A]">
              {issues.length === 0
                ? t('Chưa có vấn đề hay câu hỏi nào.', 'No issues or questions yet.')
                : t('Không có mục nào ở trạng thái này.', 'No items match this filter.')}
            </div>
            {!isAdmin && issues.length === 0 && (
              <p className="text-[12px] text-[#556250]">
                {t(
                  'Bấm "Báo vấn đề" ở góc trên khi cần báo lỗi thiết bị, lệch số liệu hoặc đặt câu hỏi kiểm toán.',
                  'Click "Report issue" above to report device outages, metering discrepancies, or audit questions.'
                )}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const sev = severityMeta(item.severity);
              const st = statusMeta(item.status);
              const curStatus = statusDrafts[item.id] ?? item.status;
              const curReply = replyDrafts[item.id] ?? '';
              const curFollowUp = followUpDrafts[item.id] ?? '';
              const isFocused = focusedIssueId === item.id;
              const targetNav = refTargetTab(item.ref_type);
              const thread =
                item.comments && item.comments.length > 0
                  ? item.comments
                  : item.admin_reply
                    ? [
                        {
                          id: 1,
                          author_role: 'quan_tri' as const,
                          author_name: t('Quản trị viên', 'System Admin'),
                          body: item.admin_reply,
                          created_at: item.updated_at,
                        },
                      ]
                    : [];

              return (
                <article
                  id={`issue-card-${item.id}`}
                  key={item.id}
                  className={`border rounded-[5px] p-4 space-y-2.5 transition-all ${
                    isFocused
                      ? 'border-[#E59A1A] ring-2 ring-[#E59A1A]/40 bg-[#FFFDF7]'
                      : 'border-[#CFDABC] bg-[#FAFBF5]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-mono font-bold text-[#1D251A] text-[12.5px]">
                        #{item.id}
                      </span>
                      <span className={`px-2 py-0.5 font-semibold rounded-[3px] border ${st.cls}`}>
                        {st.label}
                      </span>
                      <span className={`px-2 py-0.5 font-semibold rounded-[3px] border ${sev.cls}`}>
                        {sev.label}
                      </span>
                      <span className="px-2 py-0.5 font-medium rounded-[3px] bg-white border border-[#CFDABC] text-[#2A581B]">
                        {categoryLabel(item.category)}
                      </span>
                      <span className="px-2 py-0.5 font-mono rounded-[3px] bg-[#EEF4E4] text-[#2A581B]">
                        {roleBadge(item.reporter_role)}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#556250]">
                      <Clock className="w-3 h-3" />
                      {formatDateTimeVn(item.created_at)}
                    </span>
                  </div>

                  <div className="text-[12px] text-[#556250]">
                    <strong className="text-[#1D251A]">{item.reporter_name}</strong> ·{' '}
                    <span className="font-mono">{item.site_id}</span>
                  </div>

                  {(item.ref_label || item.ref_hash) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-mono bg-white border border-[#E5ECD9] rounded-[4px] px-2.5 py-1.5">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {item.ref_label && (
                          <span className="inline-flex items-center gap-1 text-[#2A581B] font-semibold">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            {item.ref_label}
                          </span>
                        )}
                        {item.ref_hash && (
                          <span className="inline-flex items-center gap-1 text-[#556250]">
                            <Hash className="w-3 h-3 shrink-0" />
                            {item.ref_hash.slice(0, 16)}…
                          </span>
                        )}
                      </div>
                      {targetNav && (
                        <button
                          type="button"
                          onClick={() => onNavigate(targetNav.tab)}
                          className="font-sans text-[11.5px] font-semibold text-[#2A581B] hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                        >
                          {targetNav.label}
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  <p className="text-[13px] text-[#1D251A] leading-relaxed whitespace-pre-wrap">
                    {item.description}
                  </p>

                  {/* Luồng trao đổi / phản hồi đã gửi (hiển thị rõ cho cả Quản trị lẫn người gửi) */}
                  {thread.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {thread.map((msg) => {
                        const fromAdmin = msg.author_role === 'quan_tri';
                        return (
                          <div
                            key={`${item.id}-c-${msg.id}`}
                            className={`text-[12px] rounded-[4px] px-3 py-2 border ${
                              fromAdmin
                                ? 'bg-[#EEF4E4] border-[#B8D496] text-[#1D251A]'
                                : 'bg-white border-[#CFDABC] text-[#1D251A]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-0.5">
                              <strong className={fromAdmin ? 'text-[#2A581B]' : 'text-[#945804]'}>
                                {fromAdmin
                                  ? t('Phản hồi Quản trị', 'Admin reply')
                                  : msg.author_name}
                              </strong>
                              <span className="font-mono text-[10.5px] text-[#556250]">
                                {formatDateTimeVn(msg.created_at)}
                              </span>
                            </div>
                            <div className="leading-relaxed whitespace-pre-wrap">{msg.body}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {isAdmin ? (
                    <div className="pt-2.5 border-t border-[#E5ECD9] grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                      <div className="md:col-span-3">
                        <select
                          aria-label={t('Trạng thái xử lý', 'Resolution status')}
                          value={curStatus}
                          onChange={(e) =>
                            setStatusDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value as IssueStatus,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-[12px] bg-white border border-[#CFDABC] rounded-[4px] font-medium"
                        >
                          <option value="moi">{t('Mới', 'New')}</option>
                          <option value="dang_xu_ly">{t('Đang xử lý', 'In progress')}</option>
                          <option value="da_xong">{t('Đã xong', 'Resolved')}</option>
                        </select>
                      </div>
                      <div className="md:col-span-7">
                        <input
                          type="text"
                          value={curReply}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder={t(
                            'Viết phản hồi mới (nhấn Cập nhật để gửi & lưu trạng thái)...',
                            'Write a new reply (click Update to post & save status)...'
                          )}
                          className="w-full px-3 py-1.5 text-[12px] bg-white border border-[#CFDABC] rounded-[4px]"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleSaveAdminUpdate(item)}
                          className="w-full px-3 py-1.5 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <Send className="w-3 h-3" />
                          {t('Cập nhật', 'Update')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    item.status !== 'da_xong' && (
                      <div className="pt-2 border-t border-[#E5ECD9] flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={curFollowUp}
                          onChange={(e) =>
                            setFollowUpDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey && busyId !== item.id) {
                              e.preventDefault();
                              void handleSendFollowUp(item);
                            }
                          }}
                          placeholder={t(
                            'Trả lời thêm / bổ sung chứng từ cho Quản trị hoặc Kiểm toán...',
                            'Add follow-up note or evidence reference...'
                          )}
                          className="flex-1 px-3 py-1.5 text-[12px] bg-white border border-[#CFDABC] rounded-[4px]"
                        />
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleSendFollowUp(item)}
                          className="px-3.5 py-1.5 text-[12px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          {t('Gửi trao đổi', 'Reply')}
                        </button>
                      </div>
                    )
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
