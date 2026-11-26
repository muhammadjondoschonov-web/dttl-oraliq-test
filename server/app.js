import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import * as XLSX from 'xlsx';
import { STUDENTS, normalizeName } from './students.js';
import {
  ensureDb,
  getDbMode,
  getSettings,
  updateSettings,
  getAttemptByTakerId,
  getAllAttempts,
  createAttempt,
  updateAttemptAnswers,
  completeAttempt,
  deleteAttemptByTakerId,
  deleteAllAttempts,
} from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TESTS_PATH = path.resolve(__dirname, 'data', 'studentTests.json');

let cachedTestSets = null;
function loadTestSets() {
  if (!cachedTestSets) {
    if (!fs.existsSync(TESTS_PATH)) {
      return {};
    }
    cachedTestSets = JSON.parse(fs.readFileSync(TESTS_PATH, 'utf8'));
  }
  return cachedTestSets;
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sanitizeQuestionsForStudent(questions, questionOrder) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  return questionOrder.map((qId, idx) => {
    const q = byId.get(qId);
    return {
      index: idx + 1,
      id: q.id,
      lecture: q.lecture,
      lectureTitle: q.lectureTitle,
      question: q.question,
      options: q.options.map((opt, optIdx) => {
        const cleaned = String(opt).trimEnd().replace(/\.+$/, '');
        return optIdx === q.correctIndex ? `${cleaned}.` : cleaned;
      }),
    };
  });
}

function gradeAttempt(questions, answersMap) {
  let score = 0;
  for (const q of questions) {
    const chosen = answersMap?.[q.id];
    if (typeof chosen === 'number' && chosen === q.correctIndex) {
      score += 1;
    }
  }
  return score;
}

function buildReview(questions, questionOrder, answersMap) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  return questionOrder.map((qId, idx) => {
    const q = byId.get(qId);
    const chosen = typeof answersMap?.[q.id] === 'number' ? answersMap[q.id] : null;
    return {
      index: idx + 1,
      id: q.id,
      lecture: q.lecture,
      lectureTitle: q.lectureTitle,
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      chosenIndex: chosen,
      isCorrect: chosen === q.correctIndex,
    };
  });
}

async function finalizeIfExpired(attempt, settings) {
  if (!attempt || attempt.status !== 'in_progress' || settings.timerMinutes <= 0) {
    return attempt;
  }
  const startedMs = new Date(attempt.started_at).getTime();
  const deadlineMs = startedMs + settings.timerMinutes * 60 * 1000;
  const nowMs = Date.now();
  if (nowMs < deadlineMs) {
    return attempt;
  }
  const testSets = loadTestSets();
  const questions = testSets[String(attempt.author_student_id)] || [];
  const answers = JSON.parse(attempt.answers_json || '{}');
  const score = gradeAttempt(questions, answers);
  const timeSpentSeconds = settings.timerMinutes * 60;
  return completeAttempt(attempt.taker_student_id, {
    answers,
    score,
    submittedAt: new Date(deadlineMs).toISOString(),
    timeSpentSeconds,
  });
}

function formatAttemptResponse(attempt, settings) {
  const testSets = loadTestSets();
  const questions = testSets[String(attempt.author_student_id)] || [];
  const questionOrder = JSON.parse(attempt.question_order_json);
  const answers = JSON.parse(attempt.answers_json || '{}');

  const startedMs = new Date(attempt.started_at).getTime();
  const remainingSeconds =
    settings.timerMinutes > 0
      ? Math.max(0, Math.floor((startedMs + settings.timerMinutes * 60 * 1000 - Date.now()) / 1000))
      : null;

  const base = {
    taker: {
      id: attempt.taker_student_id,
      fullName: attempt.taker_name,
      group: attempt.taker_group,
    },
    author: {
      id: attempt.author_student_id,
      fullName: attempt.author_name,
      group: attempt.author_group,
    },
    status: attempt.status,
    startedAt: attempt.started_at,
    submittedAt: attempt.submitted_at,
    timeSpentSeconds: attempt.time_spent_seconds,
    timerMinutes: settings.timerMinutes,
    remainingSeconds,
    totalQuestions: attempt.total_questions,
  };

  if (attempt.status === 'completed') {
    return {
      ...base,
      score: attempt.score,
      percentage: Math.round((attempt.score / attempt.total_questions) * 100),
      showReview: settings.showReview,
      review: settings.showReview ? buildReview(questions, questionOrder, answers) : null,
    };
  }

  return {
    ...base,
    answers,
    questions: sanitizeQuestionsForStudent(questions, questionOrder),
  };
}

