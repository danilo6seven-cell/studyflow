/* StudyFlow — planejamento semanal (blocos de estudo). */
(function () {
  'use strict';

  const SF = window.SF, U = SF.u, ui = SF.ui, Q = SF.q;
  const view = { week: U.weekStart(U.today()) };
  const DURATIONS = [15, 25, 30, 45, 50, 60, 75, 90, 120, 150, 180, 240];

  SF.blockRange = (b) => b.start + '–' + U.fromMin(U.toMin(b.start) + b.duration);

  SF.blockRow = function (b) {
    const s = Q.subject(b.subjectId);
    return '<div class="row' + (b.done ? ' done' : '') + '">' +
      '<button type="button" class="check" role="checkbox" aria-checked="' + b.done + '" data-action="block-toggle" data-id="' + b.id + '" data-key="bt-' + b.id + '" aria-label="Marcar estudo de ' + U.esc(s.name) + ' como ' + (b.done ? 'não feito' : 'feito') + '">' + ui.icon('check') + '</button>' +
      '<div class="row-main"><div class="row-title">' + U.esc(s.name) + (b.topic ? ' <span class="muted">· ' + U.esc(b.topic) + '</span>' : '') + '</div>' +
      '<div class="row-meta"><span class="dot" style="--c:' + s.color + '"></span><span class="num">' + SF.blockRange(b) + '</span><span>' + U.fmtHours(b.duration) + '</span></div></div></div>';
  };

  function conflict(date, start, duration, ignoreId) {
    const a1 = U.toMin(start), a2 = a1 + duration;
    return SF.data.blocks.find((b) => b.id !== ignoreId && b.date === date && U.toMin(b.start) < a2 && a1 < U.toMin(b.start) + b.duration);
  }

  /* Sugere o próximo horário livre do dia */
  function nextFreeStart(date) {
    const day = SF.data.blocks.filter((b) => b.date === date);
    if (!day.length) return '19:00';
    const end = Math.max.apply(null, day.map((b) => U.toMin(b.start) + b.duration));
    return end + 30 <= 1440 ? U.fromMin(end) : '19:00';
  }

  function openForm(block, date) {
    if (!SF.data.subjects.length) { SF.needSubject(); return; }
    const b = block || { subjectId: Q.subjects()[0].id, date: date || U.today(), start: nextFreeStart(date || U.today()), duration: 60, topic: '' };
    const durs = DURATIONS.includes(b.duration) ? DURATIONS : DURATIONS.concat(b.duration).sort((x, y) => x - y);
    ui.modal({
      title: block ? 'Editar bloco de estudo' : 'Novo bloco de estudo',
      submitLabel: block ? 'Salvar alterações' : 'Adicionar ao plano',
      body: '<div class="form-grid">' +
        ui.select({ label: 'Matéria', name: 'subjectId', value: b.subjectId, options: ui.subjectOptions(), full: true }) +
        ui.field({ label: 'Dia', name: 'date', type: 'date', value: b.date, required: true }) +
        ui.field({ label: 'Início', name: 'start', type: 'time', value: b.start, required: true }) +
        ui.select({ label: 'Duração', name: 'duration', value: b.duration, options: durs.map((m) => ({ value: m, label: U.fmtHours(m) })) }) +
        ui.field({ label: 'Assunto', name: 'topic', value: b.topic, placeholder: 'Ex.: Revisar capítulo 2', attrs: 'maxlength="120" autocomplete="off"' }) +
        '</div>',
      extra: block ? { label: ui.icon('trash') + 'Excluir', cls: 'btn-ghost', onClick: () => { ui.closeModal(); remove(block.id); } } : null,
      onSubmit(form) {
        const f = form.elements;
        const date = f.date.value, start = f.start.value, duration = Number(f.duration.value);
        const errors = {};
        if (!Q.subject(f.subjectId.value)) errors.subjectId = 'Escolha uma matéria.';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = 'Escolha o dia.';
        if (!/^\d{2}:\d{2}$/.test(start)) errors.start = 'Informe o horário de início.';
        else if (U.toMin(start) + duration > 1440) errors.duration = 'O bloco precisa terminar até 23:59.';
        else if (!errors.date) {
          const c = conflict(date, start, duration, block && block.id);
          if (c) errors.start = 'Conflita com ' + Q.subject(c.subjectId).name + ' (' + SF.blockRange(c) + ').';
        }
        if (!ui.setErrors(form, errors)) return false;
        const values = { subjectId: f.subjectId.value, date, start, duration, topic: f.topic.value.trim() };
        view.week = U.weekStart(date);
        if (block) SF.commit((d) => { Object.assign(d.blocks.find((x) => x.id === block.id), values); }, { toast: 'Bloco atualizado.' });
        else SF.commit((d) => { d.blocks.push(Object.assign({ id: U.uid(), done: false }, values)); }, { toast: 'Bloco adicionado ao plano.' });
      }
    });
  }

  function remove(id) {
    SF.commit((d) => { d.blocks = d.blocks.filter((x) => x.id !== id); }, { undo: 'Bloco excluído.' });
  }

  function copyPrevious() {
    const prev = Q.weekBlocks(U.addDays(view.week, -7));
    const toAdd = [];
    let skipped = 0;
    prev.forEach((b) => {
      const date = U.addDays(b.date, 7);
      if (conflict(date, b.start, b.duration, null) || toAdd.some((x) => x.date === date && U.toMin(x.start) < U.toMin(b.start) + b.duration && U.toMin(b.start) < U.toMin(x.start) + x.duration)) { skipped++; return; }
      toAdd.push({ id: U.uid(), subjectId: b.subjectId, date, start: b.start, duration: b.duration, topic: b.topic, done: false });
    });
    if (!toAdd.length) {
      ui.toast(skipped ? 'Todos os horários da semana anterior já estão ocupados nesta semana.' : 'A semana anterior não tem blocos para copiar.');
      return;
    }
    SF.commit((d) => { d.blocks.push.apply(d.blocks, toAdd); },
      { undo: U.plural(toAdd.length, 'bloco copiado', 'blocos copiados') + (skipped ? ' (' + skipped + ' com conflito ignorado' + (skipped > 1 ? 's' : '') + ')' : '') + '.' });
  }

  Object.assign(SF.actions, {
    'block-new'(el) { openForm(null, el.dataset.date); },
    'block-edit'(el) { const b = SF.data.blocks.find((x) => x.id === el.dataset.id); if (b) openForm(b); },
    'block-delete'(el) { remove(el.dataset.id); },
    'block-toggle'(el) {
      const id = el.dataset.id;
      const b = SF.data.blocks.find((x) => x.id === id);
      if (!b) return;
      const done = !b.done;
      SF.commit((d) => { d.blocks.find((x) => x.id === id).done = done; }, done ? { toast: U.fmtHours(b.duration) + ' de estudo registradas.' } : {});
    },
    'week-prev'() { view.week = U.addDays(view.week, -7); SF.render(); },
    'week-next'() { view.week = U.addDays(view.week, 7); SF.render(); },
    'week-today'() { view.week = U.weekStart(U.today()); SF.render(); },
    'week-copy'() { copyPrevious(); }
  });

  SF.views.semana = {
    title: 'Semana',
    render() {
      const ws = view.week, we = U.addDays(ws, 6);
      const today = U.today();
      const blocks = Q.weekBlocks(ws);
      const planned = Q.minutes(blocks, false), done = Q.minutes(blocks, true);
      const isCurrent = ws === U.weekStart(today);
      const label = U.fmt(ws, { day: 'numeric', month: 'short' }).replace('.', '') + ' – ' + U.fmt(we, { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '');
      const prevCount = Q.weekBlocks(U.addDays(ws, -7)).length;

      const head = '<div class="page-head"><div><h1>Planejamento semanal</h1><p>Distribua blocos de estudo e marque o que cumprir.</p></div>' +
        '<div class="page-actions"><button type="button" class="btn btn-primary" data-action="block-new" data-date="' + (isCurrent ? today : ws) + '">' + ui.icon('plus') + 'Novo bloco</button></div></div>';

      if (!SF.data.subjects.length) {
        return head + '<section class="card">' + ui.empty({ icon: 'week', title: 'Cadastre uma matéria primeiro', text: 'Os blocos de estudo são ligados às matérias e contam para as metas semanais.', action: 'subject-new', label: 'Adicionar matéria' }) + '</section>';
      }

      const pct = U.pct(done, planned);
      const summary = '<div class="week-summary">' +
        '<div class="card stat"><div class="stat-top"><span>Planejado</span><span class="stat-icon">' + ui.icon('week') + '</span></div><div class="stat-value">' + U.fmtHours(planned) + '</div><div class="stat-sub">' + U.plural(blocks.length, 'bloco', 'blocos') + ' nesta semana</div></div>' +
        '<div class="card stat"><div class="stat-top"><span>Concluído</span><span class="stat-icon ok">' + ui.icon('check') + '</span></div><div class="stat-value">' + U.fmtHours(done) + '</div><div class="stat-sub">' + U.plural(blocks.filter((b) => b.done).length, 'bloco feito', 'blocos feitos') + '</div></div>' +
        '<div class="card stat"><div class="stat-top"><span>Cumprimento do plano</span><span class="stat-icon">' + ui.icon('target') + '</span></div><div class="stat-value">' + pct + '%</div>' +
        '<div class="bar' + (pct === 100 ? ' ok' : '') + '" role="progressbar" aria-label="Cumprimento do plano" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><span style="--p:' + pct / 100 + '"></span></div></div>' +
        '</div>';

      const toolbar = '<div class="toolbar"><div class="cal-head week-nav">' +
        '<button type="button" class="icon-btn" data-action="week-prev" data-key="week-prev" aria-label="Semana anterior">' + ui.icon('left') + '</button>' +
        '<h2 aria-live="polite">' + label + '</h2>' +
        '<button type="button" class="icon-btn" data-action="week-next" data-key="week-next" aria-label="Próxima semana">' + ui.icon('right') + '</button>' +
        (isCurrent ? '<span class="tag tag-primary">Esta semana</span>' : '<button type="button" class="btn btn-secondary btn-sm" data-action="week-today">Ir para esta semana</button>') +
        '</div>' +
        (prevCount ? '<button type="button" class="btn btn-secondary btn-sm" data-action="week-copy">' + ui.icon('copy') + 'Copiar semana anterior</button>' : '') +
        '</div>';

      let cols = '';
      for (let i = 0; i < 7; i++) {
        const iso = U.addDays(ws, i);
        const day = blocks.filter((b) => b.date === iso);
        const mins = Q.minutes(day, false);
        cols += '<section class="day-col' + (iso === today ? ' today' : '') + '" aria-label="' + U.fmtLong(iso) + '">' +
          '<div class="day-head"><b>' + U.fmt(iso, { weekday: 'short' }).replace('.', '') + ' ' + U.fmt(iso, { day: '2-digit', month: '2-digit' }) + '</b><span>' + (mins ? U.fmtHours(mins) : '') + '</span></div>' +
          day.map((b) => {
            const s = Q.subject(b.subjectId);
            return '<div class="block' + (b.done ? ' done' : '') + '" style="--c:' + s.color + '">' +
              '<div class="block-top"><button type="button" class="check" role="checkbox" aria-checked="' + b.done + '" data-action="block-toggle" data-id="' + b.id + '" data-key="bt-' + b.id + '" aria-label="Marcar ' + U.esc(s.name) + ' às ' + b.start + ' como ' + (b.done ? 'não feito' : 'feito') + '">' + ui.icon('check') + '</button>' +
              '<span class="block-title">' + U.esc(s.name) + '</span></div>' +
              '<span class="block-time">' + SF.blockRange(b) + ' · ' + U.fmtHours(b.duration) + '</span>' +
              (b.topic ? '<span class="block-topic">' + U.esc(b.topic) + '</span>' : '') +
              '<div class="block-actions">' +
              '<button type="button" class="icon-btn" data-action="block-edit" data-id="' + b.id + '" data-key="be-' + b.id + '" aria-label="Editar bloco de ' + U.esc(s.name) + ' às ' + b.start + '">' + ui.icon('edit') + '</button>' +
              '<button type="button" class="icon-btn danger" data-action="block-delete" data-id="' + b.id + '" aria-label="Excluir bloco de ' + U.esc(s.name) + ' às ' + b.start + '">' + ui.icon('trash') + '</button>' +
              '</div></div>';
          }).join('') +
          '<button type="button" class="day-add" data-action="block-new" data-date="' + iso + '" data-key="da-' + iso + '">' + ui.icon('plus', 'ic-sm') + 'Adicionar</button>' +
          '</section>';
      }

      return head + summary + toolbar + '<div class="week-grid">' + cols + '</div>';
    }
  };
})();
