/* StudyFlow — acompanhamento de progresso (calculado só com os dados registrados). */
(function () {
  'use strict';

  const SF = window.SF, U = SF.u, ui = SF.ui, Q = SF.q;

  function ring(pct, label) {
    return '<div class="ring" style="--p:' + pct + '" role="img" aria-label="' + label + ': ' + pct + '%"><div><div><b>' + pct + '%</b><span>' + label + '</span></div></div></div>';
  }

  SF.views.progresso = {
    title: 'Progresso',
    render() {
      const today = U.today();
      const ws = U.weekStart(today);
      const d = SF.data;
      const head = '<div class="page-head"><div><h1>Progresso</h1><p>Calculado a partir dos blocos de estudo concluídos, tarefas e notas que você registrou.</p></div></div>';

      if (!d.subjects.length && !d.tasks.length) {
        return head + '<section class="card">' + ui.empty({ icon: 'chart', title: 'Ainda não há o que medir', text: 'Cadastre matérias, defina metas semanais e marque blocos de estudo como feitos. Seu progresso aparece aqui automaticamente.', action: 'subject-new', label: 'Adicionar matéria' }) + '</section>';
      }

      /* Metas da semana */
      const og = Q.overallGoal(ws);
      const weekDone = Q.minutes(Q.weekBlocks(ws), true);
      const goalCard = '<section class="card"><div class="card-head"><h2>Metas desta semana</h2><a href="#/semana">Ver semana</a></div>' +
        (og.count
          ? '<div class="ring-row">' + ring(og.pct, 'da meta') + '<div class="legend">' +
            '<div><span class="dot" style="--c:var(--primary-text)"></span><span><b class="num">' + U.fmtHours(og.done) + '</b> de ' + U.fmtHours(og.goal) + ' nas metas</span></div>' +
            '<div><span class="dot" style="--c:var(--success)"></span><span>' + U.plural(Q.weekGoals(ws).filter((g) => g.goal && g.done >= g.goal).length, 'meta cumprida', 'metas cumpridas') + ' de ' + og.count + '</span></div>' +
            '<div><span class="dot"></span><span>' + U.fmtHours(weekDone) + ' estudadas no total</span></div>' +
            '</div></div>'
          : '<p class="empty-sm">Nenhuma matéria tem meta semanal. Edite uma matéria e informe quantas horas quer estudar por semana.</p>') +
        '</section>';

      /* Tarefas */
      const total = d.tasks.length, doneT = d.tasks.filter((t) => t.done).length, late = Q.lateCount();
      const taskCard = '<section class="card"><div class="card-head"><h2>Tarefas</h2><a href="#/tarefas">Ver tarefas</a></div>' +
        (total
          ? '<div class="ring-row">' + ring(U.pct(doneT, total), 'concluídas') + '<div class="legend">' +
            '<div><span class="dot" style="--c:var(--success)"></span><span><b class="num">' + doneT + '</b> concluídas</span></div>' +
            '<div><span class="dot" style="--c:var(--primary-text)"></span><span><b class="num">' + (total - doneT - late) + '</b> pendentes no prazo</span></div>' +
            '<div><span class="dot" style="--c:var(--danger)"></span><span><b class="num">' + late + '</b> atrasadas</span></div>' +
            '</div></div>'
          : '<p class="empty-sm">Nenhuma tarefa cadastrada.</p>') +
        '</section>';

      /* Horas por semana (últimas 8) */
      const weeks = [];
      for (let i = 7; i >= 0; i--) {
        const w = U.addDays(ws, -7 * i);
        weeks.push({ w, min: Q.minutes(Q.weekBlocks(w), true) });
      }
      const max = Math.max.apply(null, weeks.map((x) => x.min));
      const totalAll = Q.minutes(d.blocks, true);
      const avg = Math.round(weeks.reduce((s, x) => s + x.min, 0) / weeks.length);
      const chart = '<section class="card"><div class="card-head"><h2>Horas estudadas por semana</h2><span class="muted" style="font-size:13px">Média: ' + U.fmtHours(avg) + ' · Total geral: ' + U.fmtHours(totalAll) + '</span></div>' +
        (max
          ? '<div class="chart" role="img" aria-label="Horas estudadas nas últimas 8 semanas">' + weeks.map((x) =>
              '<div class="chart-col"><span class="chart-val">' + (x.min ? U.fmtHours(x.min) : '') + '</span><div class="chart-bar-wrap"><div class="chart-bar' + (x.min ? '' : ' empty-bar') + (x.w === ws ? ' current' : '') + '" style="--h:' + (x.min ? Math.max(3, (x.min / max) * 100) : 2) + '%"></div></div>' +
              '<span class="chart-label">' + (x.w === ws ? 'Atual' : U.fmt(x.w, { day: '2-digit', month: '2-digit' })) + '</span></div>'
            ).join('') + '</div>'
          : '<p class="empty-sm">Nenhum bloco de estudo concluído ainda. Marque blocos como feitos em <a href="#/semana">Semana</a> para ver o gráfico.</p>') +
        '</section>';

      /* Por matéria */
      const goals = Q.weekGoals(ws);
      const rows = Q.subjects().map((s) => {
        const g = goals.find((x) => x.subject.id === s.id);
        const st = d.tasks.filter((t) => t.subjectId === s.id);
        const graded = d.exams.filter((e) => e.subjectId === s.id && e.grade != null);
        const avgG = graded.length ? graded.reduce((sum, e) => sum + (e.grade / e.maxGrade) * 10, 0) / graded.length : null;
        const p = U.pct(g.done, g.goal);
        return '<tr><td><span style="display:inline-flex;align-items:center;gap:8px"><span class="dot" style="--c:' + s.color + '"></span>' + U.esc(s.name) + '</span></td>' +
          '<td>' + (g.goal
            ? '<div style="display:flex;align-items:center;gap:10px"><div class="bar' + (g.done >= g.goal ? ' ok' : '') + '" style="flex:1"><span style="--p:' + p / 100 + '"></span></div><span class="num" style="white-space:nowrap">' + U.fmtHours(g.done) + ' / ' + U.fmtHours(g.goal) + '</span></div>'
            : '<span class="muted">' + U.fmtHours(g.done) + ' (sem meta)</span>') + '</td>' +
          '<td class="num">' + U.fmtHours(Q.minutes(d.blocks.filter((b) => b.subjectId === s.id), true)) + '</td>' +
          '<td class="num">' + (st.length ? st.filter((t) => t.done).length + ' / ' + st.length : '—') + '</td>' +
          '<td class="num">' + (avgG == null ? '—' : U.num(Math.round(avgG * 10) / 10)) + '</td></tr>';
      }).join('');
      const table = d.subjects.length
        ? '<section class="card"><div class="card-head"><h2>Por matéria</h2><a href="#/materias">Ver matérias</a></div><div class="table-wrap"><table class="table">' +
          '<thead><tr><th>Matéria</th><th style="min-width:200px">Meta da semana</th><th class="num">Total estudado</th><th class="num">Tarefas</th><th class="num">Média (0–10)</th></tr></thead>' +
          '<tbody>' + rows + '</tbody></table></div></section>'
        : '';

      return head + '<div class="stack"><div class="grid grid-2">' + goalCard + taskCard + '</div>' + chart + table + '</div>';
    }
  };
})();
