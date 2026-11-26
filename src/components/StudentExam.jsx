import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Grid3X3,
  ChevronLeft,
  ChevronRight,
  Search,
  UserCheck,
  AlertTriangle,
  Award,
  Send,
  X,
  LogOut,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';
import { api, normalizeName } from '../api.js';

const LETTERS = ['A', 'B', 'C', 'D'];
const SESSION_KEY = 'dttl_active_student_id';

function formatTimer(totalSec) {
  if (totalSec === null || totalSec === undefined) return '';
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDuration(totalSec) {
  if (!totalSec) return '0 soniya';
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s} soniya`;
  return `${m} daq ${s} son`;
}

export default function StudentExam({ onGoAdmin }) {
  const [initLoading, setInitLoading] = useState(true);
  const [initError, setInitError] = useState('');
  const [settings, setSettings] = useState({
    timerMinutes: 30,
    pinRequired: false,
    examActive: true,
    showReview: false,
  });
  const [students, setStudents] = useState([]);

  // Login form state
  const [searchText, setSearchText] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [startError, setStartError] = useState('');
  const [starting, setStarting] = useState(false);

  // Active attempt / Result state
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [saveState, setSaveState] = useState('saved'); // 'saved' | 'saving' | 'error'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const answersRef = useRef({});
  answersRef.current = answers;
  const submittingRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await api.getPublicInit();
        if (!mounted) return;
        setSettings(data.settings);
        setStudents(data.students);

        const savedId = sessionStorage.getItem(SESSION_KEY);
        if (savedId && !data.settings.pinRequired) {
          try {
            const resumed = await api.startAttempt({ studentId: Number(savedId) });
            if (!mounted) return;
            applyAttempt(resumed);
          } catch {
            sessionStorage.removeItem(SESSION_KEY);
          }
        }
      } catch (err) {
        if (mounted) setInitError(err.message || "Server bilan bog'lanishda xatolik");
      } finally {
        if (mounted) setInitLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  function applyAttempt(data) {
    setAttempt(data);
    setAnswers(data.answers || {});
    setCurrentIdx(0);
    setSecondsLeft(data.remainingSeconds);
    if (data?.taker?.id) {
      sessionStorage.setItem(SESSION_KEY, String(data.taker.id));
    }
  }

  // Countdown timer
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress' || attempt.remainingSeconds === null) {
      return;
    }
    const deadlineMs = Date.now() + attempt.remainingSeconds * 1000;
    const id = setInterval(() => {
      const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem <= 0 && !submittingRef.current) {
        clearInterval(id);
        handleFinalSubmit(true);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [attempt?.taker?.id, attempt?.status, attempt?.startedAt]);

  const filteredStudents = useMemo(() => {
    const tokens = normalizeName(searchText).split(' ').filter(Boolean);
    if (tokens.length === 0) return students;
    return students.filter((s) => tokens.every((t) => s.normalized.includes(t)));
  }, [searchText, students]);

  async function handleStart(e) {
    e.preventDefault();
    setStartError('');
    if (!selectedStudent && !searchText.trim()) {
      setStartError("Iltimos, ism-familiyangizni kiriting va ro'yxatdan tanlang.");
      return;
    }
    setStarting(true);
    try {
      const data = await api.startAttempt({
        studentId: selectedStudent?.id,
        typedName: selectedStudent ? undefined : searchText.trim(),
        pin: settings.pinRequired ? pin.trim() : undefined,
      });
      applyAttempt(data);
    } catch (err) {
      setStartError(err.message);
    } finally {
      setStarting(false);
    }
  }

  async function handleSelectOption(questionId, optionIndex) {
    const next = { ...answers, [questionId]: optionIndex };
    setAnswers(next);
    setSaveState('saving');
    try {
      await api.saveAnswer({
        studentId: attempt.taker.id,
        answers: { [questionId]: optionIndex },
      });
      setSaveState('saved');
    } catch (err) {
      if (err.status === 409) {
        // Time expired or already submitted — refresh attempt result
        const refreshed = await api.submitAttempt({
          studentId: attempt.taker.id,
          answers: next,
        });
        applyAttempt(refreshed);
        return;
      }
      setSaveState('error');
    }
  }

  async function handleFinalSubmit(auto = false) {
    if (submittingRef.current || !attempt) return;
    submittingRef.current = true;
    setSubmitting(true);
    setConfirmOpen(false);
    try {
      const result = await api.submitAttempt({
        studentId: attempt.taker.id,
        answers: answersRef.current,
      });
      applyAttempt(result);
    } catch (err) {
      if (!auto) alert(err.message || 'Topshirishda xatolik yuz berdi');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem(SESSION_KEY);
    setAttempt(null);
    setAnswers({});
    setSelectedStudent(null);
    setSearchText('');
    setPin('');
    setStartError('');
    setSecondsLeft(null);
  }

  if (initLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center max-w-sm w-full">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-600 font-medium">Yuklanmoqda...</p>
        </div>
      </div>
    );
  }

  if (initError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-rose-200 p-6 text-center max-w-sm w-full">
          <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto mb-2" />
          <p className="text-slate-800 font-semibold mb-1">Ulanishda xatolik</p>
          <p className="text-sm text-slate-500 mb-4">{initError}</p>
          <button
            onClick={() => window.location.reload()}
            className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-semibold"
          >
            Qayta urinish
          </button>
        </div>
      </div>
    );
  }

  // -------------------- RESULT VIEW --------------------
  if (attempt?.status === 'completed') {
    const pct = attempt.percentage ?? 0;
    const badgeColor =
      pct >= 80
        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
        : pct >= 60
        ? 'text-amber-700 bg-amber-50 border-amber-200'
        : 'text-rose-700 bg-rose-50 border-rose-200';

    return (
      <div className="min-h-screen bg-slate-50 py-6 px-4 pb-16">
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3">
              <Award className="w-8 h-8" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Test yakunlandi!</h1>
            <p className="text-sm text-slate-500 mt-1">Natijangiz bazada muvaffaqiyatli saqlandi</p>

            <div className={`mt-5 inline-flex flex-col items-center px-8 py-4 rounded-2xl border ${badgeColor}`}>
              <span className="text-4xl font-extrabold tracking-tight">
                {attempt.score} / {attempt.totalQuestions}
              </span>
              <span className="text-sm font-semibold mt-1">{pct}% to‘g‘ri javob</span>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-sm">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-xs text-slate-500">Topshirgan talaba</div>
                <div className="font-semibold text-slate-900 mt-0.5">{attempt.taker.fullName}</div>
                <div className="text-xs text-indigo-600 font-medium mt-0.5">{attempt.taker.group}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-xs text-slate-500">Tushgan variant muallifi</div>
                <div className="font-semibold text-slate-900 mt-0.5">{attempt.author.fullName}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Sarflangan vaqt: {formatDuration(attempt.timeSpentSeconds)}
                </div>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="mt-6 w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-900 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-800"
            >
              <LogOut className="w-4 h-4" />
              Bosh sahifaga qaytish
            </button>
          </div>

          {attempt.showReview && attempt.review ? (
            <div className="space-y-3">
              <h2 className="text-base font-bold text-slate-800 px-1">Javoblar tahlili</h2>
              {attempt.review.map((item) => (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border p-4 ${
                    item.isCorrect ? 'border-emerald-200' : 'border-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-slate-500">
                      Savol {item.index} • {item.lecture}-mavzu
                    </span>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                        item.isCorrect
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {item.isCorrect ? "To'g'ri" : "Noto'g'ri"}
                    </span>
                  </div>
                  <p className="font-medium text-slate-900 text-sm mb-3">{item.question}</p>
                  <div className="space-y-1.5">
                    {item.options.map((opt, idx) => {
                      const isCorrectOpt = idx === item.correctIndex;
                      const isChosenOpt = idx === item.chosenIndex;
                      let cls = 'bg-slate-50 border-slate-200 text-slate-700';
                      if (isCorrectOpt) cls = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-medium';
                      else if (isChosenOpt) cls = 'bg-rose-50 border-rose-400 text-rose-900';

                      return (
                        <div key={idx} className={`px-3 py-2 rounded-xl border text-xs sm:text-sm flex gap-2 ${cls}`}>
                          <span className="font-bold">{LETTERS[idx]})</span>
                          <span className="flex-1">{opt}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center text-xs sm:text-sm text-slate-500">
              Savollarning to‘g‘ri javoblari tahlili o‘qituvchi ruxsat bergandan so‘ng ko‘rinadi.
            </div>
          )}
        </div>
      </div>
    );
  }

  // -------------------- ACTIVE EXAM VIEW --------------------
  if (attempt?.status === 'in_progress') {
    const questions = attempt.questions || [];
    const currentQ = questions[currentIdx];
    const answeredCount = Object.keys(answers).length;
    const unansweredIndices = questions
      .map((q, i) => (answers[q.id] === undefined ? i : -1))
      .filter((i) => i !== -1);

    const timerDanger = secondsLeft !== null && secondsLeft <= 60;
    const timerWarn = secondsLeft !== null && secondsLeft > 60 && secondsLeft <= 300;

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-3 py-2.5">
          <div className="max-w-2xl mx-auto">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {attempt.taker.fullName}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  Test muallifi: <span className="font-medium text-indigo-600">{attempt.author.fullName}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {secondsLeft !== null && (
                  <div
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 border ${
                      timerDanger
                        ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                        : timerWarn
                        ? 'bg-amber-50 text-amber-700 border-amber-300'
                        : 'bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {formatTimer(secondsLeft)}
                  </div>
                )}

                <button
                  onClick={() => setDrawerOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1"
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  {answeredCount}/{questions.length}
                </button>
              </div>
            </div>

            {/* Progress bar */}
            <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${Math.round((answeredCount / questions.length) * 100)}%` }}
              />
            </div>
          </div>
        </header>

        {/* Main Question Area */}
        <main className="flex-1 px-3 py-4 pb-24">
          <div className="max-w-2xl mx-auto">
            {currentQ && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-6">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold">
                    Savol {currentIdx + 1} / {questions.length}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg truncate max-w-[60%]">
                    {currentQ.lecture}-mavzu: {currentQ.lectureTitle}
                  </span>
                </div>

                <h2 className="text-base sm:text-lg font-semibold text-slate-900 leading-relaxed mb-5">
                  {currentQ.question}
                </h2>

                <div className="space-y-2.5">
                  {currentQ.options.map((opt, idx) => {
                    const selected = answers[currentQ.id] === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectOption(currentQ.id, idx)}
                        className={`w-full text-left p-3.5 sm:p-4 rounded-xl border-2 transition-all flex items-start gap-3 active:scale-[0.99] ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                            selected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {LETTERS[idx]}
                        </span>
                        <span className="text-sm sm:text-base leading-snug flex-1">{opt}</span>
                        {selected && <CheckCircle2 className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {saveState === 'saving'
                      ? 'Saqlanmoqda...'
                      : saveState === 'error'
                      ? 'Internet sust — qayta uriniladi'
                      : 'Javob bazaga saqlandi'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    className="text-indigo-600 font-semibold hover:underline"
                  >
                    Muddatidan oldin yakunlash
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Bottom Sticky Navigation */}
        <footer className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 px-3 py-3">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="flex-1 py-3 px-4 rounded-xl border border-slate-300 bg-white text-slate-800 font-semibold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              Oldingi
            </button>

            {currentIdx < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                className="flex-[1.4] py-3 px-4 rounded-xl bg-indigo-600 text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-indigo-700"
              >
                Keyingi
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="flex-[1.4] py-3 px-4 rounded-xl bg-emerald-600 text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:bg-emerald-700"
              >
                <Send className="w-4 h-4" />
                Yakunlash
              </button>
            )}
          </div>
        </footer>

        {/* Question Map Drawer Modal */}
        {drawerOpen && (
          <div className="fixed inset-0 z-40 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-bold text-slate-900">Savollar xaritasi</h3>
                  <p className="text-xs text-slate-500">
                    {answeredCount} ta belgilangan, {unansweredIndices.length} ta qoldi
                  </p>
                </div>
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-lg bg-slate-100 text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-6 gap-2">
                {questions.map((q, i) => {
                  const isAnswered = answers[q.id] !== undefined;
                  const isCurrent = i === currentIdx;
                  return (
                    <button
                      key={q.id}
                      onClick={() => {
                        setCurrentIdx(i);
                        setDrawerOpen(false);
                      }}
                      className={`h-11 rounded-xl text-sm font-bold border transition-all ${
                        isCurrent
                          ? 'ring-2 ring-indigo-600 ring-offset-1 border-indigo-600 ' +
                            (isAnswered ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-700')
                          : isAnswered
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => {
                  setDrawerOpen(false);
                  setConfirmOpen(true);
                }}
                className="mt-5 w-full py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm"
              >
                Testni yakunlash va topshirish
              </button>
            </div>
          </div>
        )}

        {/* Submit Confirmation Modal */}
        {confirmOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl p-5 shadow-xl">
              <h3 className="text-lg font-bold text-slate-900">Testni topshirasizmi?</h3>
              <p className="text-sm text-slate-600 mt-1.5">
                Siz <strong>{questions.length}</strong> ta savoldan{' '}
                <strong>{answeredCount}</strong> tasiga javob berdingiz.
              </p>

              {unansweredIndices.length > 0 && (
                <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Hali <strong>{unansweredIndices.length}</strong> ta savol javobsiz qolgan (№{' '}
                  {unansweredIndices.slice(0, 6).map((i) => i + 1).join(', ')}
                  {unansweredIndices.length > 6 ? '...' : ''}).
                </div>
              )}

              <div className="mt-5 flex flex-col gap-2">
                {unansweredIndices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentIdx(unansweredIndices[0]);
                      setConfirmOpen(false);
                    }}
                    className="w-full py-2.5 rounded-xl bg-amber-100 text-amber-900 font-semibold text-sm"
                  >
                    Javobsiz savolga qaytish (#{unansweredIndices[0] + 1})
                  </button>
                )}
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleFinalSubmit(false)}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-semibold text-sm disabled:opacity-60"
                >
                  {submitting ? 'Yuborilmoqda...' : 'Ha, yakunlash va topshirish'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-slate-100 text-slate-700 font-semibold text-sm"
                >
                  Bekor qilish
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // -------------------- LOGIN VIEW --------------------
  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 via-slate-50 to-slate-100 flex flex-col justify-between p-4">
      <div className="max-w-md w-full mx-auto pt-4 sm:pt-10">
        <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-6 sm:p-7">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                DTTL Fani
              </span>
              <h1 className="text-xl font-extrabold text-slate-900 leading-tight">
                2-Oraliq Nazorat
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-5">
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-center">
              <div className="text-xs text-slate-500">Savollar soni</div>
              <div className="text-sm font-bold text-slate-900">30 ta test</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-center">
              <div className="text-xs text-slate-500">Vaqt chegarasi</div>
              <div className="text-sm font-bold text-slate-900">
                {settings.timerMinutes > 0 ? `${settings.timerMinutes} daqiqa` : 'Cheklovsiz'}
              </div>
            </div>
          </div>

          <div className="mb-5 p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900 leading-relaxed">
            Ismingizni yozib kiring. Tizim sizga <strong>o‘zingizdan boshqa</strong> biror
            guruhdoshingizning <strong>30 talik</strong> testini tasodifiy (random) tarzda beradi.
          </div>

          {!settings.examActive && (
            <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              Test topshirish hozircha yopiq. Agar avval topshirgan bo‘lsangiz, ismingizni yozib
              natijangizni ko‘rishingiz mumkin.
            </div>
          )}

          <form onSubmit={handleStart} className="space-y-4">
            <div className="relative">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Ism va familiyangiz (F.I.Sh.)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setSelectedStudent(null);
                    setDropdownOpen(true);
                    setStartError('');
                  }}
                  placeholder="Masalan: Abdullayeva yoki Dastan..."
                  className="w-full pl-10 pr-9 py-3 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchText('');
                      setSelectedStudent(null);
                      setDropdownOpen(true);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {selectedStudent && (
                <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
                  <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold truncate">{selectedStudent.fullName}</div>
                    <div className="text-emerald-700">{selectedStudent.group}</div>
                  </div>
                </div>
              )}

              {dropdownOpen && !selectedStudent && (
                <div className="mt-1.5 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500 text-center">
                      Ro‘yxatda bunday ism topilmadi
                    </div>
                  ) : (
                    filteredStudents.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedStudent(s);
                          setSearchText(s.fullName);
                          setDropdownOpen(false);
                          setStartError('');
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-indigo-50 transition-colors"
                      >
                        <div className="text-xs font-bold text-slate-900">{s.fullName}</div>
                        <div className="text-[11px] text-slate-500">{s.group}</div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {settings.pinRequired && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Shaxsiy PIN-kod (4 raqam)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Masalan: 1401"
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            {startError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {startError}
              </div>
            )}

            <button
              type="submit"
              disabled={starting}
              className="w-full py-3.5 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 active:scale-[0.99] transition-all disabled:opacity-60"
            >
              {starting ? 'Yuklanmoqda...' : 'Testni boshlash'}
            </button>
          </form>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto pt-6 pb-2 text-center">
        <button
          type="button"
          onClick={onGoAdmin}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
        >
          <ShieldCheck className="w-4 h-4" />
          O‘qituvchi (Admin) paneliga kirish
        </button>
      </div>
    </div>
  );
}

