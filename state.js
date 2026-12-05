/* StudyFlow — estado central, utilitários de data/texto e consultas. */
(function () {
  'use strict';

  const SF = (window.SF = window.SF || {});
  SF.views = {};

  /* ---------------- utilitários ---------------- */
  const pad = (n) => String(n).padStart(2, '0');

  const U = {
    uid() {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    },
    esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },
    /* Datas sempre no fuso local, no formato AAAA-MM-DD */
    toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); },
    parse(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); },
    today() { return U.toISO(new Date()); },
    addDays(iso, n) { const d = U.parse(iso); d.setDate(d.getDate() + n); return U.toISO(d); },
    diffDays(a, b) { // b - a, em dias inteiros
      const [y1, m1, d1] = a.split('-').map(Number);
      const [y2, m2, d2] = b.split('-').map(Number);
      return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
    },
    weekStart(iso) { // segunda-feira da semana
      const d = U.parse(iso);
      const dow = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - dow);
      return U.toISO(d);
    },
    weekdayIndex(iso) { return (U.parse(iso).getDay() + 6) % 7; },
    fmt(iso, opts) { return U.parse(iso).toLocaleDateString('pt-BR', opts); },
    fmtShort(iso) { return U.fmt(iso, { day: '2-digit', month: 'short' }).replace('.', ''); },
    fmtLong(iso) { return U.cap(U.fmt(iso, { weekday: 'long', day: 'numeric', month: 'long' })); },
    cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); },
    fmtRelative(iso) {
      const n = U.diffDays(U.today(), iso);
      if (n === 0) return 'Hoje';
      if (n === 1) return 'Amanhã';
      if (n === -1) return 'Ontem';
      if (n > 1 && n < 7) return U.fmt(iso, { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase());
      return U.fmtShort(iso);
    },
    toMin(hhmm) { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; },
    fromMin(min) { const m = ((min % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); },
    fmtHours(min) {
      if (!min) return '0h';
      const h = Math.floor(min / 60), m = min % 60;
      if (!h) return m + 'min';
      return m ? h + 'h' + pad(m) : h + 'h';
    },
    fmtDuration(min) { return U.fmtHours(min); },
    pct(part, total) { return total > 0 ? Math.min(100, Math.round((part / total) * 100)) : 0; },
    plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); },
    initials(name) {
      const w = name.trim().split(/\s+/).filter((x) => x.length > 2 || /^[A-Z0-9]/.test(x));
      const src = w.length ? w : name.trim().split(/\s+/);
      return ((src[0] || '?')[0] + (src[1] ? src[1][0] : (src[0] || '')[1] || '')).toUpperCase();
    },
    dec(v) { return typeof v === 'number' ? String(v).replace('.', ',') : ''; }, // valor para campo de formulário
    num(v) { return typeof v === 'number' ? v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : ''; }
  };
  SF.u = U;

  SF.COLORS = ['#5ea2ff', '#22d3ee', '#34d399', '#fbbf24', '#f87171', '#a78bfa', '#f472b6', '#fb923c'];
  SF.PRIORITY = {
    high: { label: 'Alta', cls: 'tag-danger', rank: 0 },
    medium: { label: 'Média', cls: 'tag-warning', rank: 1 },
    low: { label: 'Baixa', cls: '', rank: 2 }
  };

  /* ---------------- estado ---------------- */
  const loaded = SFStorage.load();
  SF.data = loaded.data;
  SF.loadError = loaded.error;
  SF.saveOk = true;

  /* Aplica uma alteração, salva e redesenha.
     opts.undo: texto do aviso com botão "Desfazer". opts.toast: aviso simples. */
  SF.commit = function (mutate, opts) {
    opts = opts || {};
    const snapshot = JSON.stringify(SF.data);
    // Um "Desfazer" antigo restauraria um estado velho e apagaria esta alteração: remove-os.
    SF.ui.clearUndo();
    mutate(SF.data);
    SF.saveOk = SFStorage.save(SF.data);
    SF.render();
    if (!SF.saveOk) {
      SF.ui.toast('Não foi possível salvar no navegador (armazenamento cheio ou bloqueado).', { error: true });
      return;
    }
    if (opts.undo) {
      SF.ui.toast(opts.undo, {
        action: 'Desfazer',
        onAction() {
          SF.data = JSON.parse(snapshot);
          SFStorage.save(SF.data);
          SF.render();
        }
      });
    } else if (opts.toast) {
      SF.ui.toast(opts.toast);
    }
  };

  /* ---------------- consultas ---------------- */
  const Q = {
    subject(id) { return SF.data.subjects.find((s) => s.id === id) || null; },
    subjects() { return SF.data.subjects.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')); },

    taskState(t) {
      if (t.done) return 'done';
      if (t.due && t.due < U.today()) return 'late';
      return 'pending';
    },
    /* Pendentes primeiro (por prazo e prioridade); concluídas por último (mais recentes primeiro) */
    tasksSorted(list) {
      return list.slice().sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (a.done) return (b.doneAt || 0) - (a.doneAt || 0);
        const ad = a.due || '9999-99-99', bd = b.due || '9999-99-99';
        if (ad !== bd) return ad < bd ? -1 : 1;
        const pr = SF.PRIORITY[a.priority].rank - SF.PRIORITY[b.priority].rank;
        return pr || a.createdAt - b.createdAt;
      });
    },
    pendingCount() { return SF.data.tasks.filter((t) => !t.done).length; },
    lateCount() { return SF.data.tasks.filter((t) => Q.taskState(t) === 'late').length; },

    upcomingExams() {
      const today = U.today();
      return SF.data.exams.filter((e) => e.date >= today)
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    },
    pastExams() {
      const today = U.today();
      return SF.data.exams.filter((e) => e.date < today)
        .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    },
    examsOn(iso) {
      return SF.data.exams.filter((e) => e.date === iso).sort((a, b) => a.time.localeCompare(b.time));
    },

    blocksBetween(from, to) { // inclusivo
      return SF.data.blocks.filter((b) => b.date >= from && b.date <= to)
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    },
    weekBlocks(ws) { return Q.blocksBetween(ws, U.addDays(ws, 6)); },
    minutes(list, onlyDone) {
      return list.reduce((sum, b) => sum + (!onlyDone || b.done ? b.duration : 0), 0);
    },
    /* Metas semanais: horas concluídas por matéria na semana */
    weekGoals(ws) {
      const blocks = Q.weekBlocks(ws);
      return Q.subjects().map((s) => {
        const mine = blocks.filter((b) => b.subjectId === s.id);
        return {
          subject: s,
          planned: Q.minutes(mine, false),
          done: Q.minutes(mine, true),
          goal: Math.round(s.goal * 60)
        };
      });
    },
    overallGoal(ws) {
      const g = Q.weekGoals(ws).filter((x) => x.goal > 0);
      const goal = g.reduce((s, x) => s + x.goal, 0);
      const done = g.reduce((s, x) => s + Math.min(x.done, x.goal), 0);
      return { goal, done, pct: U.pct(done, goal), count: g.length };
    }
  };
  SF.q = Q;
})();
