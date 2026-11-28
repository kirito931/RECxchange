import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FlaskConical,
  Link2,
  Mail,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import {
  ROLE_META,
  formatDateTimeVn,
  formatDateVn,
  formatHourRange,
  formatNum,
} from '../lib/format';
import type { AntiTamper201010Result, DashboardPayload, UserRole } from '../types/recx';

interface TamperLogPageProps {
  dashboard: DashboardPayload;
  role: UserRole;
  onRefresh: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export function TamperLogPage({
  dashboard,
  role,
  onRefresh,
  onNotify,
}: TamperLogPageProps) {
  const isAdmin = role === 'quan_tri';
  const canAnchor = ROLE_META[role].canEdit;
  const canRun201010 = role !== 'nha_may';

  const [busy, setBusy] = useState(false);
  const [test201010, setTest201010] = useState<AntiTamper201010Result | null>(null);

  const {
    chain_integrity,
    all_chain_records,
    raw_telemetry_logs,
    hash_anchors,
    tampered_simulation,
  } = dashboard;

  async function handleVerify() {
    setBusy(true);
    try {
      const res = await api.verifyChain();
      onRefresh();
      onNotify(
        res.valid
          ? `Kiểm tra trực tiếp từ CSDL hoàn tất: ĐẠT CHUẨN (${res.total_checked}/${res.total_checked} bản ghi khớp SHA-256).`
          : `PHÁT HIỆN CAN THIỆP DỮ LIỆU tại bản ghi #${res.broken_indices.join(', #')}! Đã tự động khóa xuất hồ sơ.`,
        res.valid ? 'ok' : 'err'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi kiểm tra chuỗi', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulateTamper() {
    setBusy(true);
    try {
      await api.simulateTamper(6, 25);
      onRefresh();
      onNotify(
        'Đã mô phỏng sửa lén +25 kWh ở bản ghi #6 — Chuỗi SHA-256 báo đỏ và tự động khóa xuất hồ sơ!',
        'err'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Chỉ Quản trị được chạy mô phỏng sửa lén', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetScenario() {
    setBusy(true);
    try {
      await api.restoreTamper();
      onRefresh();
      onNotify('Đã đặt lại kịch bản demo về trạng thái sạch — Chuỗi SHA-256 trở lại ĐẠT CHUẨN.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể đặt lại kịch bản', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleFullDemoReset() {
    setBusy(true);
    try {
      const res = await api.resetDemo();
      onRefresh();
      onNotify(res.note, res.ok ? 'ok' : 'err');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể reset dữ liệu mẫu trên CSDL', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleRun201010() {
    setBusy(true);
    try {
      const res = await api.run201010Test();
      setTest201010(res);
      onRefresh();
      onNotify(
        `Bài thử 20–10–10 hoàn tất: ${res.tamper_20.passed}/20 sửa lén · ${res.forged_replay_10.passed}/10 giả mạo · ${res.physical_anomaly_10.passed}/10 bất thường.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể chạy bài thử 20–10–10', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleDispatchAnchor(type: 'hourly_external' | 'daily_email') {
    setBusy(true);
    try {
      await api.dispatchAnchor(type);
      onRefresh();
      onNotify(
        type === 'hourly_external'
          ? 'Đã gửi mã băm xác nhận giờ (giờ Việt Nam UTC+7) ra ngoài hệ thống.'
          : 'Đã gửi email tổng hợp mã băm cuối ngày cho Nhà máy và Đơn vị đăng ký.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi gửi mã băm', 'err');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Thanh kiểm tra toàn vẹn chuỗi */}
      <section
        className={`border rounded-[4px] p-4 sm:p-5 space-y-3 ${
          chain_integrity.valid
            ? 'bg-white border-[#CFDABC] border-l-[4px] border-l-[#2A581B]'
            : 'bg-[#FDF0EF] border-[#E4A19C] border-l-[4px] border-l-[#C8372D]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {chain_integrity.valid ? (
              <ShieldCheck className="w-6 h-6 text-[#2A581B] shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-6 h-6 text-[#C8372D] shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <h2 className="text-[15.5px] sm:text-[16px] font-bold text-[#1D251A]">
                {chain_integrity.valid
                  ? `Kho lưu trữ chống sửa (Append-Only): ĐẠT TOÀN VẸN (${chain_integrity.total_checked} bản ghi)`
                  : `PHÁT HIỆN CAN THIỆP DỮ LIỆU TẠI BẢN GHI #${chain_integrity.broken_indices.join(', #')} — ĐÃ KHÓA XUẤT HỒ SƠ`}
              </h2>
              <p className="text-[11.5px] sm:text-[12px] text-[#556250] mt-0.5 font-mono break-all">
                Hash_h = SHA-256(dữ_liệu + Hash_h-1) · Head:{' '}
                {chain_integrity.head_hash?.slice(0, 24) ?? 'N/A'}…
              </p>
              {!chain_integrity.valid && (
                <ul className="mt-2 text-[12px] text-[#A8271E] space-y-0.5 font-medium">
                  {chain_integrity.issues.map((issue, idx) => (
                    <li key={idx}>• {issue.reason}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleVerify}
              disabled={busy}
              className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Kiểm tra chuỗi ngay
            </button>

            {/* Các công cụ mô phỏng & reset CHỈ hiển thị cho vai trò Quản trị */}
            {isAdmin && !tampered_simulation.active && (
              <button
                type="button"
                onClick={handleSimulateTamper}
                disabled={busy}
                className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#FDF0EF] hover:bg-[#FADBD8] text-[#A8271E] border border-[#E4A19C] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Wrench className="w-4 h-4" />
                Thử sửa lén bản ghi #6
              </button>
            )}

            {isAdmin && tampered_simulation.active && (
              <button
                type="button"
                onClick={handleResetScenario}
                disabled={busy}
                className="px-3.5 py-2 text-[12.5px] font-semibold bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Đặt lại kịch bản demo
              </button>
            )}

            {isAdmin && dashboard.demo_reset_enabled && (
              <button
                type="button"
                onClick={handleFullDemoReset}
                disabled={busy}
                className="px-3 py-2 text-[12px] font-medium bg-[#F9FAF4] hover:bg-[#EEF4E4] text-[#556250] border border-[#CFDABC] rounded-[4px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                Reset dữ liệu mẫu (chỉ môi trường demo)
              </button>
            )}
          </div>
        </div>

        {/* Ghi chú kỹ thuật quản trị — CHỈ hiển thị với Quản trị viên */}
        {isAdmin && (
          <div className="text-[11.5px] text-[#556250] bg-[#FAFBF5] border border-[#E5ECD9] rounded-[4px] px-3 py-2">
            <strong>Ghi chú vận hành Quản trị:</strong> Nút <em>"Kiểm tra chuỗi ngay"</em> đọc trực
            tiếp từ Supabase PostgreSQL. Các nút mô phỏng và đặt lại kịch bản chỉ khả dụng cho tài
            khoản Quản trị trong môi trường kiểm thử.
          </div>
        )}
      </section>

      {/* Bài thử chống sửa 20–10–10 (Quản trị, Đơn vị ĐK và Kiểm toán viên) */}
      {canRun201010 && (
        <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 bg-[#EEF4E4] border-b border-[#CFDABC] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#2A581B] shrink-0" />
              <div>
                <h3 className="text-[14.5px] font-bold text-[#1D251A]">
                  Bài thử kiểm chứng chống sửa 20 – 10 – 10 (Tiêu chí kỹ thuật TRL 4)
                </h3>
                <p className="text-[11.5px] text-[#556250]">
                  Kiểm chứng tự động 20 vụ sửa lén bản ghi đã lưu, 10 gói giả mạo/phát lại ECDSA và 10 giờ số liệu vô lý.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRun201010}
              disabled={busy}
              className="px-4 py-2 text-[12.5px] font-semibold bg-[#E59A1A] hover:bg-[#C8820E] text-[#1D251A] rounded-[4px] cursor-pointer"
            >
              Chạy bài thử 20–10–10 ngay
            </button>
          </div>

          {test201010 && (
            <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="border border-[#B8D496] bg-[#FAFBF5] rounded-[4px] p-4">
                <div className="text-[11px] uppercase text-[#556250] font-semibold">
                  1. Sửa lén bản ghi đã lưu
                </div>
                <div className="mt-1 text-[24px] font-bold text-[#2A581B] tabular-nums">
                  {test201010.tamper_20.passed} / {test201010.tamper_20.total} phát hiện
                </div>
                <div className="mt-2 space-y-1 text-[11px] text-[#556250]">
                  {test201010.tamper_20.samples.slice(0, 3).map((s) => (
                    <div key={s.case_id} className="font-mono">
                      ✓ {s.case_id}: {s.detail}
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-[#B8D496] bg-[#FAFBF5] rounded-[4px] p-4">
                <div className="text-[11px] uppercase text-[#556250] font-semibold">
                  2. Giả mạo chữ ký &amp; Phát lại (Replay)
                </div>
                <div className="mt-1 text-[24px] font-bold text-[#2A581B] tabular-nums">
                  {test201010.forged_replay_10.passed} / {test201010.forged_replay_10.total} từ chối
                </div>
                <div className="mt-2 space-y-1 text-[11px] text-[#556250]">
                  {test201010.forged_replay_10.samples.slice(0, 3).map((s) => (
                    <div key={s.case_id} className="font-mono">
                      ✓ {s.case_id}: {s.attack_type}
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-[#B8D496] bg-[#FAFBF5] rounded-[4px] p-4">
                <div className="text-[11px] uppercase text-[#556250] font-semibold">
                  3. Số liệu vật lý vô lý &amp; Lệch nguồn
                </div>
                <div className="mt-1 text-[24px] font-bold text-[#2A581B] tabular-nums">
                  {test201010.physical_anomaly_10.passed} / {test201010.physical_anomaly_10.total} gắn cờ
                </div>
                <div className="mt-2 space-y-1 text-[11px] text-[#556250]">
                  {test201010.physical_anomaly_10.samples.slice(0, 3).map((s) => (
                    <div key={s.case_id} className="font-mono">
                      ✓ {s.case_id}: {s.anomaly_type}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Chuỗi bản ghi SHA-256 + Bản xác nhận ngoài hệ thống */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-8 bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden min-w-0">
          <div className="px-4 sm:px-5 py-3 border-b border-[#CFDABC] flex items-center justify-between">
            <h3 className="text-[14.5px] font-bold text-[#1D251A] inline-flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#2A581B]" />
              Chuỗi bản ghi chỉ ghi thêm (Append-Only SHA-256)
            </h3>
            <span className="font-mono text-[11px] text-[#556250]">
              {all_chain_records.length} bản ghi
            </span>
          </div>
          <div className="overflow-x-auto max-h-[380px]">
            <table className="w-full text-[12px] border-collapse">
              <thead className="sticky top-0 bg-[#2A581B] text-white text-[11px] uppercase">
                <tr>
                  <th className="py-2 px-3 text-left">#</th>
                  <th className="py-2 px-3 text-left">Ngày</th>
                  <th className="py-2 px-3 text-left">Khung giờ</th>
                  <th className="py-2 px-3 text-left">Loại</th>
                  <th className="py-2 px-3 text-right">Tự dùng (kWh)</th>
                  <th className="py-2 px-3 text-left">Prev Hash</th>
                  <th className="py-2 px-3 text-left">Record Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5ECD9] font-mono">
                {all_chain_records.map((r) => {
                  const isBroken = chain_integrity.broken_indices.includes(r.chain_index);
                  return (
                    <tr
                      key={r.chain_index}
                      className={
                        isBroken ? 'bg-[#FDF0EF] text-[#A8271E] font-semibold' : 'hover:bg-[#F9FAF4]'
                      }
                    >
                      <td className="py-2 px-3 whitespace-nowrap">
                        #{r.chain_index} {isBroken && '⚠'}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-[#556250] whitespace-nowrap">
                        {formatDateVn(r.bat_dau)}
                      </td>
                      <td className="py-2 px-3 font-sans whitespace-nowrap">
                        {formatHourRange(r.bat_dau, r.ket_thuc)}
                      </td>
                      <td className="py-2 px-3 font-sans whitespace-nowrap">
                        <span
                          className={`text-[10.5px] px-1.5 py-0.5 rounded-[2px] border ${
                            r.record_type === 'dieu_chinh'
                              ? 'bg-[#E3F1E8] text-[#1E5631] border-[#9EC8AE]'
                              : 'bg-[#FAFBF5] text-[#556250] border-[#CFDABC]'
                          }`}
                        >
                          {r.record_type === 'dieu_chinh'
                            ? r.adjustment_reason?.startsWith('[Thay thế')
                              ? `Thay thế (#${r.ref_record_id})`
                              : `Điều chỉnh (#${r.ref_record_id})`
                            : 'Bản gốc'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {formatNum(r.tu_dung_kwh, 2)}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-[#556250]">
                        {r.prev_hash.slice(0, 12)}…
                      </td>
                      <td className="py-2 px-3 text-[11px]">{r.record_hash.slice(0, 16)}…</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-4 bg-white border border-[#CFDABC] rounded-[4px] p-4 flex flex-col justify-between gap-3 min-w-0">
          <div className="space-y-3">
            <div className="border-b border-[#E5ECD9] pb-2.5 flex items-center justify-between">
              <h3 className="text-[14px] font-bold text-[#1D251A] inline-flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-[#2A581B]" />
                Bản xác nhận ngoài hệ thống
              </h3>
            </div>
            <p className="text-[11.5px] text-[#556250]">
              Gửi mã băm ra ngoài mỗi giờ và email tổng hợp cuối ngày (giờ Việt Nam UTC+7) cho Nhà máy &amp; Đơn vị đăng ký.
            </p>
            {canAnchor && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleDispatchAnchor('hourly_external')}
                  disabled={busy}
                  className="flex-1 py-1.5 px-2 text-[11.5px] font-semibold bg-[#EEF4E4] hover:bg-[#DFECCB] text-[#2A581B] border border-[#B8D496] rounded-[4px] cursor-pointer"
                >
                  + Gửi hash giờ
                </button>
                <button
                  type="button"
                  onClick={() => handleDispatchAnchor('daily_email')}
                  disabled={busy}
                  className="flex-1 py-1.5 px-2 text-[11.5px] font-semibold bg-[#2A581B] hover:bg-[#1F4413] text-white rounded-[4px] cursor-pointer"
                >
                  + Email cuối ngày
                </button>
              </div>
            )}
            <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
              {hash_anchors.map((a) => (
                <div
                  key={a.id}
                  className="border border-[#CFDABC] bg-[#FAFBF5] rounded-[4px] p-2.5 text-[11.5px]"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#1D251A]">
                    <span>{a.period_label}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#EEF4E4] text-[#2A581B] rounded-[2px] shrink-0">
                      #{a.chain_index_from}–#{a.chain_index_to}
                    </span>
                  </div>
                  <div className="font-mono text-[10.5px] text-[#556250] mt-1 break-all">
                    {a.head_hash.slice(0, 30)}…
                  </div>
                  <div className="text-[10.5px] text-[#556250] mt-1 flex items-center justify-between gap-2">
                    <span className="truncate">Gửi tới: {a.recipients.join(', ')}</span>
                    <span className="font-mono shrink-0">{formatDateTimeVn(a.sent_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Nhật ký gói tin IoT thô — Có riêng 2 cột Chữ ký ECDSA & Kiểm tra vật lý */}
      <section className="bg-white border border-[#CFDABC] rounded-[4px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-[#CFDABC] flex items-center justify-between">
          <h3 className="text-[14.5px] font-bold text-[#1D251A] inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#C8820E]" />
            Nhật ký xác minh gói tin IoT (Chữ ký ECDSA P-256 &amp; Cờ vật lý)
          </h3>
          <span className="text-[11.5px] text-[#556250]">{raw_telemetry_logs.length} gói gần nhất</span>
        </div>
        <div className="overflow-x-auto max-h-[300px]">
          <table className="w-full text-[12px] border-collapse">
            <thead className="sticky top-0 bg-[#EEF4E4] text-[#1D251A] text-[11px] uppercase border-b border-[#CFDABC]">
              <tr>
                <th className="py-2 px-3 text-left">Nhận lúc (UTC+7)</th>
                <th className="py-2 px-3 text-left">Thiết bị / Kênh</th>
                <th className="py-2 px-3 text-right">seq</th>
                <th className="py-2 px-3 text-right">Power (W)</th>
                <th className="py-2 px-3 text-left">Chữ ký ECDSA</th>
                <th className="py-2 px-3 text-left">Kiểm tra vật lý</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5ECD9]">
              {raw_telemetry_logs.map((log) => {
                const isRejected = log.verification_status === 'rejected';
                const isSkipped = isRejected || log.physical_check_status === 'skipped';
                const isPhysFlagged = !isSkipped && log.physical_check_status === 'flagged';
                return (
                  <tr
                    key={log.id}
                    className={
                      isRejected ? 'bg-[#FDF0EF]' : isPhysFlagged ? 'bg-[#FEF6E4]' : ''
                    }
                  >
                    <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">
                      {formatDateTimeVn(log.server_received_at)}
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">
                      {log.dev_id} · <span className="uppercase">{log.transport}</span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{log.seq}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatNum(log.power_w, 1)}
                    </td>
                    <td className="py-2 px-3">
                      {log.verification_status === 'accepted' ? (
                        <span className="text-[#2A581B] font-semibold">✓ ECDSA hợp lệ</span>
                      ) : (
                        <span className="text-[#A8271E] font-semibold">
                          ✕ Từ chối: {log.reject_reason}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      {isSkipped ? (
                        <span className="text-[#7D8C75] text-[11.5px]">
                          — Bỏ qua (gói bị từ chối chữ ký)
                        </span>
                      ) : isPhysFlagged ? (
                        <span className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-[#FDF0EF] text-[#A8271E] border border-[#E4A19C] rounded-[3px]">
                          ⚑ {log.physical_check_note || 'Bất thường vật lý'}
                        </span>
                      ) : (
                        <span className="text-[#2A581B] text-[11.5px]">
                          ✓ {log.physical_check_note || 'Đạt ngưỡng vật lý'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