function requireAdmin(req, res, next) {
  const adminPassword = process.env.ADMIN_PASSWORD || 'dttl2026';
  const auth = req.headers['x-admin-password'];
  if (!auth || auth !== adminPassword) {
    return res.status(401).json({ error: "Admin paroli noto'g'ri" });
  }
  return next();
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', async (_req, res, next) => {
    try {
      await ensureDb();
      next();
    } catch (err) {
      console.error('DB init error:', err);
      res.status(500).json({ error: "Ma'lumotlar bazasiga ulanishda xatolik" });
    }
  });

  app.get('/api/health', async (_req, res) => {
    const testSets = loadTestSets();
    res.json({
      ok: true,
      dbMode: getDbMode(),
      studentsCount: STUDENTS.length,
      testSetsCount: Object.keys(testSets).length,
    });
  });

  // Public config & student search list (without PINs!)
  app.get('/api/public/init', async (_req, res) => {
    const settings = await getSettings();
    res.json({
      settings,
      students: STUDENTS.map(({ id, fullName, group }) => ({
        id,
        fullName,
        group,
        normalized: normalizeName(fullName),
      })),
    });
  });

  // Student starts or resumes exam
  app.post('/api/attempt/start', async (req, res) => {
    const { studentId, typedName, pin } = req.body || {};
    const settings = await getSettings();

    let student = null;
    if (studentId) {
      student = STUDENTS.find((s) => s.id === Number(studentId));
    } else if (typedName) {
      const norm = normalizeName(typedName);
      const exact = STUDENTS.filter((s) => normalizeName(s.fullName) === norm);
      if (exact.length === 1) {
        student = exact[0];
      } else {
        const partial = STUDENTS.filter((s) => normalizeName(s.fullName).includes(norm));
        if (partial.length === 1 && norm.length >= 4) {
          student = partial[0];
        }
      }
    }

    if (!student) {
      return res.status(404).json({
        error: "Talaba ro'yxatdan topilmadi. Ism-familiyangizni kiriting va ro'yxatdan tanlang.",
      });
    }

    if (settings.pinRequired) {
      if (!pin || String(pin).trim() !== student.pin) {
        return res.status(403).json({ error: "PIN-kod noto'g'ri" });
      }
    }

    let existing = await getAttemptByTakerId(student.id);
    existing = await finalizeIfExpired(existing, settings);

    if (existing) {
      return res.json(formatAttemptResponse(existing, settings));
    }

    if (!settings.examActive) {
      return res.status(403).json({ error: "Hozircha test topshirish o'qituvchi tomonidan yopilgan." });
    }

    const testSets = loadTestSets();
    // Pick randomly from all OTHER students who have a 30-question test set
    const candidates = STUDENTS.filter(
      (s) => s.id !== student.id && Array.isArray(testSets[String(s.id)]) && testSets[String(s.id)].length > 0
    );
    if (candidates.length === 0) {
      return res.status(500).json({ error: 'Test bazasi tayyor emas.' });
    }

    const randomAuthor = candidates[crypto.randomInt(0, candidates.length)];
    const authorQuestions = testSets[String(randomAuthor.id)];
    const questionOrder = shuffleArray(authorQuestions.map((q) => q.id));

    const created = await createAttempt({
      takerStudentId: student.id,
      takerName: student.fullName,
      takerGroup: student.group,
      authorStudentId: randomAuthor.id,
      authorName: randomAuthor.fullName,
      authorGroup: randomAuthor.group,
      questionOrder,
      answers: {},
      totalQuestions: authorQuestions.length,
      startedAt: new Date().toISOString(),
    });

    return res.json(formatAttemptResponse(created, settings));
  });

  // Autosave single/all answers
  app.post('/api/attempt/answer', async (req, res) => {
    const { studentId, answers } = req.body || {};
    if (!studentId || typeof answers !== 'object' || answers === null) {
      return res.status(400).json({ error: "Noto'g'ri so'rov" });
    }

    const settings = await getSettings();
    let attempt = await getAttemptByTakerId(Number(studentId));
    if (!attempt) {
      return res.status(404).json({ error: 'Faol test topilmadi' });
    }
    attempt = await finalizeIfExpired(attempt, settings);
    if (attempt.status === 'completed') {
      return res.status(409).json({
        error: 'Test vaqti tugagan yoki allaqachon yakunlangan',
        result: formatAttemptResponse(attempt, settings),
      });
    }

    const existingAnswers = JSON.parse(attempt.answers_json || '{}');
    const merged = { ...existingAnswers };
    for (const [qId, optIdx] of Object.entries(answers)) {
      if (typeof optIdx === 'number' && optIdx >= 0 && optIdx <= 3) {
        merged[qId] = optIdx;
      }
    }
    await updateAttemptAnswers(Number(studentId), merged);
    return res.json({ ok: true, savedCount: Object.keys(merged).length });
  });

  // Final submit
  app.post('/api/attempt/submit', async (req, res) => {
    const { studentId, answers } = req.body || {};
    if (!studentId) {
      return res.status(400).json({ error: 'studentId kerak' });
    }

    const settings = await getSettings();
    let attempt = await getAttemptByTakerId(Number(studentId));
    if (!attempt) {
      return res.status(404).json({ error: 'Test urinishi topilmadi' });
    }

    attempt = await finalizeIfExpired(attempt, settings);
    if (attempt.status === 'completed') {
      return res.json(formatAttemptResponse(attempt, settings));
    }

    const existingAnswers = JSON.parse(attempt.answers_json || '{}');
    const merged = { ...existingAnswers };
    if (answers && typeof answers === 'object') {
      for (const [qId, optIdx] of Object.entries(answers)) {
        if (typeof optIdx === 'number' && optIdx >= 0 && optIdx <= 3) {
          merged[qId] = optIdx;
        }
      }
    }

    const testSets = loadTestSets();
    const questions = testSets[String(attempt.author_student_id)] || [];
    const score = gradeAttempt(questions, merged);
    const now = new Date();
    const startedMs = new Date(attempt.started_at).getTime();
    const rawSpent = Math.max(1, Math.round((now.getTime() - startedMs) / 1000));
    const timeSpentSeconds =
      settings.timerMinutes > 0 ? Math.min(rawSpent, settings.timerMinutes * 60) : rawSpent;

    const completed = await completeAttempt(Number(studentId), {
      answers: merged,
      score,
      submittedAt: now.toISOString(),
      timeSpentSeconds,
    });

    return res.json(formatAttemptResponse(completed, settings));
  });

  // ---------------- ADMIN ROUTES ----------------
  app.post('/api/admin/login', requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/admin/dashboard', requireAdmin, async (_req, res) => {
    const settings = await getSettings();
    const rawAttempts = await getAllAttempts();
    // Auto-finalize any expired in-progress attempts before reporting
    const attempts = [];
    for (const a of rawAttempts) {
      attempts.push(await finalizeIfExpired(a, settings));
    }

    const attemptByTaker = new Map(attempts.map((a) => [a.taker_student_id, a]));
    const rows = STUDENTS.map((student) => {
      const att = attemptByTaker.get(student.id);
      if (!att) {
        return {
          studentId: student.id,
          fullName: student.fullName,
          group: student.group,
          pin: student.pin,
          status: 'not_started',
          authorStudentId: null,
          authorName: null,
          score: null,
          totalQuestions: 30,
          percentage: null,
          answeredCount: 0,
          timeSpentSeconds: null,
          startedAt: null,
          submittedAt: null,
        };
      }
      const answers = JSON.parse(att.answers_json || '{}');
      return {
        studentId: student.id,
        fullName: student.fullName,
        group: student.group,
        pin: student.pin,
        status: att.status,
        authorStudentId: att.author_student_id,
        authorName: att.author_name,
        authorGroup: att.author_group,
        score: att.status === 'completed' ? att.score : null,
        totalQuestions: att.total_questions,
        percentage:
          att.status === 'completed'
            ? Math.round((att.score / att.total_questions) * 100)
            : null,
        answeredCount: Object.keys(answers).length,
        timeSpentSeconds: att.time_spent_seconds,
        startedAt: att.started_at,
        submittedAt: att.submitted_at,
      };
    });

    const completedRows = rows.filter((r) => r.status === 'completed');
    const avgScore =
      completedRows.length > 0
        ? Number(
            (
              completedRows.reduce((sum, r) => sum + (r.score || 0), 0) /
              completedRows.length
            ).toFixed(1)
          )
        : 0;
    const maxScore =
      completedRows.length > 0
        ? Math.max(...completedRows.map((r) => r.score || 0))
        : 0;

    res.json({
      dbMode: getDbMode(),
      settings,
      stats: {
        totalStudents: STUDENTS.length,
        completedCount: completedRows.length,
        inProgressCount: rows.filter((r) => r.status === 'in_progress').length,
        notStartedCount: rows.filter((r) => r.status === 'not_started').length,
        avgScore,
        maxScore,
      },
      rows,
    });
  });

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    const updated = await updateSettings(req.body || {});
    res.json({ settings: updated });
  });

  app.delete('/api/admin/attempt/:studentId', requireAdmin, async (req, res) => {
    const studentId = Number(req.params.studentId);
    if (!studentId) return res.status(400).json({ error: 'Invalid studentId' });
    await deleteAttemptByTakerId(studentId);
    res.json({ ok: true });
  });

  app.delete('/api/admin/attempts', requireAdmin, async (_req, res) => {
    await deleteAllAttempts();
    res.json({ ok: true });
  });

  app.get('/api/admin/variants/:studentId', requireAdmin, (req, res) => {
    const studentId = Number(req.params.studentId);
    const student = STUDENTS.find((s) => s.id === studentId);
    if (!student) return res.status(404).json({ error: 'Talaba topilmadi' });
    const testSets = loadTestSets();
    const questions = testSets[String(studentId)] || [];
    res.json({ student, questions });
  });

  app.get('/api/admin/export.xlsx', requireAdmin, async (_req, res) => {
    const settings = await getSettings();
    const rawAttempts = await getAllAttempts();
    const attempts = [];
    for (const a of rawAttempts) {
      attempts.push(await finalizeIfExpired(a, settings));
    }
    const attemptByTaker = new Map(attempts.map((a) => [a.taker_student_id, a]));

    const exportData = STUDENTS.map((s, idx) => {
      const att = attemptByTaker.get(s.id);
      const statusLabel = !att
        ? 'Kirmagan'
        : att.status === 'completed'
        ? 'Topshirgan'
        : 'Jarayonda';
      const mins = att?.time_spent_seconds
        ? `${Math.floor(att.time_spent_seconds / 60)} daq ${att.time_spent_seconds % 60} son`
        : '';
      return {
        '№': idx + 1,
        'Talaba F.I.Sh.': s.fullName,
        'Guruh': s.group,
        'Holat': statusLabel,
        'Kimning testini ishladi': att?.author_name || '',
        "To'g'ri javoblar": att?.status === 'completed' ? att.score : '',
        'Jami savollar': att ? att.total_questions : 30,
        'Foiz (%)':
          att?.status === 'completed'
            ? Math.round((att.score / att.total_questions) * 100)
            : '',
        'Sarflangan vaqt': mins,
        'Topshirilgan vaqt': att?.submitted_at
          ? new Date(att.submitted_at).toLocaleString('uz-UZ')
          : '',
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    ws['!cols'] = [
      { wch: 4 },
      { wch: 42 },
      { wch: 20 },
      { wch: 14 },
      { wch: 42 },
      { wch: 16 },
      { wch: 14 },
      { wch: 10 },
      { wch: 18 },
      { wch: 22 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Natijalar');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="DTTL_2_oraliq_natijalar.xlsx"');
    res.send(buffer);
  });

  // Serve built frontend in production (when not handled by Vercel static CDN)
  const distDir = path.resolve(__dirname, '..', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

