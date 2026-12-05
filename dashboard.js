/* StudyFlow — tela inicial (resumo do dia e da semana). */
(function () {
  'use strict';

  const SF = window.SF, U = SF.u, ui = SF.ui, Q = SF.q;

  function greeting() {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }

  function stat(o) {
    return '<div class="card stat"><div class="stat-top"><span>' + o.label + '</span><span class="stat-icon ' + (o.tone || '') + '">' + ui.icon(o.icon) + '</span></div>' +
      '<div class="stat-value">' + o.value + '</div><div class="stat-sub">' + o.sub + '</div>' + (o.extra || '') + '</div>';
  }

  SF.views.inicio = {
    title: 'Início',
    render() {
      const d = SF.data;
      const today = U.today();
      const ws = U.weekStart(today);

      const head = '<div class="page-head hello"><div><h1>' + greeting() + '!</h1><p class="muted">' + U.fmtLong(today) + '</p></div>' +
        '<div class="page-actions">' +
        '<button type="button" class="btn btn-secondary" data-action="block-new" data-date="' + today + '">' + ui.icon('week') + 'Planejar estudo</button>' +
        '<button type="button" class="btn btn-primary" data-action="task-new">' + ui.icon('plus') + 'Nova tarefa</button></div></div>';

      /* Primeiros passos — some quando as três etapas estiverem feitas */
      const steps = [
        { done: d.subjects.length > 0, title: 'Cadastre suas matérias', text: 'Com cor e meta de horas por semana.', action: 'subject-new' },
        { done: d.exams.length > 0, title: 'Marque as provas', text: 'Veja a contagem regressiva de cada uma.', action: 'exam-new' },
        { done: d.blocks.length > 0, title: 'Planeje a semana', text: 'Distribua blocos de estudo nos dias.', action: 'block-new' }
      ];
      const onboarding = steps.every((s) => s.done) ? '' :
        '<section class="card" style="margin-bottom:16px"><div class="card-head"><h2>Primeiros passos</h2><span class="muted" style="font-size:13px">' + steps.filter((s) => s.done).length + ' de 3</span></div>' +
        '<div class="onboard" style="margin-top:0">' + steps.map((s, i) =>
          '<div class="onboard-step' + (s.done ? ' done' : '') + '"><span class="n">' + (s.done ? ui.icon('check', 'ic-sm') : i + 1) + '</span><div><b>' + s.title + '</b><span>' + s.text + '</span>' +
          (s.done ? '' : '<div style="margin-top:8px"><button type="button" class="btn btn-secondary btn-sm" data-action="' + s.action + '" data-date="' + today + '">Começar</button></div>') +
          '</div></div>').join('') + '</div></section>';

      /* Indicadores */
      const pending = Q.pendingCount(), late = Q.lateCount();
      const next = Q.upcomingExams()[0];
      const nextDays = next ? U.diffDays(today, next.date) : null;
      const weekBlocks = Q.weekBlocks(ws);
      const og = Q.overallGoal(ws);
      const nextSubject = next ? Q.subject(next.subjectId) : null;
      const stats = '<div class="grid grid-stats" style="margin-bottom:16px">' +
        stat({ label: 'Tarefas pendentes', icon: 'tasks', tone: late ? 'bad' : '', value: pending, sub: late ? '<span style="color:var(--danger)">' + U.plural(late, 'atrasada', 'atrasadas') + '</span>' : (pending ? 'Nenhuma atrasada' : 'Tudo em dia') }) +
        stat({ label: 'Próxima prova', icon: 'calendar', tone: next && nextDays <= 3 ? 'bad' : next && nextDays <= 7 ? 'warn' : '',
          value: next ? (nextDays === 0 ? 'Hoje' : nextDays === 1 ? 'Amanhã' : nextDays + ' dias') : '—',
          sub: next ? U.esc(next.title) + ' · ' + U.esc(nextSubject.name) : 'Nenhuma prova marcada' }) +
        stat({ label: 'Estudo na semana', icon: 'clock', tone: 'ok', value: U.fmtHours(Q.minutes(weekBlocks, true)), sub: 'de ' + U.fmtHours(Q.minutes(weekBlocks, false)) + ' planejadas' }) +
        stat({ label: 'Metas semanais', icon: 'target', value: og.count ? og.pct + '%' : '—',
          sub: og.count ? U.fmtHours(og.done) + ' de ' + U.fmtHours(og.goal) : 'Defina metas nas matérias',
          extra: og.count ? '<div class="bar" style="margin-top:6px" role="progressbar" aria-label="Metas semanais" aria-valuenow="' + og.pct + '" aria-valuemin="0" aria-valuemax="100"><span style="--p:' + og.pct / 100 + '"></span></div>' : '' }) +
        '</div>';

      /* Hoje */
      const todayBlocks = Q.blocksBetween(today, today);
      const todayTasks = Q.tasksSorted(d.tasks.filter((t) => !t.done && t.due && t.due <= today));
      const doneToday = d.tasks.filter((t) => t.done && t.doneAt && U.toISO(new Date(t.doneAt)) === today);
      const prepToday = SF.prep.todayItems();
      const todayCard = '<section class="card"><div class="card-head"><h2>Hoje</h2><a href="#/semana">Ver semana</a></div>' +
        (prepToday.length ? '<div class="today-section"><p class="today-label">Planejamento para provas</p><div class="ptask-list">' +
          prepToday.map((x) => SF.prepTaskItem(x.p, x.t, { compact: true, showPlan: true })).join('') + '</div></div>' : '') +
        (!todayBlocks.length && !todayTasks.length && !doneToday.length && prepToday.length ? '' :
        !todayBlocks.length && !todayTasks.length && !doneToday.length
          ? '<p class="empty-sm">Nada planejado para hoje.<br><button type="button" class="btn btn-secondary btn-sm" style="margin-top:10px" data-action="block-new" data-date="' + today + '">' + ui.icon('plus') + 'Adicionar bloco de estudo</button></p>'
          : (todayBlocks.length ? '<div class="today-section"><p class="today-label">Blocos de estudo</p><div class="list">' + todayBlocks.map(SF.blockRow).join('') + '</div></div>' : '') +
            (todayTasks.length || doneToday.length ? '<div class="today-section"><p class="today-label">Tarefas para hoje e atrasadas</p><div class="list">' + todayTasks.concat(doneToday).map(SF.taskRow).join('') + '</div></div>' : '')) +
        '</section>';

      /* Próximas tarefas (prazo futuro ou sem prazo) */
      const upcomingTasks = Q.tasksSorted(d.tasks.filter((t) => !t.done && (!t.due || t.due > today))).slice(0, 5);
      const tasksCard = '<section class="card"><div class="card-head"><h2>Próximas tarefas</h2><a href="#/tarefas">Ver todas</a></div>' +
        (upcomingTasks.length ? '<div class="list">' + upcomingTasks.map(SF.taskRow).join('') + '</div>'
          : '<p class="empty-sm">Nenhuma tarefa futura.</p>') + '</section>';

      /* Provas */
      const exams = Q.upcomingExams().slice(0, 4);
      const examsCard = '<section class="card"><div class="card-head"><h2>Próximas provas</h2><a href="#/provas">Calendário</a></div>' +
        (exams.length ? '<div class="list">' + exams.map((e) => SF.examRow(e, { compact: true })).join('') + '</div>'
          : '<p class="empty-sm">Nenhuma prova marcada.</p>') + '</section>';

      /* Metas por matéria */
      const goals = Q.weekGoals(ws).filter((g) => g.goal > 0);
      const goalsCard = '<section class="card"><div class="card-head"><h2>Metas da semana</h2><a href="#/progresso">Progresso</a></div>' +
        (goals.length ? goals.map((g) => {
          const p = U.pct(g.done, g.goal);
          return '<div class="goal-item"><div class="goal-line"><span style="display:inline-flex;align-items:center;gap:8px;color:var(--text)"><span class="dot" style="--c:' + g.subject.color + '"></span>' + U.esc(g.subject.name) + '</span><span><b class="num">' + U.fmtHours(g.done) + '</b> / ' + U.fmtHours(g.goal) + '</span></div>' +
            '<div class="bar' + (g.done >= g.goal ? ' ok' : '') + '" role="progressbar" aria-label="Meta de ' + U.esc(g.subject.name) + '" aria-valuenow="' + p + '" aria-valuemin="0" aria-valuemax="100"><span style="--p:' + p / 100 + '"></span></div></div>';
        }).join('') : '<p class="empty-sm">' + (d.subjects.length ? 'Nenhuma matéria com meta semanal. Defina uma ao editar a matéria.' : 'Cadastre matérias para acompanhar metas.') + '</p>') +
        '</section>';

      return head + onboarding + stats +
        '<div class="grid grid-dash"><div class="stack">' + todayCard + tasksCard + '</div><div class="stack">' + examsCard + goalsCard + '</div></div>';
    }
  };
})();
