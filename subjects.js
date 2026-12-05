/* StudyFlow — cadastro de matérias. */
(function () {
  'use strict';

  const SF = window.SF, U = SF.u, ui = SF.ui, Q = SF.q;

  function linked(id) {
    const d = SF.data;
    return {
      tasks: d.tasks.filter((t) => t.subjectId === id).length,
      exams: d.exams.filter((e) => e.subjectId === id).length,
      blocks: d.blocks.filter((b) => b.subjectId === id).length,
      plans: (d.prepPlans || []).filter((p) => p.subjectId === id).length
    };
  }

  function openForm(subject) {
    const used = SF.data.subjects.map((s) => s.color);
    const s = subject || { name: '', teacher: '', goal: '', color: SF.COLORS.find((c) => !used.includes(c)) || SF.COLORS[0] };
    const swatches = SF.COLORS.map((c, i) =>
      '<label class="swatch"><input type="radio" name="color" value="' + c + '"' + (c === s.color ? ' checked' : '') + ' aria-label="Cor ' + (i + 1) + '"><span style="--c:' + c + '"></span></label>'
    ).join('');
    ui.modal({
      title: subject ? 'Editar matéria' : 'Nova matéria',
      submitLabel: subject ? 'Salvar alterações' : 'Adicionar matéria',
      body: '<div class="form-grid">' +
        ui.field({ label: 'Nome da matéria', name: 'name', value: s.name, required: true, full: true, placeholder: 'Ex.: Cálculo I', attrs: 'maxlength="60" autocomplete="off" autofocus' }) +
        ui.field({ label: 'Professor(a)', name: 'teacher', value: s.teacher, placeholder: 'Ex.: Profa. Ana Lima', attrs: 'maxlength="60" autocomplete="off"' }) +
        ui.field({ label: 'Meta semanal (horas)', name: 'goal', value: subject && s.goal ? U.dec(s.goal) : '', placeholder: 'Ex.: 4 ou 2,5', hint: 'Quantas horas você quer estudar por semana.', attrs: 'inputmode="decimal" autocomplete="off" maxlength="5"' }) +
        '<div class="field full"><span class="label" id="color-label">Cor</span><div class="swatches" role="radiogroup" aria-labelledby="color-label">' + swatches + '</div></div>' +
        '</div>',
      extra: subject ? { label: ui.icon('trash') + 'Excluir', cls: 'btn-ghost', onClick: () => askDelete(subject.id) } : null,
      onSubmit(form) {
        const f = form.elements;
        const name = f.name.value.trim();
        const goalRaw = f.goal.value.trim().replace(',', '.');
        const goal = goalRaw === '' ? 0 : (/^\d+(\.\d+)?$/.test(goalRaw) ? Number(goalRaw) : NaN);
        const errors = {};
        if (!name) errors.name = 'Digite o nome da matéria.';
        else if (SF.data.subjects.some((x) => x.name.toLowerCase() === name.toLowerCase() && (!subject || x.id !== subject.id))) errors.name = 'Já existe uma matéria com esse nome.';
        if (!isFinite(goal) || goal < 0 || goal > 100) errors.goal = 'Informe um número entre 0 e 100.';
        if (!ui.setErrors(form, errors)) return false;
        const values = { name, teacher: f.teacher.value.trim(), goal: Math.round(goal * 2) / 2, color: (form.querySelector('input[name="color"]:checked') || {}).value || SF.COLORS[0] };
        if (subject) {
          SF.commit((d) => { Object.assign(d.subjects.find((x) => x.id === subject.id), values); }, { toast: 'Matéria atualizada.' });
        } else {
          SF.commit((d) => { d.subjects.push(Object.assign({ id: U.uid(), createdAt: Date.now() }, values)); }, { toast: 'Matéria "' + name + '" adicionada.' });
        }
      }
    });
  }

  function askDelete(id) {
    const s = Q.subject(id);
    if (!s) return;
    const l = linked(id);
    const parts = [];
    if (l.exams) parts.push(U.plural(l.exams, 'prova', 'provas'));
    if (l.blocks) parts.push(U.plural(l.blocks, 'bloco de estudo', 'blocos de estudo'));
    if (l.plans) parts.push(U.plural(l.plans, 'planejamento para prova', 'planejamentos para provas'));
    let msg = 'A matéria <b>' + U.esc(s.name) + '</b> será excluída.';
    if (parts.length) msg += ' Também serão excluídos: ' + (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' e ' + parts[parts.length - 1] : parts[0]) + '.';
    if (l.tasks) msg += ' ' + U.plural(l.tasks, 'tarefa continuará', 'tarefas continuarão') + ' na lista, como "Geral".';
    msg += ' Você poderá desfazer logo em seguida.';
    ui.confirm({
      title: 'Excluir matéria?',
      message: msg,
      confirmLabel: 'Excluir matéria',
      onConfirm() {
        SF.commit((d) => {
          d.subjects = d.subjects.filter((x) => x.id !== id);
          d.exams = d.exams.filter((x) => x.subjectId !== id);
          d.blocks = d.blocks.filter((x) => x.subjectId !== id);
          d.prepPlans = (d.prepPlans || []).filter((x) => x.subjectId !== id);
          d.tasks.forEach((t) => { if (t.subjectId === id) t.subjectId = ''; });
        }, { undo: 'Matéria excluída.' });
      }
    });
  }

  Object.assign(SF.actions, {
    'subject-new'() { openForm(null); },
    'subject-edit'(el) { const s = Q.subject(el.dataset.id); if (s) openForm(s); },
    'subject-delete'(el) { askDelete(el.dataset.id); }
  });

  SF.views.materias = {
    title: 'Matérias',
    render() {
      const subjects = Q.subjects();
      const ws = U.weekStart(U.today());
      const goals = Q.weekGoals(ws);
      const today = U.today();

      let body;
      if (!subjects.length) {
        body = '<section class="card">' + ui.empty({ icon: 'book', title: 'Cadastre sua primeira matéria', text: 'As matérias organizam tudo no StudyFlow: tarefas, provas, blocos de estudo e metas de horas.', action: 'subject-new', label: 'Adicionar matéria' }) + '</section>';
      } else {
        body = '<div class="subjects-grid">' + subjects.map((s) => {
          const g = goals.find((x) => x.subject.id === s.id);
          const pending = SF.data.tasks.filter((t) => t.subjectId === s.id && !t.done).length;
          const next = SF.data.exams.filter((e) => e.subjectId === s.id && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
          const graded = SF.data.exams.filter((e) => e.subjectId === s.id && e.grade != null);
          const avg = graded.length ? graded.reduce((sum, e) => sum + (e.grade / e.maxGrade) * 10, 0) / graded.length : null;
          const goalPct = U.pct(g.done, g.goal);
          return '<article class="card subject-card" style="--c:' + s.color + '">' +
            '<div class="subject-head"><div class="subject-avatar" aria-hidden="true">' + U.esc(U.initials(s.name)) + '</div>' +
            '<div><h3>' + U.esc(s.name) + '</h3><p>' + (s.teacher ? U.esc(s.teacher) : 'Sem professor(a) informado') + '</p></div>' +
            '<div class="row-actions">' +
            '<button type="button" class="icon-btn" data-action="subject-edit" data-id="' + s.id + '" data-key="se-' + s.id + '" aria-label="Editar ' + U.esc(s.name) + '">' + ui.icon('edit') + '</button>' +
            '<button type="button" class="icon-btn danger" data-action="subject-delete" data-id="' + s.id + '" aria-label="Excluir ' + U.esc(s.name) + '">' + ui.icon('trash') + '</button>' +
            '</div></div>' +
            '<div>' + (g.goal
              ? '<div class="goal-line"><span>Meta da semana</span><span><b class="num">' + U.fmtHours(g.done) + '</b> de ' + U.fmtHours(g.goal) + '</span></div><div class="bar' + (g.done >= g.goal ? ' ok' : '') + '" role="progressbar" aria-label="Meta semanal de ' + U.esc(s.name) + '" aria-valuenow="' + goalPct + '" aria-valuemin="0" aria-valuemax="100"><span style="--p:' + goalPct / 100 + '"></span></div>'
              : '<div class="goal-line"><span>Sem meta semanal</span><span><b class="num">' + U.fmtHours(g.done) + '</b> estudadas</span></div><div class="bar"><span style="--p:0"></span></div>') +
            '</div>' +
            '<div class="subject-stats">' +
            '<div><b>' + pending + '</b><span>' + (pending === 1 ? 'tarefa pendente' : 'tarefas pendentes') + '</span></div>' +
            '<div><b>' + (next ? (U.diffDays(today, next.date) === 0 ? 'Hoje' : U.diffDays(today, next.date) + 'd') : '—') + '</b><span>' + (next ? 'próx. prova' : 'sem provas') + '</span></div>' +
            '<div><b>' + (avg == null ? '—' : U.num(Math.round(avg * 10) / 10)) + '</b><span>média (0–10)</span></div>' +
            '</div></article>';
        }).join('') + '</div>';
      }

      return '<div class="page-head"><div><h1>Matérias</h1><p>' + (subjects.length ? U.plural(subjects.length, 'matéria cadastrada', 'matérias cadastradas') : 'Comece cadastrando o que você estuda.') + '</p></div>' +
        '<div class="page-actions"><button type="button" class="btn btn-primary" data-action="subject-new">' + ui.icon('plus') + 'Nova matéria</button></div></div>' + body;
    }
  };
})();
