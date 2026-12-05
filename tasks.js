/* StudyFlow — gerenciador de tarefas. */
(function () {
  'use strict';

  const SF = window.SF, U = SF.u, ui = SF.ui, Q = SF.q;
  const view = { filter: 'pending', subject: 'all' };

  /* Linha de tarefa (usada também no Início) */
  SF.taskRow = function (t) {
    const state = Q.taskState(t);
    const today = U.today();
    let due = '';
    if (t.due) {
      if (state === 'late') due = '<span class="tag tag-danger">' + ui.icon('alert', 'ic-sm') + 'Atrasada · ' + U.fmtShort(t.due) + '</span>';
      else if (!t.done && t.due === today) due = '<span class="tag tag-warning">' + ui.icon('clock', 'ic-sm') + 'Hoje</span>';
      else due = '<span class="tag">' + ui.icon('calendar', 'ic-sm') + U.fmtRelative(t.due) + '</span>';
    }
    const pr = SF.PRIORITY[t.priority];
    const prio = !t.done && t.priority !== 'low' ? '<span class="tag ' + pr.cls + '">' + ui.icon('flag', 'ic-sm') + pr.label + '</span>' : '';
    return '<div class="row' + (t.done ? ' done' : '') + '">' +
      '<button type="button" class="check" role="checkbox" aria-checked="' + t.done + '" data-action="task-toggle" data-id="' + t.id + '" data-key="tt-' + t.id + '" aria-label="' + (t.done ? 'Reabrir' : 'Concluir') + ' tarefa: ' + U.esc(t.title) + '">' + ui.icon('check') + '</button>' +
      '<div class="row-main"><div class="row-title">' + U.esc(t.title) + '</div>' +
      '<div class="row-meta">' + ui.subjectTag(t.subjectId) + due + prio +
      (t.notes ? '<span class="muted" title="' + U.esc(t.notes) + '">' + U.esc(t.notes.length > 60 ? t.notes.slice(0, 60) + '…' : t.notes) + '</span>' : '') +
      '</div></div>' +
      '<div class="row-actions">' +
      '<button type="button" class="icon-btn" data-action="task-edit" data-id="' + t.id + '" data-key="te-' + t.id + '" aria-label="Editar tarefa: ' + U.esc(t.title) + '">' + ui.icon('edit') + '</button>' +
      '<button type="button" class="icon-btn danger" data-action="task-delete" data-id="' + t.id + '" aria-label="Excluir tarefa: ' + U.esc(t.title) + '">' + ui.icon('trash') + '</button>' +
      '</div></div>';
  };

  function openForm(task, preset) {
    const t = task || Object.assign({ title: '', subjectId: '', due: '', priority: 'medium', notes: '' }, preset || {});
    ui.modal({
      title: task ? 'Editar tarefa' : 'Nova tarefa',
      submitLabel: task ? 'Salvar alterações' : 'Adicionar tarefa',
      body: '<div class="form-grid">' +
        ui.field({ label: 'O que precisa ser feito?', name: 'title', value: t.title, required: true, full: true, placeholder: 'Ex.: Resolver lista de exercícios 3', attrs: 'maxlength="140" autocomplete="off" autofocus' }) +
        ui.select({ label: 'Matéria', name: 'subjectId', value: t.subjectId, options: ui.subjectOptions('Geral (sem matéria)') }) +
        ui.field({ label: 'Prazo', name: 'due', type: 'date', value: t.due }) +
        ui.select({ label: 'Prioridade', name: 'priority', value: t.priority, options: [
          { value: 'high', label: 'Alta' }, { value: 'medium', label: 'Média' }, { value: 'low', label: 'Baixa' }] }) +
        ui.field({ label: 'Observações', name: 'notes', type: 'textarea', value: t.notes, full: true, attrs: 'maxlength="500" rows="3"' }) +
        '</div>',
      extra: task ? { label: ui.icon('trash') + 'Excluir', cls: 'btn-ghost', onClick: () => { ui.closeModal(); remove(task.id); } } : null,
      onSubmit(form) {
        const f = form.elements;
        const title = f.title.value.trim();
        const due = f.due.value;
        const errors = {};
        if (!title) errors.title = 'Digite o nome da tarefa.';
        if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) errors.due = 'Data inválida.';
        if (!ui.setErrors(form, errors)) return false;
        const values = { title, subjectId: f.subjectId.value, due, priority: f.priority.value, notes: f.notes.value.trim() };
        if (task) {
          SF.commit((d) => { Object.assign(d.tasks.find((x) => x.id === task.id), values); }, { toast: 'Tarefa atualizada.' });
        } else {
          SF.commit((d) => { d.tasks.push(Object.assign({ id: U.uid(), done: false, doneAt: null, createdAt: Date.now() }, values)); }, { toast: 'Tarefa adicionada.' });
        }
      }
    });
  }

  function remove(id) {
    const t = SF.data.tasks.find((x) => x.id === id);
    if (!t) return;
    SF.commit((d) => { d.tasks = d.tasks.filter((x) => x.id !== id); }, { undo: 'Tarefa excluída.' });
  }

  Object.assign(SF.actions, {
    'task-new'(el) { openForm(null, { due: el.dataset.due || '', subjectId: el.dataset.subject || (view.subject !== 'all' && view.subject !== 'none' ? view.subject : '') }); },
    'task-edit'(el) { const t = SF.data.tasks.find((x) => x.id === el.dataset.id); if (t) openForm(t); },
    'task-delete'(el) { remove(el.dataset.id); },
    'task-toggle'(el) {
      const id = el.dataset.id;
      const t = SF.data.tasks.find((x) => x.id === id);
      if (!t) return;
      const done = !t.done;
      SF.commit((d) => { const x = d.tasks.find((y) => y.id === id); x.done = done; x.doneAt = done ? Date.now() : null; },
        done ? { undo: 'Tarefa concluída.' } : {});
    },
    'task-filter'(el) { view.filter = el.dataset.filter; SF.render(); },
    'task-clear-done'() {
      const n = SF.data.tasks.filter((t) => t.done).length;
      ui.confirm({
        title: 'Limpar tarefas concluídas',
        message: 'Remover ' + U.plural(n, 'tarefa concluída', 'tarefas concluídas') + ' da lista? Você poderá desfazer logo em seguida.',
        confirmLabel: 'Limpar',
        onConfirm() { SF.commit((d) => { d.tasks = d.tasks.filter((t) => !t.done); }, { undo: U.plural(n, 'tarefa removida', 'tarefas removidas') + '.' }); }
      });
    }
  });
  SF.changes = SF.changes || {};
  SF.changes['task-subject'] = (el) => { view.subject = el.value; SF.render(); };

  SF.views.tarefas = {
    title: 'Tarefas',
    render() {
      const all = SF.data.tasks;
      if (view.subject !== 'all' && view.subject !== 'none' && !Q.subject(view.subject)) view.subject = 'all';
      const bySubject = all.filter((t) => view.subject === 'all' || (view.subject === 'none' ? !t.subjectId : t.subjectId === view.subject));
      const counts = {
        pending: bySubject.filter((t) => !t.done).length,
        late: bySubject.filter((t) => Q.taskState(t) === 'late').length,
        done: bySubject.filter((t) => t.done).length,
        all: bySubject.length
      };
      const list = Q.tasksSorted(bySubject.filter((t) => {
        if (view.filter === 'pending') return !t.done;
        if (view.filter === 'late') return Q.taskState(t) === 'late';
        if (view.filter === 'done') return t.done;
        return true;
      }));

      const seg = [['pending', 'Pendentes'], ['late', 'Atrasadas'], ['done', 'Concluídas'], ['all', 'Todas']].map(([k, label]) =>
        '<button type="button" data-action="task-filter" data-filter="' + k + '" data-key="tf-' + k + '" aria-pressed="' + (view.filter === k) + '">' + label + ' <span class="count">' + counts[k] + '</span></button>'
      ).join('');

      const subjOpts = [{ value: 'all', label: 'Todas as matérias' }, { value: 'none', label: 'Geral (sem matéria)' }]
        .concat(SF.q.subjects().map((s) => ({ value: s.id, label: s.name })))
        .map((o) => '<option value="' + U.esc(o.value) + '"' + (o.value === view.subject ? ' selected' : '') + '>' + U.esc(o.label) + '</option>').join('');

      let body;
      if (!all.length) {
        body = ui.empty({ icon: 'tasks', title: 'Nenhuma tarefa ainda', text: 'Anote trabalhos, listas de exercícios e leituras. Marque como concluída quando terminar.', action: 'task-new', label: 'Criar primeira tarefa' });
      } else if (!list.length) {
        const msg = { pending: 'Nenhuma tarefa pendente aqui. Bom trabalho!', late: 'Nenhuma tarefa atrasada.', done: 'Nenhuma tarefa concluída ainda.', all: 'Nenhuma tarefa nesta matéria.' }[view.filter];
        body = '<p class="empty-sm">' + msg + '</p>';
      } else {
        body = '<div class="list">' + list.map(SF.taskRow).join('') + '</div>';
      }

      return '<div class="page-head"><div><h1>Tarefas</h1><p>' +
        U.plural(Q.pendingCount(), 'pendente', 'pendentes') + ' · ' + U.plural(SF.data.tasks.filter((t) => t.done).length, 'concluída', 'concluídas') +
        '</p></div><div class="page-actions">' +
        (view.filter === 'done' && counts.done ? '<button type="button" class="btn btn-secondary" data-action="task-clear-done">' + ui.icon('trash') + 'Limpar concluídas</button>' : '') +
        '<button type="button" class="btn btn-primary" data-action="task-new">' + ui.icon('plus') + 'Nova tarefa</button></div></div>' +
        (all.length ? '<div class="toolbar"><div class="segmented" role="group" aria-label="Filtrar por situação">' + seg + '</div>' +
          '<label class="sr-only" for="task-subject">Filtrar por matéria</label><select id="task-subject" class="select" data-change="task-subject" data-key="task-subject">' + subjOpts + '</select></div>' : '') +
        '<section class="card task-card" aria-label="Lista de tarefas">' + body + '</section>';
    }
  };
})();
