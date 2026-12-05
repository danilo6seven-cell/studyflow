/* StudyFlow — aba "Planejamento para Provas": lista, cadastro, cronograma e acompanhamento.
   Rotas: #/preparacao · #/preparacao/novo[/<idDaProva>] · #/preparacao/<id>[/cronograma|acompanhamento|simulados|editar] */
(function () {
  'use strict';

  const SF = window.SF, U = SF.u, ui = SF.ui, Q = SF.q, E = SF.prep;
  const view = { draft: null, errors: {}, weeks: {} };
  SF.prepView = view;

  const MINUTES = [15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    return { a: parts[1] || '', b: parts[2] || '' };
  }
  const num = (v) => {
    const s = String(v == null ? '' : v).trim().replace(',', '.');
    return s === '' ? null : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  };

  /* ===================== formulário (rascunho preservado entre redesenhos) ===================== */
  function initDraft(key, plan, exam) {
    if (plan) {
      return {
        key, id: plan.id, title: plan.title, subjectId: plan.subjectId, examDate: plan.examDate, examTime: plan.examTime,
        addToCalendar: !!plan.examId, status: plan.status,
        currentGrade: U.dec(plan.currentGrade), minGrade: U.dec(plan.minGrade), targetGrade: U.dec(plan.targetGrade), maxGrade: U.dec(plan.maxGrade),
        dailyMinutes: String(plan.dailyMinutes), weekdays: plan.weekdays.slice(),
        topics: plan.topics.map((t) => ({ id: t.id, name: t.name, difficulty: String(t.difficulty), hard: t.hard })), bulk: ''
      };
    }
    const subjects = Q.subjects();
    return {
      key, id: null, examId: exam ? exam.id : '',
      title: exam ? exam.title : '', subjectId: exam ? exam.subjectId : (subjects[0] ? subjects[0].id : ''),
      examDate: exam ? exam.date : U.addDays(U.today(), 7), examTime: exam ? exam.time : '',
      addToCalendar: true, status: '', currentGrade: '', minGrade: '', targetGrade: '', maxGrade: exam ? U.dec(exam.maxGrade) : '10',
      dailyMinutes: '60', weekdays: [0, 1, 2, 3, 4],
      topics: exam && exam.topics
        ? exam.topics.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 30).map((name) => ({ id: U.uid(), name, difficulty: '2', hard: false }))
        : [{ id: U.uid(), name: '', difficulty: '2', hard: false }],
      bulk: ''
    };
  }

  function err(k) { return view.errors[k] ? '<p class="field-error" id="err-' + k + '">' + U.esc(view.errors[k]) + '</p>' : '<p class="field-error" id="err-' + k + '"></p>'; }
  function inv(k) { return view.errors[k] ? ' aria-invalid="true"' : ''; }
  function input(k, label, o) {
    o = o || {};
    const d = view.draft;
    return '<div class="field' + (o.full ? ' full' : '') + '"><label for="pf-' + k + '">' + label + (o.optional ? ' <span class="muted">(opcional)</span>' : '') + '</label>' +
      '<input class="input" id="pf-' + k + '" data-draft="' + k + '" type="' + (o.type || 'text') + '" value="' + U.esc(d[k]) + '"' +
      (o.placeholder ? ' placeholder="' + U.esc(o.placeholder) + '"' : '') + (o.attrs || '') + inv(k) + ' aria-describedby="err-' + k + '">' +
      (o.hint ? '<span class="hint">' + o.hint + '</span>' : '') + err(k) + '</div>';
  }

  function renderForm() {
    const d = view.draft;
    const editing = !!d.id;
    const subjects = Q.subjects();
    const head = '<div class="page-head"><div><a class="back-link" href="#/preparacao">' + ui.icon('left', 'ic-sm') + 'Planejamento para Provas</a>' +
      '<h1>' + (editing ? 'Editar planejamento' : 'Novo planejamento') + '</h1>' +
      '<p>Conte como é a prova e quanto tempo você tem. O StudyFlow monta um cronograma personalizado.</p></div></div>';
    if (!subjects.length) {
      return head + '<section class="card">' + ui.empty({ icon: 'book', title: 'Cadastre uma matéria primeiro', text: 'O planejamento é ligado a uma matéria. Cadastre e volte aqui.', action: 'subject-new', label: 'Adicionar matéria' }) + '</section>';
    }
    const minuteOpts = (MINUTES.includes(Number(d.dailyMinutes)) ? MINUTES : MINUTES.concat(Number(d.dailyMinutes)).sort((a, b) => a - b))
      .map((m) => '<option value="' + m + '"' + (String(m) === String(d.dailyMinutes) ? ' selected' : '') + '>' + U.fmtHours(m) + ' por dia</option>').join('');

    const topicsHtml = d.topics.map((t, i) =>
      '<div class="topic-row" data-row="' + i + '">' +
      '<span class="topic-n">' + (i + 1) + '</span>' +
      '<div class="field"><label class="sr-only" for="pt-name-' + i + '">Conteúdo ' + (i + 1) + '</label>' +
      '<input class="input" id="pt-name-' + i + '" data-topic="' + i + '" data-tfield="name" value="' + U.esc(t.name) + '" placeholder="Ex.: Equações do 2º grau" maxlength="120" autocomplete="off"' + inv('topic-' + i) + ' aria-describedby="err-topic-' + i + '">' + err('topic-' + i) + '</div>' +
      '<div class="field"><label class="sr-only" for="pt-diff-' + i + '">Dificuldade de ' + U.esc(t.name || 'conteúdo ' + (i + 1)) + '</label>' +
      '<select class="select" id="pt-diff-' + i + '" data-topic="' + i + '" data-tfield="difficulty">' +
      [1, 2, 3].map((v) => '<option value="' + v + '"' + (String(v) === String(t.difficulty) ? ' selected' : '') + '>' + E.DIFF[v] + '</option>').join('') + '</select></div>' +
      '<label class="hard-toggle"><input type="checkbox" data-topic="' + i + '" data-tfield="hard"' + (t.hard ? ' checked' : '') + '><span>Acho difícil</span></label>' +
      '<button type="button" class="icon-btn danger" data-action="prep-topic-remove" data-i="' + i + '" aria-label="Remover conteúdo ' + (i + 1) + '"' + (d.topics.length === 1 ? ' disabled' : '') + '>' + ui.icon('trash') + '</button>' +
      '</div>').join('');

    return head + '<form class="stack prep-form" id="prep-form" novalidate>' +
      (view.errors._form ? '<p class="form-error" role="alert">' + U.esc(view.errors._form) + '</p>' : '') +
      '<section class="card"><div class="card-head"><h2>1. A prova</h2></div><div class="form-grid">' +
      input('title', 'Nome da avaliação', { full: true, placeholder: 'Ex.: P2 de Matemática', attrs: ' maxlength="80" autocomplete="off"' }) +
      '<div class="field"><label for="pf-subjectId">Matéria</label><select class="select" id="pf-subjectId" data-draft="subjectId"' + inv('subjectId') + '>' +
      subjects.map((s) => '<option value="' + s.id + '"' + (s.id === d.subjectId ? ' selected' : '') + '>' + U.esc(s.name) + '</option>').join('') + '</select>' + err('subjectId') + '</div>' +
      input('examDate', 'Data da prova', { type: 'date', attrs: ' min="' + U.addDays(U.today(), 1) + '"' }) +
      input('examTime', 'Horário', { type: 'time', optional: true }) +
      '<label class="check-line full"><input type="checkbox" data-draft="addToCalendar"' + (d.addToCalendar ? ' checked' : '') + '><span>Mostrar esta prova no calendário de provas</span></label>' +
      '</div></section>' +

      '<section class="card"><div class="card-head"><h2>2. Sua situação e seu objetivo</h2></div><div class="form-grid">' +
      '<div class="field"><label for="pf-status">Como você está na matéria? <span class="muted">(opcional)</span></label><select class="select" id="pf-status" data-draft="status">' +
      Object.keys(E.STATUS).map((k) => '<option value="' + k + '"' + (k === d.status ? ' selected' : '') + '>' + E.STATUS[k] + '</option>').join('') + '</select></div>' +
      input('currentGrade', 'Nota atual na matéria', { optional: true, placeholder: 'Ex.: 5,5', attrs: ' inputmode="decimal" autocomplete="off" maxlength="6"' }) +
      input('minGrade', 'Nota mínima necessária nesta prova', { placeholder: 'Ex.: 6', attrs: ' inputmode="decimal" autocomplete="off" maxlength="6"' }) +
      input('targetGrade', 'Nota que você quer alcançar', { placeholder: 'Ex.: 8', attrs: ' inputmode="decimal" autocomplete="off" maxlength="6"' }) +
      input('maxGrade', 'A prova vale', { placeholder: '10', hint: 'Nota máxima da prova.', attrs: ' inputmode="decimal" autocomplete="off" maxlength="6"' }) +
      '<p class="hint full">A nota desejada é usada como <b>objetivo de preparação</b> (por exemplo, mais tempo de exercícios para metas altas). Nenhum planejamento garante uma nota.</p>' +
      '</div></section>' +

      '<section class="card"><div class="card-head"><h2>3. Seu tempo</h2></div><div class="form-grid">' +
      '<div class="field"><label for="pf-dailyMinutes">Tempo disponível por dia</label><select class="select" id="pf-dailyMinutes" data-draft="dailyMinutes">' + minuteOpts + '</select>' +
      '<span class="hint">Pausas de 10 min são incluídas automaticamente a partir de 1h30.</span>' + err('dailyMinutes') + '</div>' +
      '<div class="field full"><span class="label" id="wd-label">Dias da semana disponíveis</span><div class="day-chips" role="group" aria-labelledby="wd-label">' +
      E.WEEKDAYS.map((w, i) => '<button type="button" class="day-chip" data-action="prep-weekday" data-day="' + i + '" aria-pressed="' + d.weekdays.includes(i) + '">' + w + '</button>').join('') +
      '</div>' + err('weekdays') + '</div>' +
      '</div></section>' +

      '<section class="card"><div class="card-head"><h2>4. Conteúdos que vão cair</h2><span class="muted" style="font-size:13px">' + U.plural(d.topics.length, 'conteúdo', 'conteúdos') + '</span></div>' +
      '<p class="hint" style="margin-bottom:12px">Informe a dificuldade de cada um e marque "Acho difícil" nos que você sente mais dificuldade. Eles recebem prioridade.</p>' +
      '<div class="topic-list">' + topicsHtml + '</div>' + err('topics') +
      '<div class="topic-actions"><button type="button" class="btn btn-secondary btn-sm" data-action="prep-topic-add">' + ui.icon('plus') + 'Adicionar conteúdo</button></div>' +
      '<details class="bulk"><summary>Colar uma lista de conteúdos</summary>' +
      '<div class="field" style="margin-top:10px"><label for="pf-bulk">Um conteúdo por linha</label><textarea class="textarea" id="pf-bulk" data-draft="bulk" rows="4" placeholder="Equações do 1º grau&#10;Funções&#10;Porcentagem">' + U.esc(d.bulk) + '</textarea></div>' +
      '<button type="button" class="btn btn-secondary btn-sm" style="margin-top:10px" data-action="prep-topic-bulk">Adicionar da lista</button></details>' +
      '</section>' +

      '<div class="form-submit">' +
      '<a class="btn btn-ghost" href="' + (editing ? '#/preparacao/' + d.id : '#/preparacao') + '">Cancelar</a>' +
      '<button type="submit" class="btn btn-primary btn-lg">' + ui.icon('target') + (editing ? 'Salvar e atualizar o planejamento' : 'Gerar meu planejamento inteligente') + '</button>' +
      '</div></form>';
  }

  function validate(d) {
    const e = {};
    if (!d.title.trim()) e.title = 'Digite o nome da avaliação.';
    if (!Q.subject(d.subjectId)) e.subjectId = 'Escolha uma matéria.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.examDate)) e.examDate = 'Escolha a data da prova.';
    else if (d.examDate <= U.today()) e.examDate = 'A prova precisa ser a partir de amanhã para dar tempo de planejar.';
    const max = num(d.maxGrade), min = num(d.minGrade), tgt = num(d.targetGrade), cur = num(d.currentGrade);
    if (max == null || isNaN(max) || max <= 0) e.maxGrade = 'Informe quanto a prova vale (ex.: 10).';
    if (min == null) e.minGrade = 'Informe a nota mínima necessária.';
    else if (isNaN(min)) e.minGrade = 'Use apenas números (ex.: 6 ou 5,5).';
    else if (max && min > max) e.minGrade = 'Não pode passar de ' + U.num(max) + '.';
    if (tgt == null) e.targetGrade = 'Informe a nota que você quer alcançar.';
    else if (isNaN(tgt)) e.targetGrade = 'Use apenas números (ex.: 8).';
    else if (max && tgt > max) e.targetGrade = 'Não pode passar de ' + U.num(max) + '.';
    else if (min != null && !isNaN(min) && tgt < min) e.targetGrade = 'A nota desejada não pode ser menor que a mínima.';
    if (cur != null && isNaN(cur)) e.currentGrade = 'Use apenas números ou deixe em branco.';
    const dm = Number(d.dailyMinutes);
    if (!isFinite(dm) || dm < 15 || dm > 480) e.dailyMinutes = 'Escolha um tempo entre 15 min e 8h.';
    if (!d.weekdays.length) e.weekdays = 'Escolha pelo menos um dia da semana.';
    const named = d.topics.filter((t) => t.name.trim());
    if (!named.length) e.topics = 'Adicione pelo menos um conteúdo.';
    const seen = {};
    d.topics.forEach((t, i) => {
      const k = t.name.trim().toLowerCase();
      if (k && seen[k]) e['topic-' + i] = 'Conteúdo repetido.';
      seen[k] = true;
    });
    return e;
  }

  function submitForm() {
    const d = view.draft;
    view.errors = validate(d);
    if (Object.keys(view.errors).length) { SF.render(); focusFirstError(); return; }

    const existing = d.id ? E.get(d.id) : null;
    const values = {
      title: d.title.trim(), subjectId: d.subjectId, examDate: d.examDate, examTime: d.examTime,
      status: d.status, currentGrade: num(d.currentGrade), minGrade: num(d.minGrade), targetGrade: num(d.targetGrade), maxGrade: num(d.maxGrade),
      dailyMinutes: Number(d.dailyMinutes), weekdays: d.weekdays.slice().sort(),
      topics: d.topics.filter((t) => t.name.trim()).map((t) => ({ id: t.id, name: t.name.trim(), difficulty: Number(t.difficulty), hard: !!t.hard }))
    };
    const base = existing ? JSON.parse(JSON.stringify(existing)) : { id: U.uid(), examId: d.examId || '', tasks: [], quizzes: [], questions: [], generatedAt: null, createdAt: Date.now() };
    const plan = Object.assign(base, values);
    // tarefas concluídas de conteúdos removidos continuam no histórico, sem vínculo
    const tids = new Set(plan.topics.map((t) => t.id));
    plan.tasks.forEach((t) => { if (t.topicId && !tids.has(t.topicId)) t.topicId = null; });
    plan.questions = plan.questions.filter((q) => tids.has(q.topicId));

    const result = E.build(plan);
    if (result.error) { view.errors = { _form: result.error }; SF.render(); focusFirstError(); return; }
    E.apply(plan, result);

    SF.commit((data) => {
      // calendário de provas
      const linked = plan.examId && data.exams.find((x) => x.id === plan.examId);
      if (d.addToCalendar) {
        const examVals = { subjectId: plan.subjectId, title: plan.title, date: plan.examDate, time: plan.examTime, maxGrade: plan.maxGrade };
        if (linked) Object.assign(linked, examVals);
        else {
          const ex = Object.assign({ id: U.uid(), topics: plan.topics.map((t) => t.name).join(', ').slice(0, 500), grade: null, createdAt: Date.now() }, examVals);
          data.exams.push(ex);
          plan.examId = ex.id;
        }
      } else plan.examId = '';
      data.prepPlans = data.prepPlans || [];
      const i = data.prepPlans.findIndex((x) => x.id === plan.id);
      if (i >= 0) data.prepPlans[i] = plan; else data.prepPlans.push(plan);
    }, { toast: (existing ? 'Planejamento atualizado: ' : 'Planejamento criado: ') + U.plural(result.info.days, 'dia', 'dias') + ' de preparação até a prova.' });
    view.draft = null;
    view.errors = {};
    view.weeks[plan.id] = null;
    location.hash = '#/preparacao/' + plan.id + '/cronograma';
  }

  function focusFirstError() {
    const el = document.querySelector('#view [aria-invalid="true"], #view .form-error');
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (el.focus) el.focus({ preventScroll: true }); }
  }

  /* Mantém o rascunho em dia enquanto o usuário digita (sem redesenhar a tela) */
  function onFormInput(ev) {
    const el = ev.target;
    const d = view.draft;
    if (!d || !el.closest || !el.closest('#prep-form')) return;
    if (el.dataset.draft) d[el.dataset.draft] = el.type === 'checkbox' ? el.checked : el.value;
    else if (el.dataset.topic != null && el.dataset.tfield) {
      const t = d.topics[Number(el.dataset.topic)];
      if (t) t[el.dataset.tfield] = el.type === 'checkbox' ? el.checked : el.value;
    }
    if (el.getAttribute('aria-invalid')) {
      el.removeAttribute('aria-invalid');
      const key = el.dataset.draft || ('topic-' + el.dataset.topic);
      const p = document.getElementById('err-' + key);
      if (p) p.textContent = '';
      delete view.errors[key];
    }
  }
  document.addEventListener('input', onFormInput);
  document.addEventListener('change', onFormInput);
  document.addEventListener('submit', (ev) => {
    if (ev.target.id === 'prep-form') { ev.preventDefault(); submitForm(); }
  });

  /* ===================== itens do cronograma ===================== */
  SF.prepTaskItem = function (p, t, opts) {
    opts = opts || {};
    const k = E.KIND[t.kind];
    const topic = t.topicId ? E.topic(p, t.topicId) : null;
    const checkable = E.COUNTED.includes(t.kind);
    const label = (t.done ? 'Desmarcar: ' : 'Concluir: ') + t.title;
    return '<div class="ptask k-' + t.kind + (t.done ? ' done' : '') + '">' +
      (checkable
        ? '<button type="button" class="check" role="checkbox" aria-checked="' + t.done + '" data-action="prep-task" data-plan="' + p.id + '" data-task="' + t.id + '" data-key="pt-' + t.id + '" aria-label="' + U.esc(label) + '">' + ui.icon('check') + '</button>'
        : '<span class="ptask-icon" aria-hidden="true">' + ui.icon(k.icon, 'ic-sm') + '</span>') +
      '<div class="ptask-main"><div class="ptask-top"><span class="ptask-kind">' + k.label + '</span>' +
      (t.minutes ? '<span class="ptask-min">' + U.fmtHours(t.minutes) + '</span>' : '') +
      (opts.showPlan ? '<span class="ptask-min">· ' + U.esc(p.title) + '</span>' : '') + '</div>' +
      '<div class="ptask-title">' + U.esc(t.title) + '</div>' +
      (t.detail && !opts.compact ? '<div class="ptask-detail">' + U.esc(t.detail) + '</div>' : '') +
      (t.score ? '<span class="tag ' + (t.score.correct / t.score.total >= 0.6 ? 'tag-success' : 'tag-warning') + '">Acertou ' + t.score.correct + ' de ' + t.score.total + '</span>' : '') +
      (opts.showTopic && topic ? '<span class="tag">' + U.esc(topic.name) + '</span>' : '') +
      '</div></div>';
  };

  function toggleTask(planId, taskId) {
    const p = E.get(planId);
    const t = p && p.tasks.find((x) => x.id === taskId);
    if (!t) return;
    if (t.done) {
      SF.commit(() => { t.done = false; t.doneAt = null; t.score = null; });
      return;
    }
    if (t.kind === 'practice' || t.kind === 'simulado') {
      ui.modal({
        title: 'Concluir: ' + t.title,
        submitLabel: 'Concluir tarefa',
        body: '<p>Quantas questões você acertou? Isso mede seu desempenho e ajusta as prioridades. Se não quiser registrar, deixe em branco.</p>' +
          '<div class="form-grid">' +
          ui.field({ label: 'Acertos', name: 'correct', placeholder: 'Ex.: 7', attrs: 'inputmode="numeric" autocomplete="off" maxlength="4" autofocus' }) +
          ui.field({ label: 'Total de questões', name: 'total', placeholder: 'Ex.: 10', attrs: 'inputmode="numeric" autocomplete="off" maxlength="4"' }) + '</div>',
        onSubmit(form) {
          const c = form.elements.correct.value.trim(), tot = form.elements.total.value.trim();
          const errors = {};
          let score = null;
          if (c || tot) {
            const ci = /^\d+$/.test(c) ? Number(c) : NaN, ti = /^\d+$/.test(tot) ? Number(tot) : NaN;
            if (isNaN(ci)) errors.correct = 'Use um número inteiro.';
            if (isNaN(ti) || ti < 1) errors.total = 'Informe o total (1 ou mais).';
            else if (!isNaN(ci) && ci > ti) errors.correct = 'Os acertos não podem passar do total.';
            score = { correct: ci, total: ti };
          }
          if (!ui.setErrors(form, errors)) return false;
          SF.commit(() => { t.done = true; t.doneAt = Date.now(); t.score = score; }, { undo: 'Tarefa concluída.' });
        }
      });
      return;
    }
    SF.commit(() => { t.done = true; t.doneAt = Date.now(); }, { undo: 'Tarefa concluída.' });
  }

  function rebuild(planId, reason) {
    const p = E.get(planId);
    if (!p) return;
    const copy = JSON.parse(JSON.stringify(p));
    const result = E.build(copy);
    if (result.error) { ui.toast(result.error, { error: true }); return; }
    SF.commit(() => { E.apply(p, result); },
      { undo: (reason || 'Planejamento reorganizado') + ': o que faltava foi distribuído em ' + U.plural(result.info.days, 'dia', 'dias') + '.' });
  }
  E.rebuild = rebuild;

  /* ===================== telas ===================== */
  function planCard(p) {
    const s = Q.subject(p.subjectId);
    const st = E.stats(p);
    const dl = st.daysLeft;
    return '<a class="card plan-card" href="#/preparacao/' + p.id + '/cronograma" style="--c:' + s.color + '">' +
      '<div class="plan-card-top">' + SF.countdown(p.examDate) +
      '<div class="row-main"><h3>' + U.esc(p.title) + '</h3><div class="row-meta">' + ui.subjectTag(p.subjectId) + '<span>' + U.fmt(p.examDate, { day: '2-digit', month: 'short' }).replace('.', '') + '</span></div></div></div>' +
      '<div><div class="goal-line"><span>' + (dl < 0 ? 'Prova realizada' : 'Planejamento concluído') + '</span><span><b class="num">' + st.pct + '%</b></span></div>' +
      '<div class="bar' + (st.pct === 100 ? ' ok' : '') + '"><span style="--p:' + st.pct / 100 + '"></span></div></div>' +
      '<div class="row-meta">' + U.plural(st.tasksDone, 'tarefa feita', 'tarefas feitas') + ' de ' + st.tasksTotal +
      (st.overdue && dl >= 0 ? '<span class="tag tag-danger">' + ui.icon('alert', 'ic-sm') + st.overdue + ' para reorganizar</span>' : '') + '</div></a>';
  }

  function renderList() {
    const plans = E.plans().slice().sort((a, b) => {
      const pa = a.examDate < U.today(), pb = b.examDate < U.today();
      return pa !== pb ? (pa ? 1 : -1) : (pa ? b.examDate.localeCompare(a.examDate) : a.examDate.localeCompare(b.examDate));
    });
    const head = '<div class="page-head"><div><h1>Planejamento para Provas</h1><p>Monte um cronograma de estudos personalizado para cada prova.</p></div>' +
      '<div class="page-actions"><a class="btn btn-primary" href="#/preparacao/novo">' + ui.icon('plus') + 'Novo planejamento</a></div></div>';
    if (!plans.length) {
      return head + '<section class="card"><div class="empty"><div class="empty-icon">' + ui.icon('plan') + '</div>' +
        '<h3>Prepare-se para a próxima prova</h3>' +
        '<p>Informe a data, os conteúdos, a dificuldade de cada um e quanto tempo você tem por dia. O StudyFlow distribui estudo, exercícios, revisões, simulado e descanso até o dia da prova.</p>' +
        '<a class="btn btn-primary" href="#/preparacao/novo">' + ui.icon('plus') + 'Criar meu primeiro planejamento</a></div></section>';
    }
    return head + '<div class="subjects-grid">' + plans.map(planCard).join('') + '</div>';
  }

  function goalNote(p) {
    const parts = [];
    if (p.targetGrade != null) parts.push('Objetivo de preparação: <b>' + U.num(p.targetGrade) + '</b> de ' + U.num(p.maxGrade));
    if (p.minGrade != null) parts.push('mínimo necessário: <b>' + U.num(p.minGrade) + '</b>');
    if (p.currentGrade != null) parts.push('nota atual: ' + U.num(p.currentGrade));
    return '<p class="goal-note">' + ui.icon('target', 'ic-sm') + '<span>' + (parts.length ? parts.join(' · ') + '. ' : '') + 'O cronograma organiza sua preparação, mas não garante uma nota.</span></p>';
  }

  function renderSchedule(p) {
    const today = U.today();
    const first = p.tasks.reduce((m, t) => (t.date < m ? t.date : m), today);
    const minW = U.weekStart(first < today ? first : today), maxW = U.weekStart(p.examDate);
    let w = view.weeks[p.id] || U.weekStart(today);
    if (w < minW) w = minW;
    if (w > maxW) w = maxW;
    view.weeks[p.id] = w;
    const label = U.fmt(w, { day: 'numeric', month: 'short' }).replace('.', '') + ' – ' + U.fmt(U.addDays(w, 6), { day: 'numeric', month: 'short' }).replace(/\./g, '');
    const nav = '<div class="toolbar"><div class="cal-head week-nav">' +
      '<button type="button" class="icon-btn" data-action="prep-week" data-plan="' + p.id + '" data-dir="-1" data-key="pw-prev" aria-label="Semana anterior"' + (w <= minW ? ' disabled' : '') + '>' + ui.icon('left') + '</button>' +
      '<h2 aria-live="polite">' + label + '</h2>' +
      '<button type="button" class="icon-btn" data-action="prep-week" data-plan="' + p.id + '" data-dir="1" data-key="pw-next" aria-label="Próxima semana"' + (w >= maxW ? ' disabled' : '') + '>' + ui.icon('right') + '</button>' +
      (w === U.weekStart(today) ? '<span class="tag tag-primary">Esta semana</span>' : '<button type="button" class="btn btn-secondary btn-sm" data-action="prep-week" data-plan="' + p.id + '" data-dir="0">Ir para hoje</button>') +
      '</div><div class="legend-inline">' + ['study', 'practice', 'review', 'simulado'].map((k) => '<span class="lg k-' + k + '"><i></i>' + E.KIND[k].label + '</span>').join('') + '</div></div>';

    let strip = '', days = '';
    for (let i = 0; i < 7; i++) {
      const d = U.addDays(w, i);
      const items = p.tasks.filter((t) => t.date === d);
      const cnt = items.filter((t) => E.COUNTED.includes(t.kind));
      const mins = cnt.reduce((s, t) => s + t.minutes, 0);
      const doneN = cnt.filter((t) => t.done).length;
      const isRest = items.some((t) => t.kind === 'rest') && !cnt.length;
      const late = cnt.some((t) => !t.done && d < today);
      const state = d === p.examDate ? 'Prova' : cnt.length ? (doneN === cnt.length ? 'Feito' : doneN + '/' + cnt.length) : isRest ? 'Descanso' : '';

      strip += '<button type="button" class="ws-day' + (d === today ? ' today' : '') + (d === p.examDate ? ' exam' : '') + (cnt.length && doneN === cnt.length ? ' complete' : '') + (late ? ' late' : '') + (!cnt.length && d !== p.examDate ? ' off' : '') + '"' +
        ' data-action="prep-jump" data-date="' + d + '" aria-label="' + U.fmtLong(d) + (state ? ': ' + state : '') + '">' +
        '<span class="ws-name">' + E.WEEKDAYS[i] + '</span><span class="ws-num">' + Number(d.slice(8)) + '</span>' +
        '<span class="ws-state">' + (state || '&nbsp;') + '</span>' +
        (cnt.length ? '<span class="ws-bar"><i style="--p:' + doneN / cnt.length + '"></i></span>' : '') + '</button>';

      let body;
      if (d === p.examDate) body = '<div class="exam-day">' + ui.icon('flag') + '<div><b>Dia da prova: ' + U.esc(p.title) + (p.examTime ? ' às ' + p.examTime : '') + '</b><span class="muted">Revise só o resumo, se quiser. Confie na sua preparação!</span></div></div>';
      else if (items.length) body = '<div class="ptask-grid">' + items.map((t) => SF.prepTaskItem(p, t)).join('') + '</div>';
      else if (d > p.examDate) body = '';
      else body = '<p class="day-empty">' + (p.weekdays.includes(U.weekdayIndex(d)) ? (d < today ? 'Nada planejado.' : 'Sem tarefas.') : 'Dia livre (você não marcou este dia como disponível).') + '</p>';
      if (d > p.examDate || (!items.length && d < today)) continue; // dias passados sem nada não poluem a lista
      days += '<section class="card pday' + (d === today ? ' today' : '') + (!items.length && d !== p.examDate ? ' slim' : '') + '" id="pd-' + d + '" aria-label="' + U.fmtLong(d) + '">' +
        '<div class="pday-head"><h3>' + U.fmtLong(d) + (d === today ? ' <span class="tag tag-primary">Hoje</span>' : '') + (late ? ' <span class="tag tag-danger">Atrasado</span>' : '') + '</h3>' +
        (cnt.length ? '<span class="muted num">' + doneN + ' de ' + cnt.length + ' · ' + U.fmtHours(mins) + '</span>' : '') + '</div>' + body + '</section>';
    }
    return nav + '<div class="week-strip" role="group" aria-label="Dias da semana">' + strip + '</div><div class="pdays">' + days + '</div>';
  }

  function renderTracking(p) {
    const st = E.stats(p);
    const pri = E.priorities(p);
    const doneMinOf = (id) => p.tasks.filter((t) => t.done && t.topicId === id && E.COUNTED.includes(t.kind)).reduce((s, t) => s + t.minutes, 0);
    const stats = '<div class="grid grid-stats" style="margin-bottom:16px">' +
      '<div class="card stat"><div class="stat-top"><span>Planejamento concluído</span><span class="stat-icon">' + ui.icon('target') + '</span></div><div class="stat-value">' + st.pct + '%</div>' +
      '<div class="bar' + (st.pct === 100 ? ' ok' : '') + '" role="progressbar" aria-label="Planejamento concluído" aria-valuenow="' + st.pct + '" aria-valuemin="0" aria-valuemax="100"><span style="--p:' + st.pct / 100 + '"></span></div>' +
      '<div class="stat-sub">' + U.fmtHours(st.doneMin) + ' de ' + U.fmtHours(st.totalMin) + '</div></div>' +
      '<div class="card stat"><div class="stat-top"><span>Tarefas realizadas</span><span class="stat-icon ok">' + ui.icon('check') + '</span></div><div class="stat-value">' + st.tasksDone + '<span class="stat-of">/' + st.tasksTotal + '</span></div><div class="stat-sub">' + (st.overdue ? '<span style="color:var(--danger)">' + U.plural(st.overdue, 'atrasada', 'atrasadas') + '</span>' : 'Nenhuma atrasada') + '</div></div>' +
      '<div class="card stat"><div class="stat-top"><span>Dias até a prova</span><span class="stat-icon ' + (st.daysLeft <= 3 ? 'bad' : st.daysLeft <= 7 ? 'warn' : '') + '">' + ui.icon('calendar') + '</span></div><div class="stat-value">' + (st.daysLeft < 0 ? '—' : st.daysLeft === 0 ? 'Hoje' : st.daysLeft) + '</div><div class="stat-sub">' + U.fmt(p.examDate, { weekday: 'long', day: 'numeric', month: 'long' }) + '</div></div>' +
      '<div class="card stat"><div class="stat-top"><span>Desempenho nos exercícios</span><span class="stat-icon">' + ui.icon('chart') + '</span></div><div class="stat-value">' + (st.exercises ? st.exercises.pct + '%' : '—') + '</div><div class="stat-sub">' +
      (st.exercises ? st.exercises.correct + ' de ' + st.exercises.total + ' questões' : 'Registre os acertos ao concluir exercícios') + (st.quiz ? ' · simulados no app: ' + st.quiz.pct + '%' : '') + '</div></div>' +
      '</div>';

    const chips = (list, cls) => list.length ? list.map((t) => '<span class="tag ' + cls + '">' + U.esc(t.name) + '</span>').join('') : '<span class="muted">Nenhum</span>';
    const lists = '<div class="grid grid-2" style="margin-bottom:16px">' +
      '<section class="card"><div class="card-head"><h2>Conteúdos estudados</h2><span class="muted" style="font-size:13px">' + st.studied.length + ' de ' + p.topics.length + '</span></div><div class="chip-wrap">' + chips(st.studied, 'tag-success') + '</div></section>' +
      '<section class="card"><div class="card-head"><h2>Conteúdos pendentes</h2><span class="muted" style="font-size:13px">' + st.pending.length + '</span></div><div class="chip-wrap">' + chips(st.pending, '') + '</div></section>' +
      '</div>';

    const rows = pri.map((x, i) => {
      const t = x.topic, m = x.mastery;
      return '<tr><td><span class="prio-n">' + (i + 1) + '</span></td><td><b>' + U.esc(t.name) + '</b>' + (t.hard ? ' <span class="tag tag-warning">Acho difícil</span>' : '') + '</td>' +
        '<td>' + E.DIFF[t.difficulty] + '</td><td class="num">' + U.fmtHours(doneMinOf(t.id)) + '</td>' +
        '<td>' + (m == null ? '<span class="muted">Sem dados</span>' : '<div style="display:flex;align-items:center;gap:8px"><div class="bar' + (m >= 0.7 ? ' ok' : '') + '" style="flex:1;min-width:60px"><span style="--p:' + m + '"></span></div><span class="num">' + Math.round(m * 100) + '%</span></div>') + '</td></tr>';
    }).join('');
    const table = '<section class="card" style="margin-bottom:16px"><div class="card-head"><h2>Prioridades atuais</h2></div>' +
      '<p class="hint" style="margin-bottom:10px">Ordem calculada pela dificuldade, pelos conteúdos que você acha difíceis e pelo seu domínio (acertos em exercícios, simulados e autoavaliações).</p>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Conteúdo</th><th>Dificuldade</th><th class="num">Estudado</th><th style="min-width:150px">Domínio</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';

    const reorg = '<section class="card"><div class="settings-item" style="padding:0"><div><h3>Reorganizar a partir de hoje</h3>' +
      '<p>Redistribui tudo o que falta nos dias restantes, respeitando ' + U.fmtHours(p.dailyMinutes) + ' por dia e as prioridades atuais. As tarefas já concluídas são mantidas.</p></div>' +
      '<button type="button" class="btn btn-secondary" data-action="prep-rebuild" data-plan="' + p.id + '"' + (st.daysLeft <= 0 ? ' disabled' : '') + '>' + ui.icon('week') + 'Reorganizar</button></div></section>';
    return stats + lists + table + reorg;
  }

  function renderDetail(p, tab) {
    const st = E.stats(p);
    const today = U.today();
    const todayTasks = p.tasks.filter((t) => t.date === today && E.COUNTED.includes(t.kind));
    const tabs = [['cronograma', 'Cronograma', 'week'], ['acompanhamento', 'Acompanhamento', 'chart'], ['simulados', 'Simulados', 'target']];
    const head = '<div class="page-head"><div><a class="back-link" href="#/preparacao">' + ui.icon('left', 'ic-sm') + 'Planejamento para Provas</a>' +
      '<h1>' + U.esc(p.title) + '</h1><div class="row-meta" style="margin-top:6px">' + ui.subjectTag(p.subjectId) +
      '<span>' + U.cap(U.fmt(p.examDate, { weekday: 'long', day: 'numeric', month: 'long' })) + (p.examTime ? ' · ' + p.examTime : '') + '</span>' +
      (st.daysLeft > 0 ? '<span class="tag ' + (st.daysLeft <= 3 ? 'tag-danger' : st.daysLeft <= 7 ? 'tag-warning' : 'tag-primary') + '">Faltam ' + U.plural(st.daysLeft, 'dia', 'dias') + '</span>' : st.daysLeft === 0 ? '<span class="tag tag-danger">A prova é hoje</span>' : '<span class="tag">Prova realizada</span>') +
      '</div></div><div class="page-actions">' +
      '<a class="btn btn-secondary" href="#/preparacao/' + p.id + '/editar">' + ui.icon('edit') + 'Editar dados</a>' +
      '<button type="button" class="btn btn-ghost" data-action="prep-delete" data-plan="' + p.id + '" aria-label="Excluir planejamento">' + ui.icon('trash') + '</button></div></div>';

    const progress = '<div class="prep-progress card"><div class="prep-progress-main"><div class="goal-line"><span>Progresso do planejamento</span><span><b class="num">' + st.pct + '%</b> · ' + st.tasksDone + ' de ' + st.tasksTotal + ' tarefas</span></div>' +
      '<div class="bar bar-lg"><span style="--p:' + st.pct / 100 + '"></span></div></div>' +
      '<div class="prep-progress-today"><span class="muted">Hoje</span><b>' + (todayTasks.length ? todayTasks.filter((t) => t.done).length + '/' + todayTasks.length + ' tarefas' : 'Sem tarefas') + '</b></div></div>';

    const banner = st.overdue && st.daysLeft > 0
      ? '<div class="banner" role="alert">' + ui.icon('alert') + '<div><b>' + U.plural(st.overdue, 'tarefa ficou', 'tarefas ficaram') + ' para trás.</b>' +
        '<span>Reorganize para distribuir o que falta nos dias restantes, sem passar de ' + U.fmtHours(p.dailyMinutes) + ' por dia, em vez de acumular tudo amanhã.</span></div>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="prep-rebuild" data-plan="' + p.id + '">Reorganizar agora</button></div>'
      : '';

    const nav = '<nav class="tabs" aria-label="Seções do planejamento">' + tabs.map(([k, l, ic]) =>
      '<a href="#/preparacao/' + p.id + '/' + k + '"' + (k === tab ? ' aria-current="page" class="active"' : '') + '>' + ui.icon(ic, 'ic-sm') + l + '</a>').join('') + '</nav>';

    let body;
    if (tab === 'acompanhamento') body = renderTracking(p);
    else if (tab === 'simulados') body = SF.prepQuiz.render(p);
    else body = renderSchedule(p);
    const missing = st.daysLeft > 0 ? E.uncovered(p) : [];
    const fit = missing.length
      ? '<div class="banner" role="status">' + ui.icon('alert') + '<div><b>Não coube tudo no tempo disponível.</b>' +
        '<span>Ficaram sem tempo próprio: ' + missing.map((t) => U.esc(t.name)).join(', ') + '. Os conteúdos mais prioritários vieram primeiro. Se puder, aumente o tempo por dia ou marque mais dias da semana.</span></div>' +
        '<a class="btn btn-secondary btn-sm" href="#/preparacao/' + p.id + '/editar">Ajustar tempo</a></div>'
      : '';
    return head + goalNote(p) + progress + banner + fit + nav + '<div class="tab-body">' + body + '</div>';
  }

  /* ===================== ações ===================== */
  Object.assign(SF.actions, {
    'prep-weekday'(el) {
      const d = view.draft, i = Number(el.dataset.day);
      d.weekdays = d.weekdays.includes(i) ? d.weekdays.filter((x) => x !== i) : d.weekdays.concat(i).sort();
      delete view.errors.weekdays;
      SF.render();
    },
    'prep-topic-add'() {
      view.draft.topics.push({ id: U.uid(), name: '', difficulty: '2', hard: false });
      delete view.errors.topics;
      SF.render();
      const el = document.getElementById('pt-name-' + (view.draft.topics.length - 1));
      if (el) el.focus();
    },
    'prep-topic-remove'(el) {
      const d = view.draft;
      if (d.topics.length <= 1) return;
      d.topics.splice(Number(el.dataset.i), 1);
      Object.keys(view.errors).forEach((k) => { if (k.startsWith('topic-')) delete view.errors[k]; });
      SF.render();
    },
    'prep-topic-bulk'() {
      const d = view.draft;
      const names = d.bulk.split(/\n+/).map((s) => s.replace(/^[\s\-•*\d.)]+/, '').trim()).filter(Boolean);
      if (!names.length) { ui.toast('Escreva um conteúdo por linha na caixa acima.', { error: true }); return; }
      const have = new Set(d.topics.map((t) => t.name.trim().toLowerCase()));
      d.topics = d.topics.filter((t) => t.name.trim());
      let added = 0;
      names.forEach((n) => { if (!have.has(n.toLowerCase()) && d.topics.length < 60) { d.topics.push({ id: U.uid(), name: n.slice(0, 120), difficulty: '2', hard: false }); have.add(n.toLowerCase()); added++; } });
      if (!d.topics.length) d.topics.push({ id: U.uid(), name: '', difficulty: '2', hard: false });
      d.bulk = '';
      delete view.errors.topics;
      SF.render();
      ui.toast(U.plural(added, 'conteúdo adicionado', 'conteúdos adicionados') + '. Ajuste a dificuldade de cada um.');
    },
    'prep-task'(el) { toggleTask(el.dataset.plan, el.dataset.task); },
    'prep-week'(el) {
      const id = el.dataset.plan, dir = Number(el.dataset.dir);
      view.weeks[id] = dir === 0 ? U.weekStart(U.today()) : U.addDays(view.weeks[id] || U.weekStart(U.today()), 7 * dir);
      SF.render();
    },
    'prep-rebuild'(el) { rebuild(el.dataset.plan); },
    'prep-jump'(el) {
      const sec = document.getElementById('pd-' + el.dataset.date);
      if (!sec) return;
      sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      sec.classList.remove('flash'); void sec.offsetWidth; sec.classList.add('flash');
    },
    'prep-delete'(el) {
      const p = E.get(el.dataset.plan);
      if (!p) return;
      ui.confirm({
        title: 'Excluir planejamento?',
        message: 'O planejamento <b>' + U.esc(p.title) + '</b>, com seu cronograma, simulados e perguntas, será excluído. A prova continua no calendário de provas. Você poderá desfazer logo em seguida.',
        confirmLabel: 'Excluir planejamento',
        onConfirm() {
          location.hash = '#/preparacao';
          SF.commit((d) => { d.prepPlans = d.prepPlans.filter((x) => x.id !== p.id); }, { undo: 'Planejamento excluído.' });
        }
      });
    }
  });

  SF.views.preparacao = {
    title: 'Planejamento para Provas',
    render() {
      const r = route();
      if (r.a === 'novo' || r.b === 'editar') {
        const plan = r.b === 'editar' ? E.get(r.a) : null;
        if (r.b === 'editar' && !plan) return notFound();
        const key = r.a === 'novo' ? 'novo/' + r.b : r.a + '/editar';
        if (!view.draft || view.draft.key !== key) {
          const exam = r.a === 'novo' && r.b ? SF.data.exams.find((x) => x.id === r.b) : null;
          view.draft = initDraft(key, plan, exam);
          view.errors = {};
        }
        return renderForm();
      }
      if (r.a) {
        const p = E.get(r.a);
        if (!p) return notFound();
        return renderDetail(p, ['cronograma', 'acompanhamento', 'simulados'].includes(r.b) ? r.b : 'cronograma');
      }
      return renderList();
    }
  };

  function notFound() {
    return '<section class="card">' + '<div class="empty"><div class="empty-icon">' + ui.icon('alert') + '</div><h3>Planejamento não encontrado</h3><p>Ele pode ter sido excluído.</p>' +
      '<a class="btn btn-primary" href="#/preparacao">Ver planejamentos</a></div></section>';
  }

  /* Tarefas de hoje de todos os planejamentos (para o Início) */
  E.todayItems = function () {
    const today = U.today();
    const out = [];
    E.plans().forEach((p) => p.tasks.forEach((t) => { if (t.date === today && E.COUNTED.includes(t.kind)) out.push({ p, t }); }));
    return out;
  };
})();
