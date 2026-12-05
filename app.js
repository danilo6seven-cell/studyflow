/* StudyFlow — navegação, renderização e eventos globais. */
(function () {
  'use strict';

  const SF = window.SF;
  const ROUTES = ['inicio', 'materias', 'tarefas', 'provas', 'preparacao', 'semana', 'progresso', 'ajustes'];
  const viewEl = document.getElementById('view');
  const sidebar = document.getElementById('sidebar');
  const scrim = document.querySelector('.scrim');
  const menuBtn = document.querySelector('[data-action="open-drawer"]');
  let current = null;

  function routeFromHash() {
    const r = (location.hash.match(/^#\/([a-z]+)/) || [])[1];
    return ROUTES.includes(r) ? r : 'inicio';
  }

  /* Redesenha a tela atual preservando a rolagem e o foco do teclado */
  SF.render = function () {
    const route = routeFromHash();
    // A "página" é o hash inteiro (ex.: #/preparacao/<id>/simulados), para sub-rotas também animarem e rolarem ao topo
    const page = route + '|' + location.hash.split('?')[0];
    const changed = page !== current;
    const active = document.activeElement;
    const focusKey = !changed && active && viewEl.contains(active) ? active.getAttribute('data-key') : null;
    const scroll = window.scrollY;

    current = page;
    const v = SF.views[route];
    viewEl.innerHTML = v.render();

    if (changed) {
      viewEl.classList.remove('enter');
      void viewEl.offsetWidth; // reinicia a animação de entrada
      viewEl.classList.add('enter');
      window.scrollTo(0, 0);
      document.title = v.title + ' · StudyFlow';
      document.getElementById('topbar-title').textContent = v.title;
      document.querySelectorAll('[data-route]').forEach((a) => {
        const on = a.dataset.route === route;
        a.classList.toggle('active', on);
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
    } else {
      window.scrollTo(0, scroll);
      if (focusKey) {
        const el = viewEl.querySelector('[data-key="' + CSS.escape(focusKey) + '"]');
        // Se o item saiu da lista (ex.: tarefa concluída no filtro "Pendentes"), o foco fica na área principal
        (el || viewEl).focus({ preventScroll: true });
      }
    }

    const late = SF.q.lateCount();
    const badge = document.getElementById('badge-tarefas');
    badge.hidden = !late;
    badge.textContent = late;
    badge.title = late ? late + ' atrasada(s)' : '';

    // Planejamentos com tarefas para trás (só provas que ainda não aconteceram)
    const behind = SF.prep.plans().filter((p) => SF.prep.daysLeft(p) > 0 && SF.prep.overdue(p).length).length;
    const pb = document.getElementById('badge-preparacao');
    pb.hidden = !behind;
    pb.textContent = behind;
    pb.title = behind ? behind + ' planejamento(s) para reorganizar' : '';
  };

  /* Depois de fechar um modal cujo botão de origem foi redesenhado */
  SF.restoreFocus = function (opener) {
    const key = opener && opener.getAttribute && opener.getAttribute('data-key');
    const el = key && viewEl.querySelector('[data-key="' + CSS.escape(key) + '"]');
    if (el) el.focus({ preventScroll: true });
    else viewEl.focus({ preventScroll: true });
  };

  /* ---------- menu lateral (celular) ---------- */
  function openDrawer() {
    sidebar.classList.add('open');
    scrim.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
    const first = sidebar.querySelector('.nav-link.active') || sidebar.querySelector('.nav-link');
    if (first) first.focus();
  }
  function closeDrawer(returnFocus) {
    if (!sidebar.classList.contains('open')) return;
    sidebar.classList.remove('open');
    scrim.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) menuBtn.focus();
  }
  SF.actions['open-drawer'] = openDrawer;
  SF.actions['close-drawer'] = () => closeDrawer(true);

  /* ---------- eventos ---------- */
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]');
    if (el && !el.disabled && SF.actions[el.dataset.action]) {
      ev.preventDefault();
      SF.actions[el.dataset.action](el, ev);
      return;
    }
    if (ev.target.closest('.sidebar .nav-link')) closeDrawer(false);
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target.closest('[data-change]');
    if (el && SF.changes && SF.changes[el.dataset.change]) SF.changes[el.dataset.change](el, ev);
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && sidebar.classList.contains('open')) closeDrawer(true);
  });

  window.addEventListener('hashchange', () => {
    SF.render();
    viewEl.focus({ preventScroll: true });
  });

  // Ao voltar para a aba em outro dia, atualiza "hoje", atrasos e contagens
  let lastDay = SF.u.today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && SF.u.today() !== lastDay) { lastDay = SF.u.today(); SF.render(); }
  });

  // Sincroniza alterações feitas em outra aba
  window.addEventListener('storage', (ev) => {
    if (ev.key !== SFStorage.KEY) return;
    SF.data = SFStorage.load().data;
    SF.render();
  });

  /* ---------- início ---------- */
  if (!location.hash) history.replaceState(null, '', '#/inicio');
  SF.render();
  if (SF.loadError) SF.ui.toast(SF.loadError, { error: true, duration: 8000 });
})();
