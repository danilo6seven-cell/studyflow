/* StudyFlow — calendário de provas. */
(function () {
  'use strict';

  const SF = window.SF, U = SF.u, ui = SF.ui, Q = SF.q;
  const view = { month: U.today().slice(0, 8) + '01', selected: U.today() };

  const DOW = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

  SF.countdown = function (iso) {
    const n = U.diffDays(U.today(), iso);
    const cls = n <= 3 ? ' soon' : n <= 7 ? ' near' : '';
    if (n === 0) return '<div class="countdown soon"><b>Hoje</b><span>&nbsp;</span></div>';
    if (n < 0) return '<div class="countdown"><b>' + -n + '</b><span>' + (n === -1 ? 'dia atrás' : 'dias atrás') + '</span></div>';
    return '<div class="countdown' + cls + '"><b>' + n + '</b><span>' + (n === 1 ? 'dia' : 'dias') + '</span></div>';
  };

  SF.examRow = function (e, opts) {
    opts = opts || {};
    const past = e.date < U.today();
    let gradeHtml = '';
    if (e.grade != null) gradeHtml = '<span class="tag ' + (e.grade / e.maxGrade >= 0.6 ? 'tag-success' : 'tag-danger') + '">Nota ' + U.num(e.grade) + ' / ' + U.num(e.maxGrade) + '</span>';
    else if (past) gradeHtml = '<button type="button" class="btn btn-secondary btn-sm" data-action="exam-edit" data-grade="1" data-id="' + e.id + '">Lançar nota</button>';
    return '<div class="row">' + SF.countdown(e.date) +
      '<div class="row-main"><div class="row-title">' + U.esc(e.title) + '</div>' +
      '<div class="row-meta">' + ui.subjectTag(e.subjectId) +
      '<span>' + (opts.short ? U.fmtShort(e.date) : U.fmt(e.date, { weekday: 'short', day: '2-digit', month: 'short' }).replace(/\./g, '')) + (e.time ? ' · ' + e.time : '') + '</span>' +
      gradeHtml + '</div>' +
      (e.topics && !opts.compact ? '<div class="row-meta">' + U.esc(e.topics) + '</div>' : '') +
      '</div>' +
      (opts.compact ? '' : '<div class="row-actions">' +
        (past ? '' : (() => {
          const plan = (SF.data.prepPlans || []).find((x) => x.examId === e.id);
          return plan
            ? '<a class="icon-btn" href="#/preparacao/' + plan.id + '/cronograma" aria-label="Ver planejamento de estudos: ' + U.esc(e.title) + '" title="Ver planejamento de estudos">' + ui.icon('plan') + '</a>'
            : '<a class="icon-btn" href="#/preparacao/novo/' + e.id + '" aria-label="Planejar estudos para: ' + U.esc(e.title) + '" title="Planejar estudos para esta prova">' + ui.icon('plan') + '</a>';
        })()) +
        '<button type="button" class="icon-btn" data-action="exam-edit" data-id="' + e.id + '" data-key="ee-' + e.id + '" aria-label="Editar prova: ' + U.esc(e.title) + '">' + ui.icon('edit') + '</button>' +
        '<button type="button" class="icon-btn danger" data-action="exam-delete" data-id="' + e.id + '" aria-label="Excluir prova: ' + U.esc(e.title) + '">' + ui.icon('trash') + '</button></div>') +
      '</div>';
  };

  function openForm(exam, preset, focusGrade) {
    if (!SF.data.subjects.length) { needSubject(); return; }
    const e = exam || Object.assign({ subjectId: SF.q.subjects()[0].id, title: '', date: view.selected, time: '', topics: '', grade: null, maxGrade: 10 }, preset || {});
    ui.modal({
      title: exam ? 'Editar prova' : 'Nova prova',
      submitLabel: exam ? 'Salvar alterações' : 'Adicionar prova',
      body: '<div class="form-grid">' +
        ui.select({ label: 'Matéria', name: 'subjectId', value: e.subjectId, options: ui.subjectOptions(), full: true }) +
        ui.field({ label: 'Nome da avaliação', name: 'title', value: e.title, required: true, full: true, placeholder: 'Ex.: P1, Seminário, Trabalho final', attrs: 'maxlength="80" autocomplete="off"' + (focusGrade ? '' : ' autofocus') }) +
        ui.field({ label: 'Data', name: 'date', type: 'date', value: e.date, required: true }) +
        ui.field({ label: 'Horário', name: 'time', type: 'time', value: e.time }) +
        ui.field({ label: 'Conteúdo da prova', name: 'topics', type: 'textarea', value: e.topics, full: true, placeholder: 'Ex.: Capítulos 1 a 4, derivadas e limites', attrs: 'maxlength="500" rows="3"' }) +
        ui.field({ label: 'Nota obtida', name: 'grade', value: e.grade == null ? '' : U.dec(e.grade), placeholder: 'Ex.: 8,5', hint: 'Preencha depois da prova.', attrs: 'inputmode="decimal" autocomplete="off" maxlength="6"' + (focusGrade ? ' autofocus' : '') }) +
        ui.field({ label: 'Nota máxima', name: 'maxGrade', value: U.dec(e.maxGrade), required: true, attrs: 'inputmode="decimal" autocomplete="off" maxlength="6"' }) +
        '</div>',
      extra: exam ? { label: ui.icon('trash') + 'Excluir', cls: 'btn-ghost', onClick: () => { ui.closeModal(); remove(exam.id); } } : null,
      onSubmit(form) {
        const f = form.elements;
        const num = (v) => {
          const s = v.trim().replace(',', '.');
          return s === '' ? null : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
        };
        const title = f.title.value.trim();
        const date = f.date.value;
        const grade = num(f.grade.value);
        const maxGrade = num(f.maxGrade.value);
        const errors = {};
        if (!Q.subject(f.subjectId.value)) errors.subjectId = 'Escolha uma matéria.';
        if (!title) errors.title = 'Digite o nome da avaliação.';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = 'Escolha a data da prova.';
        if (maxGrade == null || !isFinite(maxGrade) || maxGrade <= 0) errors.maxGrade = 'Informe a nota máxima (ex.: 10).';
        if (grade != null && (!isFinite(grade) || grade < 0)) errors.grade = 'Nota inválida.';
        else if (grade != null && maxGrade && grade > maxGrade) errors.grade = 'A nota não pode passar da nota máxima.';
        if (!ui.setErrors(form, errors)) return false;
        const values = { subjectId: f.subjectId.value, title, date, time: f.time.value, topics: f.topics.value.trim(), grade, maxGrade };
        view.selected = date;
        view.month = date.slice(0, 8) + '01';
        if (exam) SF.commit((d) => { Object.assign(d.exams.find((x) => x.id === exam.id), values); }, { toast: 'Prova atualizada.' });
        else SF.commit((d) => { d.exams.push(Object.assign({ id: U.uid(), createdAt: Date.now() }, values)); }, { toast: 'Prova adicionada ao calendário.' });
      }
    });
  }

  function needSubject() {
    ui.modal({
      title: 'Cadastre uma matéria primeiro',
      body: '<p>Cada prova pertence a uma matéria. Cadastre a matéria e depois volte para marcar a prova.</p>',
      submitLabel: 'Cadastrar matéria',
      onSubmit() { setTimeout(() => SF.actions['subject-new'](), 0); return true; }
    });
  }
  SF.needSubject = needSubject;

  function remove(id) {
    SF.commit((d) => { d.exams = d.exams.filter((x) => x.id !== id); }, { undo: 'Prova excluída.' });
  }

  Object.assign(SF.actions, {
    'exam-new'(el) { openForm(null, el.dataset.date ? { date: el.dataset.date } : null); },
    'exam-edit'(el) { const e = SF.data.exams.find((x) => x.id === el.dataset.id); if (e) openForm(e, null, el.dataset.grade === '1'); },
    'exam-delete'(el) { remove(el.dataset.id); },
    'cal-prev'() { const d = U.parse(view.month); d.setMonth(d.getMonth() - 1); view.month = U.toISO(d); SF.render(); },
    'cal-next'() { const d = U.parse(view.month); d.setMonth(d.getMonth() + 1); view.month = U.toISO(d); SF.render(); },
    'cal-today'() { view.month = U.today().slice(0, 8) + '01'; view.selected = U.today(); SF.render(); },
    'cal-select'(el) {
      view.selected = el.dataset.date;
      if (view.selected.slice(0, 7) !== view.month.slice(0, 7)) view.month = view.selected.slice(0, 8) + '01';
      SF.render();
      const panel = document.getElementById('day-panel');
      if (panel && window.matchMedia('(max-width: 1024px)').matches) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  function calendar() {
    const first = view.month;
    const start = U.weekStart(first);
    const today = U.today();
    const monthKey = first.slice(0, 7);
    let cells = DOW.map((d) => '<div class="cal-dow" aria-hidden="true">' + d + '</div>').join('');
    for (let i = 0; i < 42; i++) {
      const iso = U.addDays(start, i);
      if (i === 35 && iso.slice(0, 7) !== monthKey) break; // 5 semanas bastam
      const exams = Q.examsOn(iso);
      const label = U.fmt(iso, { day: 'numeric', month: 'long' }) + (exams.length ? ', ' + U.plural(exams.length, 'prova', 'provas') : '');
      cells += '<button type="button" class="cal-day' + (iso.slice(0, 7) !== monthKey ? ' out' : '') + (iso === today ? ' today' : '') + (iso === view.selected ? ' selected' : '') + '"' +
        ' data-action="cal-select" data-date="' + iso + '" data-key="cd-' + iso + '" aria-label="' + label + '"' + (iso === view.selected ? ' aria-current="date"' : '') + '>' +
        '<span class="cal-num">' + Number(iso.slice(8)) + '</span>' +
        exams.slice(0, 2).map((e) => { const s = Q.subject(e.subjectId); return '<span class="cal-ev" style="--c:' + (s ? s.color : '#8396ba') + '">' + U.esc(e.title) + '</span>'; }).join('') +
        (exams.length > 2 ? '<span class="cal-more">+' + (exams.length - 2) + ' mais</span>' : '') +
        (exams.length ? '<span class="cal-dots" aria-hidden="true">' + exams.slice(0, 4).map((e) => { const s = Q.subject(e.subjectId); return '<span class="dot" style="--c:' + (s ? s.color : '#8396ba') + '"></span>'; }).join('') + '</span>' : '') +
        '</button>';
    }
    const title = U.cap(U.fmt(first, { month: 'long', year: 'numeric' }));
    return '<section class="card"><div class="cal-head">' +
      '<h2 aria-live="polite">' + title + '</h2>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-action="cal-today">Hoje</button>' +
      '<button type="button" class="icon-btn" data-action="cal-prev" data-key="cal-prev" aria-label="Mês anterior">' + ui.icon('left') + '</button>' +
      '<button type="button" class="icon-btn" data-action="cal-next" data-key="cal-next" aria-label="Próximo mês">' + ui.icon('right') + '</button>' +
      '</div><div class="cal-grid">' + cells + '</div></section>';
  }

  SF.views.provas = {
    title: 'Provas',
    render() {
      const head = '<div class="page-head"><div><h1>Calendário de provas</h1><p>' +
        (Q.upcomingExams().length ? U.plural(Q.upcomingExams().length, 'prova marcada', 'provas marcadas') + ' daqui para frente' : 'Nenhuma prova marcada') +
        '</p></div><div class="page-actions"><button type="button" class="btn btn-primary" data-action="exam-new">' + ui.icon('plus') + 'Nova prova</button></div></div>';

      if (!SF.data.subjects.length) {
        return head + '<section class="card">' + ui.empty({ icon: 'calendar', title: 'Cadastre uma matéria primeiro', text: 'Cada prova pertence a uma matéria. Depois de cadastrar, marque as datas aqui.', action: 'subject-new', label: 'Adicionar matéria' }) + '</section>';
      }

      const dayExams = Q.examsOn(view.selected);
      const upcoming = Q.upcomingExams();
      const past = Q.pastExams();
      const dayTitle = U.fmtLong(view.selected);

      return head + '<div class="exams-layout">' + calendar() +
        '<div class="stack">' +
        '<section class="card" id="day-panel"><div class="card-head"><h2>' + dayTitle + '</h2>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-action="exam-new" data-date="' + view.selected + '">' + ui.icon('plus') + 'Prova neste dia</button></div>' +
        (dayExams.length ? '<div class="list">' + dayExams.map((e) => SF.examRow(e)).join('') + '</div>' : '<p class="empty-sm">Nenhuma prova neste dia.</p>') +
        '</section>' +
        '<section class="card"><div class="card-head"><h2>Próximas provas</h2></div>' +
        (upcoming.length ? '<div class="list">' + upcoming.map((e) => SF.examRow(e)).join('') + '</div>' : '<p class="empty-sm">Nenhuma prova futura. Clique em um dia do calendário para marcar.</p>') +
        '</section>' +
        (past.length ? '<section class="card"><div class="card-head"><h2>Provas realizadas</h2></div><div class="list">' + past.map((e) => SF.examRow(e)).join('') + '</div></section>' : '') +
        '</div></div>';
    }
  };
})();
