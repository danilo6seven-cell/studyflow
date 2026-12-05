/* StudyFlow — componentes de interface: ícones, campos, modal, confirmação e avisos. */
(function () {
  'use strict';

  const SF = window.SF;
  const U = SF.u;
  SF.actions = {};

  const ui = {
    icon(name, cls) {
      return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
    },

    empty(o) {
      return '<div class="empty">' +
        '<div class="empty-icon">' + ui.icon(o.icon || 'book') + '</div>' +
        '<h3>' + U.esc(o.title) + '</h3>' +
        (o.text ? '<p>' + U.esc(o.text) + '</p>' : '') +
        (o.action ? '<button type="button" class="btn btn-primary" data-action="' + o.action + '"' +
          (o.data ? ' ' + o.data : '') + '>' + ui.icon('plus') + U.esc(o.label) + '</button>' : '') +
        '</div>';
    },

    /* ---------- campos de formulário ---------- */
    field(o) {
      const id = 'f-' + o.name;
      const attrs = o.attrs || '';
      const val = o.value == null ? '' : U.esc(o.value);
      const input = o.type === 'textarea'
        ? '<textarea class="textarea" id="' + id + '" name="' + o.name + '" ' + attrs + ' placeholder="' + U.esc(o.placeholder || '') + '">' + val + '</textarea>'
        : '<input class="input" id="' + id + '" name="' + o.name + '" type="' + (o.type || 'text') + '" value="' + val + '" ' +
          (o.placeholder ? 'placeholder="' + U.esc(o.placeholder) + '" ' : '') + attrs + ' aria-describedby="err-' + o.name + '">';
      return '<div class="field' + (o.full ? ' full' : '') + '">' +
        '<label for="' + id + '">' + U.esc(o.label) + (o.required ? '' : ' <span class="muted">(opcional)</span>') + '</label>' +
        input +
        (o.hint ? '<span class="hint">' + U.esc(o.hint) + '</span>' : '') +
        '<p class="field-error" id="err-' + o.name + '"></p></div>';
    },

    select(o) {
      const id = 'f-' + o.name;
      const opts = o.options.map((op) =>
        '<option value="' + U.esc(op.value) + '"' + (String(op.value) === String(o.value) ? ' selected' : '') + '>' + U.esc(op.label) + '</option>'
      ).join('');
      return '<div class="field' + (o.full ? ' full' : '') + '">' +
        '<label for="' + id + '">' + U.esc(o.label) + (o.required === false ? ' <span class="muted">(opcional)</span>' : '') + '</label>' +
        '<select class="select" id="' + id + '" name="' + o.name + '" aria-describedby="err-' + o.name + '">' + opts + '</select>' +
        '<p class="field-error" id="err-' + o.name + '"></p></div>';
    },

    subjectOptions(noneLabel) {
      const list = SF.q.subjects().map((s) => ({ value: s.id, label: s.name }));
      return noneLabel ? [{ value: '', label: noneLabel }].concat(list) : list;
    },

    subjectTag(id) {
      const s = SF.q.subject(id);
      if (!s) return '<span class="tag"><span class="dot"></span>Geral</span>';
      return '<span class="tag" style="--c:' + s.color + '"><span class="dot"></span>' + U.esc(s.name) + '</span>';
    },

    /* ---------- modal ---------- */
    _modal: null,
    modal(o) {
      const dlg = document.getElementById('modal');
      const form = document.getElementById('modal-form');
      // Se já houver um modal aberto (ex.: "Excluir" dentro do formulário), troca o conteúdo
      // e mantém o elemento que abriu o primeiro para devolver o foco no fim.
      const wasOpen = dlg.open;
      const opener = wasOpen && ui._modal ? ui._modal.opener : document.activeElement;
      ui._modal = { o, opener };

      document.getElementById('modal-title').textContent = o.title;
      document.getElementById('modal-body').innerHTML = o.body + '<p class="form-error" id="form-error" role="alert"></p>';
      const foot = document.getElementById('modal-foot');
      foot.innerHTML =
        (o.extra ? '<button type="button" class="btn ' + (o.extra.cls || 'btn-ghost') + '" data-modal-extra>' + o.extra.label + '</button><span class="spacer"></span>' : '') +
        (o.hideCancel ? '' : '<button type="button" class="btn btn-secondary" data-modal-close>' + (o.cancelLabel || 'Cancelar') + '</button>') +
        '<button type="submit" class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '">' + U.esc(o.submitLabel || 'Salvar') + '</button>';

      if (!wasOpen) dlg.showModal();
      if (o.onOpen) o.onOpen(form);
      const first = form.querySelector('[autofocus]') || form.querySelector('.modal-body input, .modal-body select, .modal-body textarea');
      if (first) first.focus(); else foot.querySelector('[type="submit"]').focus();
    },
    closeModal() {
      const dlg = document.getElementById('modal');
      if (dlg.open) dlg.close();
    },

    setErrors(form, errors) {
      form.querySelectorAll('.field-error').forEach((p) => { p.textContent = ''; });
      form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      const fe = form.querySelector('#form-error');
      if (fe) fe.textContent = errors._form || '';
      let first = null;
      Object.keys(errors).forEach((k) => {
        if (k === '_form') return;
        const p = form.querySelector('#err-' + k);
        const el = form.elements[k];
        if (p) p.textContent = errors[k];
        if (el && el.setAttribute) { el.setAttribute('aria-invalid', 'true'); if (!first) first = el; }
      });
      if (first) first.focus();
      return Object.keys(errors).length === 0;
    },

    confirm(o) {
      ui.modal({
        title: o.title,
        body: '<p>' + o.message + '</p>',
        submitLabel: o.confirmLabel || 'Confirmar',
        danger: o.danger !== false,
        onSubmit() { o.onConfirm(); return true; }
      });
    },

    /* ---------- avisos (toasts) ---------- */
    clearUndo() {
      document.querySelectorAll('#toasts .toast.has-action').forEach((t) => t.remove());
    },
    toast(msg, o) {
      o = o || {};
      const box = document.getElementById('toasts');
      const el = document.createElement('div');
      el.className = 'toast' + (o.error ? ' error' : '') + (o.action ? ' has-action' : '');
      el.innerHTML = '<span class="dot"></span><p>' + U.esc(msg) + '</p>' +
        (o.action ? '<button type="button">' + U.esc(o.action) + '</button>' : '');
      let timer;
      const remove = () => {
        clearTimeout(timer);
        if (!el.isConnected) return;
        el.classList.add('out');
        setTimeout(() => el.remove(), 260);
      };
      if (o.action) {
        el.querySelector('button').addEventListener('click', () => { remove(); o.onAction(); });
      }
      box.appendChild(el);
      while (box.children.length > 3) box.firstElementChild.remove();
      timer = setTimeout(remove, o.duration || (o.action ? 6000 : 3200));
    }
  };
  SF.ui = ui;

  /* ---------- eventos do modal ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const dlg = document.getElementById('modal');
    const form = document.getElementById('modal-form');

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const m = ui._modal;
      if (!m) return;
      const ok = m.o.onSubmit ? m.o.onSubmit(form) : true;
      if (ok !== false && ui._modal === m) dlg.close();
    });
    form.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-modal-close]')) dlg.close();
      else if (ev.target.closest('[data-modal-extra]') && ui._modal && ui._modal.o.extra) ui._modal.o.extra.onClick();
    });
    // Limpa o erro de um campo assim que o usuário corrige
    form.addEventListener('input', (ev) => {
      const el = ev.target;
      if (el.name && el.getAttribute('aria-invalid')) {
        el.removeAttribute('aria-invalid');
        const p = form.querySelector('#err-' + el.name);
        if (p) p.textContent = '';
      }
    });
    // Clique no fundo escuro fecha o modal
    dlg.addEventListener('mousedown', (ev) => { if (ev.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => {
      // O evento "close" chega de forma assíncrona: se outro modal já foi aberto, ele não é afetado.
      if (dlg.open) return;
      const m = ui._modal;
      ui._modal = null;
      if (m && m.opener && m.opener.isConnected && m.opener.focus) m.opener.focus();
      else SF.restoreFocus && SF.restoreFocus(m && m.opener);
    });
  });
})();
