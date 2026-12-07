// adapter.js — преобразует MY_SYSTEM в CC_DATA (формат Command Center)
// Редактировать этот файл не нужно — редактируйте my-system.js

(function () {
  // Override from localStorage if the user saved settings in the panel
  try {
    var stored = localStorage.getItem('sistema_starter_data');
    if (stored) {
      var parsed = JSON.parse(stored);
      if (parsed && parsed.owner) window.MY_SYSTEM = parsed;
    }
  } catch (e) { /* ignore */ }

  var S = window.MY_SYSTEM;
  if (!S) { console.error('[adapter] MY_SYSTEM not defined'); return; }

  var now = new Date();

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  function formatAgo(minutes) {
    if (minutes < 60) return minutes + ' мин';
    var h = Math.floor(minutes / 60);
    if (h < 24) return h + ' ч';
    return Math.floor(h / 24) + ' д';
  }

  var STATUS_STATE = {
    'работает': 'fresh',
    'ждёт':     'warm',
    'застрял':  'stale',
    'спит':     'stale'
  };

  // --- roles from departments
  var roles = (S.departments || []).map(function (d) {
    return { id: d.id, label: d.name, what_ru: d.what || '' };
  });

  // --- agents
  var agents = (S.agents || []).map(function (a, i) {
    var state = STATUS_STATE[a.status] || 'stale';
    var id = 'ag' + i + '_' + (a.department || 'x').replace(/\W/g, '');
    var d24 = a.done_today || 0;
    var lastAgo = d24 > 0 ? (Math.round(60 / Math.max(1, d24)) + ' мин назад') : 'давно';
    return {
      id: id,
      kind: 'worker',
      role: a.department || (roles[0] ? roles[0].id : 'x'),
      label: a.name,
      state: state,
      last_ago: lastAgo,
      done_count: d24 * 7,
      done_24h: d24,
      ready:   state === 'fresh' ? Math.floor(hash(id + 'r') * 4) : 0,
      running: state === 'fresh' ? 1 + Math.floor(hash(id + 'rn') * 2) : 0,
      blocked: a.status === 'застрял' ? 1 : 0,
      what_ru: a.what || ''
    };
  });

  // --- synthetic repos (one per department, up to 6)
  var repos = (S.departments || []).slice(0, 6).map(function (d) {
    return {
      id: d.id,
      age_h: Math.floor(hash(d.id + 'h') * 18),
      commits_24h: Math.floor(hash(d.id + 'c') * 12),
      prs_24h: Math.floor(hash(d.id + 'p') * 3),
      ago: (Math.floor(hash(d.id + 'a') * 8) + 1) + ' ч',
      sha_short: null,
      url: null
    };
  });

  // --- decisions (all custom, no external links)
  var decisions = (S.decisions || []).map(function (d, i) {
    return {
      id: 'DEC-' + String(i + 1).padStart(3, '0'),
      real: false,
      title: d.title,
      title_short: d.title.length > 42 ? d.title.slice(0, 40) + '…' : d.title,
      requested_by_ru: d.from || '',
      age_h: Math.floor(hash(d.title) * 72),
      link: null
    };
  });

  // --- events
  var eventTypes = ['commit', 'kanban_done', 'commit', 'kanban_done', 'pr_merged'];
  var events = (S.events || []).map(function (e, i) {
    var type = eventTypes[i % eventTypes.length];
    var agentObj = null;
    for (var j = 0; j < agents.length; j++) {
      if (agents[j].label === e.agent) { agentObj = agents[j]; break; }
    }
    var nodeRef;
    if (type === 'pr_merged') {
      nodeRef = repos[i % Math.max(1, repos.length)].id;
    } else {
      nodeRef = agentObj ? agentObj.id : agents[i % Math.max(1, agents.length)].id;
    }
    return {
      key: 'ev' + i,
      type: type,
      node_ref: nodeRef,
      label: e.text,
      tms: Date.now() - (e.minutes_ago || 0) * 60000,
      ago: formatAgo(e.minutes_ago || 0)
    };
  });

  // --- client funnel stages
  var clients = (S.clients_stages || []).map(function (s, i) {
    return {
      key: 'stage' + i,
      label: s.name,
      count: s.count != null ? s.count : null,
      note_ru: s.name,
      source_kind: 'CRM',
      source_short: 'CRM'
    };
  });

  // --- synthetic data sources
  var sources = (S.departments || []).slice(0, 5).map(function (d, i) {
    return {
      id: 'src' + i,
      label: d.name,
      ok: true,
      checked_ago: (Math.floor(hash(d.id + 't') * 10) + 1) + ' мин',
      error_ru: null,
      host: null
    };
  });

  window.CC_DATA = {
    generated_at_iso: now.toISOString(),
    generated_label: 'сейчас',
    prs_24h: Math.floor(hash('prs') * 8),
    roles: roles,
    agents: agents,
    repos: repos,
    decisions: decisions,
    events: events,
    clients: clients,
    sources: sources,
    // extra fields used by the app
    _owner:    S.owner   || 'Система',
    _company:  S.company || '',
    _cinema:   S.cinema  || { an: false, acts: [] },
    _credit:   S.credit  || { an: false },
    _knowledge: S.knowledge || []
  };
})();
