import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  RefreshCw,
  RotateCcw,
  Settings,
  Users,
  FileSpreadsheet,
  BookOpenCheck,
  Lock,
  LogOut,
  Trash2,
  CheckCircle2,
  Database,
} from 'lucide-react';
import { api, normalizeName } from '../api.js';

const ADMIN_PW_KEY = 'dttl_admin_password';
const LETTERS = ['A', 'B', 'C', 'D'];

function formatDuration(sec) {
  if (!sec) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}d ${s}s`;
}

export default function AdminPanel({ onGoStudent }) {
  const [password, setPassword] = useState(() => sessionStorage.getItem(ADMIN_PW_KEY) || '');
  const [pwInput, setPwInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState('results'); // 'results' | 'settings' | 'variants'
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Filters
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');

  // Variants viewer
  const [selectedVariantStudentId, setSelectedVariantStudentId] = useState(1);
  const [variantData, setVariantData] = useState(null);
  const [variantLoading, setVariantLoading] = useState(false);

  async function loadDashboard(pw = password) {
    if (!pw) return;
    setLoading(true);
    try {
      const data = await api.adminDashboard(pw);
      setDashboard(data);
      setSettingsDraft((prev) => prev || data.settings);
    } catch (err) {
      if (err.status === 401) {
        sessionStorage.removeItem(ADMIN_PW_KEY);
        setPassword('');
        setAuthError("Admin paroli noto'g'ri");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (password) {
      loadDashboard(password);
    }
  }, [password]);

  useEffect(() => {
    if (!password || !autoRefresh || tab !== 'results') return;
    const id = setInterval(() => {
      loadDashboard(password);
    }, 15000);
    return () => clearInterval(id);
  }, [password, autoRefresh, tab]);

  useEffect(() => {
    if (!password || tab !== 'variants') return;
    let mounted = true;
    setVariantLoading(true);
    api
      .adminGetVariant(password, selectedVariantStudentId)
      .then((data) => {
        if (mounted) setVariantData(data);
      })
      .finally(() => {
        if (mounted) setVariantLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [password, tab, selectedVariantStudentId]);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('');
    setLoggingIn(true);
    try {
      await api.adminLogin(pwInput);
      sessionStorage.setItem(ADMIN_PW_KEY, pwInput);
      setPassword(pwInput);
    } catch (err) {
      setAuthError(err.message || "Parol noto'g'ri");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSavedMsg('');
    try {
      const res = await api.adminUpdateSettings(password, settingsDraft);
      setSettingsDraft(res.settings);
      setDashboard((d) => (d ? { ...d, settings: res.settings } : d));
      setSettingsSavedMsg('Sozlamalar saqlandi!');
      setTimeout(() => setSettingsSavedMsg(''), 3000);
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleResetStudent(student) {
    if (
      !window.confirm(
        `${student.fullName} ning urinishini o‘chirib, qayta test ishlashga ruxsat berasizmi?`
      )
    ) {
      return;
    }
    await api.adminResetStudent(password, student.studentId);
    loadDashboard();
  }

  async function handleResetAll() {
    if (
      !window.confirm(
        "DIQQAT! Barcha talabalarning saqlangan natijalari o‘chiriladi. Davom etasizmi?"
      )
    ) {
      return;
    }
    await api.adminResetAll(password);
    loadDashboard();
  }

  async function handleExportExcel() {
    const res = await fetch('/api/admin/export.xlsx', {
      headers: { 'x-admin-password': password },
    });
    if (!res.ok) {
      alert('Excel yuklashda xatolik');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'DTTL_2_oraliq_natijalar.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const filteredRows = useMemo(() => {
    const rows = dashboard?.rows || [];
    const tokens = normalizeName(query).split(' ').filter(Boolean);
    return rows.filter((r) => {
      if (groupFilter !== 'all' && r.group !== groupFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (tokens.length > 0) {
        const hay = normalizeName(`${r.fullName} ${r.authorName || ''}`);
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
  }, [dashboard?.rows, query, groupFilter, statusFilter]);

  if (!password) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 max-w-sm w-full">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-900">O‘qituvchi (Admin) paneli</h1>
          <p className="text-xs text-slate-500 mt-1 mb-5">
            Natijalarni ko‘rish, Excel yuklash va test sozlamalarini boshqarish uchun parolni kiriting.
          </p>
          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="password"
              value={pwInput}
              onChange={(e) => setPwInput(e.target.value)}
              placeholder="Admin paroli"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {authError && <div className="text-xs text-rose-600 font-medium">{authError}</div>}
            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700"
            >
              {loggingIn ? 'Tekshirilmoqda...' : 'Kirish'}
            </button>
          </form>
          <button
            onClick={onGoStudent}
            className="mt-4 w-full py-2 text-xs font-semibold text-slate-500 hover:text-indigo-600 inline-flex items-center justify-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Talabalar sahifasiga qaytish
          </button>
        </div>
      </div>
    );
  }

  const stats = dashboard?.stats || {
    totalStudents: 32,
    completedCount: 0,
    inProgressCount: 0,
    notStartedCount: 32,
    avgScore: 0,
    maxScore: 0,
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onGoStudent}
              className="p-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
              title="Talabalar sahifasi"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
                DTTL — O‘qituvchi Paneli
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Database className="w-3.5 h-3.5" />
                Baza: {dashboard?.dbMode === 'pg' ? 'PostgreSQL (Cloud)' : 'SQLite (Lokal)'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-700"
            >
              <Download className="w-4 h-4" />
              Excel (.xlsx)
            </button>
            <button
              onClick={() => loadDashboard()}
              className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              title="Yangilash"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => {
                sessionStorage.removeItem(ADMIN_PW_KEY);
                setPassword('');
              }}
              className="p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:text-rose-600"
              title="Chiqish"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-5 space-y-5">
        {/* Stats Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Topshirganlar</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-1">
              {stats.completedCount} / {stats.totalStudents}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Hozir ishlamoqda</div>
            <div className="text-2xl font-extrabold text-amber-600 mt-1">
              {stats.inProgressCount}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">O‘rtacha ball</div>
            <div className="text-2xl font-extrabold text-indigo-600 mt-1">
              {stats.avgScore} <span className="text-sm font-semibold text-slate-400">/ 30</span>
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Eng yuqori ball</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {stats.maxScore} <span className="text-sm font-semibold text-slate-400">/ 30</span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setTab('results')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 ${
                tab === 'results' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              Natijalar
            </button>
            <button
              onClick={() => setTab('settings')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 ${
                tab === 'settings' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="w-4 h-4" />
              Sozlamalar
            </button>
            <button
              onClick={() => setTab('variants')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 ${
                tab === 'variants' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpenCheck className="w-4 h-4" />
              Test variantlari (32)
            </button>
          </div>

          {tab === 'results' && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded text-indigo-600"
              />
              Har 15 soniyada yangilash
            </label>
          )}
        </div>

        {/* TAB 1: RESULTS */}
        {tab === 'results' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Talaba yoki test muallifi bo‘yicha qidirish..."
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="all">Barcha guruhlar (32)</option>
                <option value="104/1-23 DI (o'zb)">104/1-23 DI (o'zb) (14)</option>
                <option value="104-23 DI (o'zb)">104-23 DI (o'zb) (18)</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="all">Barcha holatlar</option>
                <option value="completed">Topshirgan</option>
                <option value="in_progress">Jarayonda</option>
                <option value="not_started">Kirmagan</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">№</th>
                    <th className="px-4 py-3">Talaba</th>
                    <th className="px-4 py-3">PIN</th>
                    <th className="px-4 py-3">Holat</th>
                    <th className="px-4 py-3">Kimning testini ishladi</th>
                    <th className="px-4 py-3">Natija</th>
                    <th className="px-4 py-3">Vaqt</th>
                    <th className="px-4 py-3 text-right">Amal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row, idx) => (
                    <tr key={row.studentId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-xs text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 text-xs sm:text-sm">
                          {row.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500">{row.group}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{row.pin}</td>
                      <td className="px-4 py-3">
                        {row.status === 'completed' ? (
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                            Topshirgan
                          </span>
                        ) : row.status === 'in_progress' ? (
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700">
                            Jarayonda ({row.answeredCount}/30)
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">
                            Kirmagan
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {row.authorName || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-4 py-3">
                        {row.status === 'completed' ? (
                          <span className="font-bold text-slate-900">
                            {row.score}/30{' '}
                            <span className="text-xs font-semibold text-indigo-600">
                              ({row.percentage}%)
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDuration(row.timeSpentSeconds)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {row.status !== 'not_started' && (
                          <button
                            onClick={() => handleResetStudent(row)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:border-rose-200 inline-flex items-center gap-1"
                            title="Qayta test topshirishga ruxsat berish"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Qayta ruxsat
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: SETTINGS */}
        {tab === 'settings' && settingsDraft && (
          <div className="max-w-xl space-y-5">
            <form
              onSubmit={handleSaveSettings}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
            >
              <h2 className="font-bold text-slate-900">Imtihon sozlamalari</h2>

              <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-50 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Test topshirish faol</div>
                  <div className="text-xs text-slate-500">
                    O‘chirilsa, yangi talabalar test boshlay olmaydi (oldingilar natijasini ko‘radi)
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settingsDraft.examActive}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, examActive: e.target.checked })
                  }
                  className="w-5 h-5 accent-indigo-600"
                />
              </label>

              <div className="p-3 rounded-xl bg-slate-50">
                <label className="block text-sm font-semibold text-slate-900 mb-1">
                  Vaqt chegarasi (daqiqa)
                </label>
                <p className="text-xs text-slate-500 mb-2">
                  0 qoldirilsa, taymer bo‘lmaydi (vaqt cheklovsiz)
                </p>
                <select
                  value={settingsDraft.timerMinutes}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, timerMinutes: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  <option value={0}>Cheklovsiz (0 daqiqa)</option>
                  <option value={15}>15 daqiqa</option>
                  <option value={20}>20 daqiqa</option>
                  <option value={30}>30 daqiqa (tavsiya)</option>
                  <option value={45}>45 daqiqa</option>
                  <option value={60}>60 daqiqa</option>
                </select>
              </div>

              <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-50 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold text-slate-900">PIN-kod talab qilish</div>
                  <div className="text-xs text-slate-500">
                    Yoqilsa, talaba kirishda jadvaldagi 4 xonali PIN-kodini ham kiritishi shart bo‘ladi
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settingsDraft.pinRequired}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, pinRequired: e.target.checked })
                  }
                  className="w-5 h-5 accent-indigo-600"
                />
              </label>

              <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-slate-50 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    To‘g‘ri javoblarni ko‘rsatish
                  </div>
                  <div className="text-xs text-slate-500">
                    Yoqilsa, talaba testni tugatgach har bir savolning to‘g‘ri javobini ko‘ra oladi
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settingsDraft.showReview}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, showReview: e.target.checked })
                  }
                  className="w-5 h-5 accent-indigo-600"
                />
              </label>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700"
                >
                  {savingSettings ? 'Saqlanmoqda...' : 'Saqlash'}
                </button>
                {settingsSavedMsg && (
                  <span className="text-xs font-semibold text-emerald-600 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    {settingsSavedMsg}
                  </span>
                )}
              </div>
            </form>

            <div className="bg-white rounded-2xl border border-rose-200 p-5">
              <h3 className="font-bold text-rose-700 text-sm">Xavfli hudud</h3>
              <p className="text-xs text-slate-600 mt-1 mb-3">
                Yangi sinov boshlashdan oldin barcha saqlangan urinishlarni tozalash.
              </p>
              <button
                type="button"
                onClick={handleResetAll}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-700"
              >
                <Trash2 className="w-4 h-4" />
                Barcha natijalarni tozalash
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: VARIANTS VIEWER */}
        {tab === 'variants' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="text-sm font-semibold text-slate-800">
                Talaba variantini tanlang:
              </label>
              <select
                value={selectedVariantStudentId}
                onChange={(e) => setSelectedVariantStudentId(Number(e.target.value))}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {(dashboard?.rows || []).map((r) => (
                  <option key={r.studentId} value={r.studentId}>
                    #{r.studentId} — {r.fullName} ({r.group})
                  </option>
                ))}
              </select>
            </div>

            {variantLoading ? (
              <div className="p-8 text-center text-sm text-slate-500">Yuklanmoqda...</div>
            ) : (
              variantData && (
                <div className="space-y-3">
                  <div className="text-xs text-slate-500 px-1">
                    <strong>{variantData.student.fullName}</strong> nomiga tuzilgan{' '}
                    <strong>{variantData.questions.length}</strong> ta test savoli:
                  </div>
                  {variantData.questions.map((q, idx) => (
                    <div key={q.id} className="bg-white rounded-2xl border border-slate-200 p-4">
                      <div className="text-xs font-semibold text-indigo-600 mb-1">
                        {idx + 1}-savol • {q.lecture}-mavzu: {q.lectureTitle}
                      </div>
                      <p className="text-sm font-semibold text-slate-900 mb-2.5">{q.question}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, optIdx) => (
                          <div
                            key={optIdx}
                            className={`px-3 py-2 rounded-xl text-xs border ${
                              optIdx === q.correctIndex
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-semibold'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            <span className="font-bold mr-1.5">{LETTERS[optIdx]})</span>
                            {opt}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        )}
      </main>
    </div>
  );
}

