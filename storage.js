/* StudyFlow — persistência no localStorage, com validação e backup em JSON. */
(function () {
  'use strict';

  const KEY = 'studyflow:data';
  const VERSION = 1;

  function emptyData() {
    return { version: VERSION, subjects: [], tasks: [], exams: [], blocks: [], prepPlans: [] };
  }

  const isStr = (v) => typeof v === 'string';
  const isDate = (v) => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const isTime = (v) => isStr(v) && /^\d{2}:\d{2}$/.test(v);
  const isNum = (v) => typeof v === 'number' && isFinite(v);

  /* Limpa e valida os dados (vindos do localStorage ou de um backup importado).
     Itens inválidos são descartados; lança erro se a estrutura não for reconhecida. */
  function sanitize(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Formato não reconhecido.');
    const keys = ['subjects', 'tasks', 'exams', 'blocks', 'prepPlans'];
    if (!keys.some((k) => Array.isArray(raw[k]))) throw new Error('O arquivo não contém dados do StudyFlow.');
    const arr = (k) => (Array.isArray(raw[k]) ? raw[k] : []).filter((x) => x && typeof x === 'object' && isStr(x.id) && x.id);

    const subjects = arr('subjects')
      .filter((s) => isStr(s.name) && s.name.trim())
      .map((s) => ({
        id: s.id,
        name: s.name.trim().slice(0, 60),
        color: isStr(s.color) && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#5ea2ff',
        teacher: isStr(s.teacher) ? s.teacher.slice(0, 60) : '',
        goal: isNum(s.goal) && s.goal >= 0 ? Math.min(s.goal, 100) : 0,
        createdAt: isNum(s.createdAt) ? s.createdAt : Date.now()
      }));
    const ids = new Set(subjects.map((s) => s.id));
    const subj = (v) => (isStr(v) && ids.has(v) ? v : '');

    const tasks = arr('tasks')
      .filter((t) => isStr(t.title) && t.title.trim())
      .map((t) => ({
        id: t.id,
        title: t.title.trim().slice(0, 140),
        subjectId: subj(t.subjectId),
        due: isDate(t.due) ? t.due : '',
        priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : 'medium',
        notes: isStr(t.notes) ? t.notes.slice(0, 500) : '',
        done: t.done === true,
        doneAt: isNum(t.doneAt) ? t.doneAt : null,
        createdAt: isNum(t.createdAt) ? t.createdAt : Date.now()
      }));

    const exams = arr('exams')
      .filter((e) => isStr(e.title) && e.title.trim() && isDate(e.date) && subj(e.subjectId))
      .map((e) => ({
        id: e.id,
        subjectId: e.subjectId,
        title: e.title.trim().slice(0, 80),
        date: e.date,
        time: isTime(e.time) ? e.time : '',
        topics: isStr(e.topics) ? e.topics.slice(0, 500) : '',
        grade: isNum(e.grade) ? e.grade : null,
        maxGrade: isNum(e.maxGrade) && e.maxGrade > 0 ? e.maxGrade : 10,
        createdAt: isNum(e.createdAt) ? e.createdAt : Date.now()
      }));

    const blocks = arr('blocks')
      .filter((b) => isDate(b.date) && isTime(b.start) && isNum(b.duration) && b.duration > 0 && subj(b.subjectId))
      .map((b) => ({
        id: b.id,
        subjectId: b.subjectId,
        date: b.date,
        start: b.start,
        duration: Math.min(Math.round(b.duration), 720),
        topic: isStr(b.topic) ? b.topic.slice(0, 120) : '',
        done: b.done === true
      }));

    const numOrNull = (v) => (isNum(v) && v >= 0 ? v : null);
    const examIds = new Set(exams.map((e) => e.id));
    const KINDS = ['study', 'practice', 'review', 'simulado', 'rest', 'pause'];
    const prepPlans = arr('prepPlans')
      .filter((p) => isStr(p.title) && p.title.trim() && isDate(p.examDate) && subj(p.subjectId) && Array.isArray(p.topics))
      .map((p) => {
        const topics = p.topics
          .filter((t) => t && isStr(t.id) && isStr(t.name) && t.name.trim())
          .slice(0, 60)
          .map((t) => ({ id: t.id, name: t.name.trim().slice(0, 120), difficulty: [1, 2, 3].includes(t.difficulty) ? t.difficulty : 2, hard: t.hard === true }));
        const tids = new Set(topics.map((t) => t.id));
        const tid = (v) => (isStr(v) && tids.has(v) ? v : null);
        const score = (s) => (s && isNum(s.correct) && isNum(s.total) && s.total > 0 && s.correct >= 0 && s.correct <= s.total ? { correct: s.correct, total: s.total } : null);
        const maxGrade = isNum(p.maxGrade) && p.maxGrade > 0 ? p.maxGrade : 10;
        return {
          id: p.id,
          title: p.title.trim().slice(0, 80),
          subjectId: p.subjectId,
          examDate: p.examDate,
          examTime: isTime(p.examTime) ? p.examTime : '',
          examId: isStr(p.examId) && examIds.has(p.examId) ? p.examId : '',
          status: ['', 'good', 'ok', 'struggling'].includes(p.status) ? p.status : '',
          currentGrade: numOrNull(p.currentGrade),
          minGrade: numOrNull(p.minGrade),
          targetGrade: numOrNull(p.targetGrade),
          maxGrade,
          dailyMinutes: isNum(p.dailyMinutes) ? Math.min(480, Math.max(15, Math.round(p.dailyMinutes))) : 60,
          weekdays: Array.isArray(p.weekdays) ? [...new Set(p.weekdays.filter((d) => [0, 1, 2, 3, 4, 5, 6].includes(d)))].sort() : [0, 1, 2, 3, 4],
          topics,
          tasks: (Array.isArray(p.tasks) ? p.tasks : [])
            .filter((t) => t && isStr(t.id) && isDate(t.date) && KINDS.includes(t.kind) && isStr(t.title))
            .map((t) => ({
              id: t.id, date: t.date, kind: t.kind, topicId: tid(t.topicId),
              minutes: isNum(t.minutes) && t.minutes >= 0 ? Math.min(480, Math.round(t.minutes)) : 0,
              title: t.title.slice(0, 200), detail: isStr(t.detail) ? t.detail.slice(0, 400) : '',
              done: t.done === true, doneAt: isNum(t.doneAt) ? t.doneAt : null, score: score(t.score)
            })),
          quizzes: (Array.isArray(p.quizzes) ? p.quizzes : [])
            .filter((q) => q && isStr(q.id) && isNum(q.at) && ['self', 'own', 'ai'].includes(q.mode) && Array.isArray(q.results))
            .map((q) => ({ id: q.id, at: q.at, mode: q.mode, results: q.results.filter((r) => r && tid(r.topicId) && score(r)).map((r) => ({ topicId: r.topicId, correct: r.correct, total: r.total })) })),
          questions: (Array.isArray(p.questions) ? p.questions : [])
            .filter((q) => q && isStr(q.id) && tid(q.topicId) && isStr(q.question) && q.question.trim() && isStr(q.answer))
            .map((q) => ({ id: q.id, topicId: q.topicId, question: q.question.slice(0, 500), answer: q.answer.slice(0, 1000), explanation: isStr(q.explanation) ? q.explanation.slice(0, 1000) : '' })),
          generatedAt: isNum(p.generatedAt) ? p.generatedAt : null,
          createdAt: isNum(p.createdAt) ? p.createdAt : Date.now()
        };
      });

    return { version: VERSION, subjects, tasks, exams, blocks, prepPlans };
  }

  function load() {
    let text = null;
    try {
      text = localStorage.getItem(KEY);
    } catch (e) {
      return { data: emptyData(), error: 'O navegador bloqueou o armazenamento local. Os dados não serão salvos.' };
    }
    if (!text) return { data: emptyData(), error: null };
    try {
      return { data: sanitize(JSON.parse(text)), error: null };
    } catch (e) {
      // Guarda uma cópia do conteúdo corrompido para não perder nada.
      try { localStorage.setItem(KEY + ':corrompido:' + Date.now(), text); } catch (_) { /* sem espaço */ }
      return { data: emptyData(), error: 'Os dados salvos estavam corrompidos e foram reiniciados. Uma cópia foi preservada.' };
    }
  }

  function save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }

  function bytesUsed() {
    try { return (localStorage.getItem(KEY) || '').length * 2; } catch (e) { return 0; }
  }

  window.SFStorage = { load, save, sanitize, emptyData, bytesUsed, KEY };
})();
