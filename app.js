(function () {
  'use strict';
  const APP_VERSION = '3.4.0';
  const C = window.WorkoutCore;
  const $ = selector => document.querySelector(selector);
  const h = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  let data, profileId = 'cory', view = 'workout', gymId = 'la-shepherd', catalogTab = 'exercises', search = '', checklist = false;
  let week = 1, dayId = '', workoutGym = '', draft = null, editTarget = null, importRaw = '', packet = '', packetBrief = {}, transfer = null;
  let waitingWorker, activeSessionId = null;
  const settingsKey = 'family-workout-tracker-settings-v1';
  let settings = {};
  try { settings = JSON.parse(localStorage.getItem(settingsKey) || '{}'); if (!settings || typeof settings !== 'object') settings = {}; } catch { settings = {}; }
  if (['cory', 'via'].includes(settings.defaultProfile)) profileId = settings.defaultProfile;
  const notice = (message, error = false) => { $('#status').textContent = message; $('#status').className = error ? 'error' : ''; };
  function commit(next, message = 'Saved on this device.') {
    localStorage.setItem(C.DATA_KEY, JSON.stringify(next)); data = next; notice(message);
  }
  const update = (mutate, message) => { const next = C.clone(data); mutate(next); commit(next, message); };
  function download(name, value, mime = 'application/json') {
    const blob = new Blob([typeof value === 'string' ? value : JSON.stringify(value, null, 2)], { type: mime });
    const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  async function copy(value) {
    try { await navigator.clipboard.writeText(value); notice('Copied. Paste it into your AI chat.'); }
    catch { notice('Copy is unavailable here. Select and copy the text in the preview.', true); }
  }
  function options(items, selected) { return items.map(([value, label]) => `<option value="${h(value)}" ${value === selected ? 'selected' : ''}>${h(label)}</option>`).join(''); }
  const gyms = selected => options(data.catalog.gyms.map(g => [g.id, g.name]), selected);
  const gymName = id => data.catalog.gyms.find(g => g.id === id)?.name || id;
  const exerciseName = id => data.catalog.exercises.find(e => e.id === id)?.name || id;
  const equipmentName = id => { const e = data.catalog.equipment.find(x => x.id === id); return e ? [e.brand, e.name, e.area].filter(Boolean).join(' · ') : id; };
  const setupName = s => s ? `${exerciseName(s.exerciseId)} — ${equipmentName(s.loadEquipmentId)}` : 'Unknown setup';
  const badge = status => `<span class="badge ${status === 'Available' ? '' : status === 'Unavailable' ? 'bad' : 'warn'}">${h(status)}</span>`;
  const profile = () => data.profiles[profileId];
  const run = () => profile().runs.find(r => r.id === profile().activeRunId);
  const bind = (selector, event, fn) => { const element = $(selector); if (element) element.addEventListener(event, safe(fn)); };
  const safe = fn => async event => { try { await fn(event); } catch (e) { notice(e.message || 'Unable to save. Your stored data has not been replaced.', true); } };
  function navigate(next) { view = next; activeSessionId = null; notice(''); render(); }
  function render() {
    $('#profile').value = profileId;
    document.querySelectorAll('[data-view]').forEach(b => { b.classList.toggle('active', b.dataset.view === view); b.setAttribute('aria-current', b.dataset.view === view ? 'page' : 'false'); });
    ({ workout: renderWorkout, programs: renderPrograms, gyms: renderGyms, ai: renderAI, data: renderData })[view]();
  }
  function workoutHistory(sessions) {
    return sessions.map(s => `<details><summary>Week ${s.week} · ${h(s.day.name)} · ${h(s.date)}</summary>
      <p class="sub">${h(gymName(s.gymId))}</p>
      ${s.sets.map(set => `<div class="list-card"><strong>${h(set.attribution.exerciseName)} · Set ${h(set.setNumber)}</strong>
        <div>${h(set.weight ?? '–')} lb × ${h(set.reps ?? '–')} reps · RIR ${h(set.rir ?? '–')} · ${set.done ? 'Done' : 'Incomplete'}</div>
        <div class="sub">${h(set.attribution.equipmentName)} · ${h(C.CONVENTIONS[set.attribution.convention])}</div>${h(set.notes)}</div>`).join('') || 'No sets recorded.'}</details>`).join('');
  }
  function renderPrograms(closed = ['archive']) {
    const person = profileId === 'cory' ? 'Cory' : 'Via';
    const entries = ['runs', 'templates'].flatMap(kind =>
      [...(kind === 'runs' ? profile().runs : data.templates)].reverse().map(item => ({
        kind, id: item.id, item, archived: !!profile().archive?.[kind].includes(item.id),
        active: kind === 'runs' && item.id === profile().activeRunId,
        blocked: C.deletionBlock(data, profileId, kind, item.id)
      })));
    const archived = entries.filter(e => e.archived);
    const visible = entries.filter(e => !e.archived && !e.active);
    const active = entries.find(e => e.active);
    function card(entry, selecting = false) {
      const {kind, id, item, archived, active, blocked} = entry;
      const index = entries.indexOf(entry), template = kind === 'templates', p = item.program;
      const sessions = template ? [] : profile().sessions.filter(s => s.runId === id);
      const info = template ? `Shared template · ${p.durationWeeks} weeks · ${p.days.map(d => C.DAYS[d.weekday]).join(' · ')}`
        : `Run · Started ${p.startDate} · ${sessions.length} workout${sessions.length === 1 ? '' : 's'}`;
      const title = `<span><strong>${h(p.name)}</strong><span class="sub">${h(info)}</span></span>`;
      if (selecting) return `<label class="check program-row"><input type="checkbox" data-pick="${index}">${title}</label>`;
      const start = `<label>Start date<input type="date" value="${h(p.startDate)}"></label>
        <button data-${template ? 'start' : 'restart'}="${index}">${template ? 'Start for ' + person : 'Start again'}</button>`;
      return `<article class="program-row">
        <div class="program-title">${title}
          <details class="program-menu"><summary aria-label="Manage ${h(p.name)}">⋮</summary>
            <div class="actions">
              ${template ? `<button class="secondary" data-edit="${h(id)}">Edit template</button><button class="secondary" data-export="${h(id)}">Export JSON</button>` : ''}
              <button class="secondary" data-clean="${index}" data-action="${archived ? 'restore' : 'archive'}">${archived ? 'Restore' : 'Archive'}</button>
              ${active ? '' : `<button class="danger" data-clean="${index}" data-action="delete" ${blocked ? 'disabled' : ''}>Delete</button>`}
            </div>${blocked && !active ? `<small>${h(blocked)}</small>` : ''}
          </details>
        </div>
        <div class="actions">${template || archived ? start : `<button data-run="${h(id)}">${active ? 'Continue training' : 'Make active'}</button>`}</div>
        ${sessions.length ? `<details class="history"><summary>View workouts (${sessions.length})</summary></details>` : ''}
      </article>`;
    }
    const icons = {
      active: 'M12 2 4 14h7l-1 8 10-13h-8z',
      runs: 'M4 5h3v14H4zM17 5h3v14h-3zM7 12h10M1 10v4M23 10v4',
      templates: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
      archive: 'M3 4h18v4H3zM5 8v12h14V8M10 12h4'
    };
    function heading(kind, label, count) {
      return `<span class="group-heading"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[kind]}"/></svg>
        ${label}${count === undefined ? '' : ` <span class="group-count">(${count})</span>`}</span>`;
    }
    function group(kind, hidden = false) {
      const items = (hidden ? archived : visible).filter(e => e.kind === kind);
      const id = (hidden ? 'archived-' : '') + kind;
      const runs = kind === 'runs';
      const label = (hidden ? 'Archived ' : '') + (runs ? 'Program Runs' : 'Program Templates');
      const hint = runs
        ? (hidden ? 'Your workouts are saved. Restore a run to resume it.' : `${person}’s previous programs. Open a run’s workouts to see logged sets.`)
        : (hidden ? `Hidden for ${person} only. Deleting a template affects both profiles.` : 'Reusable plans shared on this device. Starting a template creates a personal run.');
      const action = hidden ? 'restore' : 'archive';
      return `<details id="${id}" class="program-group ${kind} ${hidden ? '' : 'panel'}" ${closed.includes(id) ? '' : 'open'}>
        <summary>${heading(kind, label, items.length)}</summary>
        <div class="group-intro"><span class="sub">${hint}</span>
        ${items.length ? `<button class="secondary" data-manage aria-label="Manage ${label}">Manage</button>` : ''}</div>
        ${items.length ? `<div class="bulk" hidden>
          <strong aria-live="polite"></strong>
          <div class="actions"><button data-bulk="${action}">${hidden ? 'Restore' : 'Archive'}</button>
          <button class="danger" data-bulk="delete">Delete</button><button class="secondary" data-finish>Done</button></div>
          <small></small></div>
          <div class="choices" hidden>${items.map(e => card(e, true)).join('')}</div>
          <div class="cards">${items.map(e => card(e)).join('')}</div>` : `<p class="sub compact">No ${label.toLowerCase()} yet.</p>`}
      </details>`;
    }
    $('#content').innerHTML = `<div class="row between"><h2>Programs</h2><button id="newProgram">Import from AI</button></div>
      ${entries.length ? `<section class="panel current-program">
        <h3>${heading('active', 'Active Program')}</h3>
        <p class="sub compact">${active ? `${person} is training with this run.` : `No active program for ${person}. Start a template or make a previous run active.`}</p>
        ${active ? card(active) : ''}</section>
        ${group('runs')}${group('templates')}
        <details class="panel program-archive" id="archive" ${closed.includes('archive') ? '' : 'open'}>
          <summary>${heading('archive', 'Archived', archived.length)}</summary>
          ${group('runs', true)}${group('templates', true)}
        </details>` : ''}
      ${!data.templates.length ? '<div class="hero empty"><p class="eyebrow">A FRESH START</p><h2>Your next program starts with a conversation.</h2><p class="sub">Give your AI chat the equipment you actually have. Bring the finished program back here to review and train.</p><button id="planNow">Plan with AI</button></div>' : ''}

      <section class="panel"><h3>${editTarget ? 'Edit program' : 'Import program'}</h3><p class="sub">Choose the JSON file saved on your phone, or paste the AI’s JSON below. Nothing is saved until you review it.</p><label>Program JSON file<input id="programFile" type="file" accept=".json,application/json,text/plain"></label><label>Or paste JSON<textarea class="mono" id="programJSON" spellcheck="false">${h(importRaw)}</textarea></label><div class="actions"><button id="reviewProgram">Review program</button><button class="secondary" id="cancelEdit">Clear editor</button></div><div id="programReview"></div></section>`;
    bind('#newProgram', 'click', () => { draft = null; editTarget = null; importRaw = ''; renderPrograms(); $('#programJSON').focus(); });
    bind('#planNow', 'click', () => navigate('ai'));
    bind('#programFile', 'change', async e => { const file = e.target.files[0]; if (file) { if (file.size > 5e6) throw new Error('Program file is too large (maximum 5 MB).'); importRaw = await file.text(); editTarget = null; $('#programJSON').value = importRaw; reviewRaw(); } });
    bind('#programJSON', 'input', e => { importRaw = e.target.value; draft = null; $('#programReview').replaceChildren(); });
    bind('#reviewProgram', 'click', reviewRaw);
    bind('#cancelEdit', 'click', () => { draft = null; importRaw = ''; editTarget = null; renderPrograms(); });
    document.querySelectorAll('.history').forEach(el => el.addEventListener('toggle', () => {
      if (el.open && !el.querySelector('details')) {
        const id = entries[el.closest('article').querySelector('[data-clean]').dataset.clean].id;
        el.insertAdjacentHTML('beforeend', workoutHistory(profile().sessions.filter(s => s.runId === id)));
      }
    }));
    function confirmHistoryDeletion(items, impact) {
      const dialog = document.createElement('dialog');
      dialog.className = 'delete-history';
      dialog.setAttribute('aria-labelledby', 'deleteTitle');
      const count = (n, label) => `${n} ${label}${n === 1 ? '' : 's'}`;
      dialog.innerHTML = `<form method="dialog">
        <p class="eyebrow">${person.toUpperCase()} · PROGRAM HISTORY</p>
        <h2 id="deleteTitle">Permanently delete ${count(items.length, 'program run')}?</h2>
        <ul>${items.map(({item}) => `<li><strong>${h(item.program.name)}</strong> · ${h(item.program.startDate)}</li>`).join('')}</ul>
        <div class="loss"><strong>${count(impact.workouts, 'workout')}</strong><br>
          ${count(impact.exercises, 'distinct exercise')} · ${count(impact.sets, 'recorded set')}</div>
        <p>These workouts will be removed from performance comparisons and future AI planning. Shared templates will stay saved.</p>
        <p><strong>This cannot be undone.</strong> Archive instead to keep the history.</p>
        ${impact.requiresTyping ? '<label>Type DELETE to confirm<input autocomplete="off" autocapitalize="characters" spellcheck="false" required pattern="DELETE"></label>' : ''}
        <div class="actions"><button type="button" class="secondary" autofocus>Cancel</button>
          <button class="danger" value="delete" ${impact.requiresTyping ? 'disabled' : ''}>Delete permanently</button></div>
      </form>`;
      document.body.append(dialog);
      const input = dialog.querySelector('input');
      if (input) input.oninput = () => { dialog.querySelector('.danger').disabled = input.value !== 'DELETE'; };
      dialog.querySelector('.secondary').onclick = () => dialog.close();
      return new Promise(resolve => {
        dialog.onclose = () => {
          dialog.remove();
          resolve(dialog.returnValue === 'delete' ? (input ? input.value : true) : false);
        };
        dialog.showModal();
      });
    }
    async function clean(items, action) {
      const names = items.map(e => e.item.program.name).slice(0, 4).join(', ') + (items.length > 4 ? '…' : '');
      let confirmation;
      if (action === 'delete') {
        const impact = C.deletionImpact(profile(), items);
        const shared = items.some(e => e.kind === 'templates') ? ' Shared templates will disappear for both Cory and Via on this device.' : '';
        confirmation = impact.workouts ? await confirmHistoryDeletion(items, impact)
          : confirm(`Permanently delete ${items.length} selected (${names})?${shared} This cannot be undone.`);
        if (!confirmation) return;
        if (JSON.stringify(JSON.parse(localStorage.getItem(C.DATA_KEY))) !== JSON.stringify(data)) {
          throw new Error('Saved data changed. Reload the app and review the selection again.');
        }
      }
      if (action === 'archive' && items.some(e => e.active) &&
          !confirm(`Archive ${names}? ${person} will have no active program. All workouts will be kept.`)) return;
      update(n => C.managePrograms(n, profileId, items, action, confirmation),
        `${{archive:'Archived', restore:'Restored', delete:'Deleted'}[action]} ${items.length} for ${person}.`);
      if (action === 'delete') { packet = ''; activeSessionId = null; }
      if (action === 'delete' && items.some(e => e.id === (e.kind === 'runs' ? editTarget?.runId : editTarget?.templateId))) {
        draft = null; editTarget = null; importRaw = '';
      }
      renderPrograms([...document.querySelectorAll('.program-group:not([open]), #archive:not([open])')].map(el => el.id));
    }
    document.querySelectorAll('[data-clean]').forEach(b => b.onclick = safe(() => clean([entries[b.dataset.clean]], b.dataset.action)));
    document.querySelectorAll('[data-manage]').forEach(button => {
      const section = button.closest('.program-group');
      const find = selector => section.querySelector(selector);
      const boxes = [...section.querySelectorAll('[data-pick]')];
      const selected = () => boxes.filter(box => box.checked).map(box => entries[box.dataset.pick]);
      function refreshSelection() {
        const items = selected(), reason = items.find(e => e.blocked)?.blocked;
        find('.bulk strong').textContent = `${items.length} ${section.classList.contains('runs') ? 'runs' : 'templates'} selected`;
        find('[data-bulk]').disabled = !items.length;
        find('[data-bulk=delete]').disabled = !items.length || !!reason;
        find('.bulk small').textContent = reason || (items.some(e => e.kind === 'templates') ? 'Deleting shared templates affects both profiles.' : '');
      }
      function toggleManagement(enabled) {
        button.hidden = find('.cards').hidden = enabled;
        find('.bulk').hidden = find('.choices').hidden = !enabled;
        boxes.forEach(box => box.checked = false);
        refreshSelection();
        (enabled ? find('[data-finish]') : button).focus();
      }
      button.onclick = () => {
        document.querySelector('.bulk:not([hidden]) [data-finish]')?.click();
        toggleManagement(true);
      };
      find('[data-finish]').onclick = () => toggleManagement(false);
      boxes.forEach(box => box.onchange = refreshSelection);
      section.querySelectorAll('[data-bulk]').forEach(b => b.onclick = safe(() => clean(selected(), b.dataset.bulk)));
    });
    document.querySelectorAll('[data-start],[data-restart]').forEach(b => b.addEventListener('click', safe(() => {
      const entry = entries[b.dataset.start ?? b.dataset.restart];
      const t = entry.kind === 'templates' ? entry.item : { id: entry.item.templateId, program: entry.item.program };
      const validation = C.validateProgram(t.program, data.catalog);
      if (validation.errors.length) throw new Error(`Resolve this template first: ${validation.errors[0]}`);
      const r = C.makeRun(t, b.closest('.actions').querySelector('input').value);
      update(n => { n.profiles[profileId].runs.push(r); n.profiles[profileId].activeRunId = r.id; }, 'New program run started. Previous runs remain saved.');
      week = 1; dayId = ''; workoutGym = ''; view = 'workout'; render();
    })));
    document.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', safe(() => {
      const t = data.templates.find(x => x.id === b.dataset.edit); editTarget = { templateId: t.id }; draft = C.clone(t.program); importRaw = JSON.stringify(draft, null, 2); renderPrograms(); $('#programReview').scrollIntoView({ behavior: 'smooth' });
    })));
    document.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => download('workout-program.json', data.templates.find(t => t.id === b.dataset.export).program)));
    document.querySelectorAll('[data-run]').forEach(b => b.addEventListener('click', safe(() => { update(n => { n.profiles[profileId].activeRunId = b.dataset.run; }); week = 1; dayId = ''; workoutGym = ''; navigate('workout'); })));
    if (draft) renderProgramReview();
  }
  function reviewRaw() {
    importRaw = $('#programJSON').value;
    try { draft = C.parseProgramJSON(importRaw); renderProgramReview(); }
    catch (e) { draft = null; $('#programReview').innerHTML = `<p class="error">Invalid JSON: ${h(e.message)}</p>`; }
  }
  function renderProgramReview() {
    const result = C.validateProgram(draft, data.catalog);
    // Keep form controls available for correctable value/range errors.
    const structurallyValid = !C.schemaErrors(draft,C.PROGRAM_SCHEMA).some(e => /: required|expected object|expected array|expected string|expected boolean/.test(e));
    $('#programReview').innerHTML = `<div class="callout">Review for ${h(profileId)}. ${editTarget?.runId ? 'Changes apply to future workouts in this run. Started workouts retain their snapshots.' : editTarget ? 'Changes apply to this template only. Existing runs remain unchanged.' : 'Saving creates a new template; existing programs remain saved.'}</div>
      ${result.errors.length ? `<h3 class="error">Resolve ${result.errors.length} issue(s)</h3><pre class="error">${h(result.errors.join('\n'))}</pre><button class="secondary" id="copyErrors">Copy correction request</button>` : '<p class="success">Program structure, weekly coverage, and gym setups check out.</p>'}
      ${result.warnings.map(w => `<p class="callout">${h(w)}</p>`).join('')}
      ${structurallyValid ? `<div class="fields"><label>Program name<input data-program-field="name" value="${h(draft.name)}"></label><label>Start date<input type="date" data-program-field="startDate" value="${h(draft.startDate)}"></label></div><label>Program notes<textarea data-program-field="notes">${h(draft.notes)}</textarea></label>
      <div class="scroll"><table><thead><tr><th>Week</th><th>Total sets</th><th>Change</th><th>Deload</th><th>Week guidance</th></tr></thead><tbody>${[...draft.weeks].sort((a,b) => a.week-b.week).map(w => { const total = totalSets(draft, w.week), last = w.week > 1 ? totalSets(draft, w.week - 1) : total; return `<tr><td>${w.week}</td><td>${total}</td><td>${w.week === 1 ? '—' : `${total-last >= 0 ? '+' : ''}${total-last}`}</td><td><input aria-label="Week ${w.week} deload" type="checkbox" data-deload="${w.week}" ${w.deload ? 'checked' : ''}></td><td><input aria-label="Week ${w.week} guidance" data-week-notes="${w.week}" value="${h(w.notes)}"></td></tr>`; }).join('')}</tbody></table></div>
      ${draft.days.map((day, di) => `<details open><summary>${h(day.name)} · ${h(C.DAYS[day.weekday])}</summary><div class="fields"><label>Day name<input data-day-name="${di}" value="${h(day.name)}"></label><label>Weekday<select data-day-weekday="${di}">${options(C.DAYS.map((n,i) => [i,n]), day.weekday)}</select></label><label>Default gym<select data-default-gym="${di}">${options(day.gymIds.map(g => [g,gymName(g)]), day.defaultGymId)}</select></label></div><div class="row">${data.catalog.gyms.map(g => `<label class="check"><input type="checkbox" data-allowed-gym="${di}" value="${h(g.id)}" ${day.gymIds.includes(g.id) ? 'checked' : ''}>${h(g.name)}</label>`).join('')}</div>
      ${day.slots.map((slot, si) => `<div class="slot"><h3>Exercise ${si+1} <small>${h(slot.id)}</small></h3>${slot.variants.map((v, vi) => `<label>${h(gymName(v.gymId))} exercise & equipment<select data-variant="${di}|${si}|${vi}">${options([['choose-setup','Choose an exercise and equipment…'],...data.catalog.setups.filter(s => s.gymId === v.gymId).map(s => [s.id, `${setupName(s)}${C.availability(data.catalog,s).status !== 'Available' ? ' [verify/unavailable]' : ''}`])], v.setupId)}</select></label>`).join('')}
      <div class="scroll"><table><thead><tr><th>Week</th><th>Sets</th><th>Min reps</th><th>Max reps</th><th>Rest sec</th><th>RIR</th><th>Notes</th></tr></thead><tbody>${slot.prescriptions.map((p, pi) => `<tr><td>${p.week}</td>${['sets','repMin','repMax','restSeconds','rir','notes'].map(field => `<td><input aria-label="${h(slot.id)} week ${p.week} ${field}" data-prescription="${di}|${si}|${pi}|${field}" type="${field === 'notes' ? 'text' : 'number'}" ${field === 'notes' ? '' : 'min="0" step="any"'} value="${h(p[field])}"></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('')}</details>`).join('')}` : '<p class="sub">Fix the indicated fields in the JSON above, then review again. Unknown IDs can be resolved in the gym catalog or by asking your AI for a correction.</p>'}
      <div class="actions"><button id="saveProgram" ${result.errors.length ? 'disabled' : ''}>${editTarget ? 'Save changes' : 'Save new program'}</button></div>`;
    const sync = () => { importRaw = JSON.stringify(draft, null, 2); $('#programJSON').value = importRaw; renderProgramReview(); };
    const on = (selector, fn) => document.querySelectorAll(selector).forEach(e => e.addEventListener('change', safe(() => { fn(e); sync(); })));
    on('[data-program-field]', e => { draft[e.dataset.programField] = e.value; });
    on('[data-deload]', e => { draft.weeks.find(w => w.week === +e.dataset.deload).deload = e.checked; });
    on('[data-week-notes]', e => { draft.weeks.find(w => w.week === +e.dataset.weekNotes).notes = e.value; });
    on('[data-day-name]', e => { draft.days[+e.dataset.dayName].name = e.value; });
    on('[data-day-weekday]', e => { draft.days[+e.dataset.dayWeekday].weekday = +e.value; });
    on('[data-default-gym]', e => { draft.days[+e.dataset.defaultGym].defaultGymId = e.value; });
    on('[data-allowed-gym]', e => {
      const day = draft.days[+e.dataset.allowedGym];
      if (!e.checked) {
        if (day.gymIds.length === 1) { e.checked=true; throw new Error('Keep at least one gym.'); }
        day.gymIds = day.gymIds.filter(g => g !== e.value); day.slots.forEach(s => { s.variants = s.variants.filter(v => v.gymId !== e.value); });
        if (day.defaultGymId === e.value) day.defaultGymId = day.gymIds[0];
      } else { day.gymIds.push(e.value); day.slots.forEach(s => s.variants.push({ gymId: e.value, exerciseId: 'choose-exercise', setupId: 'choose-setup' })); }
    });
    on('[data-variant]', e => { const [di,si,vi] = e.dataset.variant.split('|').map(Number), s = data.catalog.setups.find(s => s.id === e.value); Object.assign(draft.days[di].slots[si].variants[vi], { setupId: s?.id||'choose-setup', exerciseId: s?.exerciseId||'choose-exercise' }); });
    on('[data-prescription]', e => { const [di,si,pi,field] = e.dataset.prescription.split('|'); draft.days[di].slots[si].prescriptions[pi][field] = field === 'notes' ? e.value : e.value === '' ? null : Number(e.value); });
    bind('#copyErrors', 'click', () => copy(`Please correct my program JSON using the original schema and catalog. Return the complete corrected JSON.\n${result.errors.join('\n')}\n\nCurrent program:\n${JSON.stringify(draft,null,2)}`));
    bind('#saveProgram', 'click', () => {
      const check = C.validateProgram(draft, data.catalog); if (check.errors.length) throw new Error(check.errors[0]);
      update(n => {
        if (editTarget?.runId) n.profiles[profileId].runs.find(r => r.id === editTarget.runId).program = C.clone(draft);
        else if (editTarget?.templateId) n.templates.find(t => t.id === editTarget.templateId).program = C.clone(draft);
        else n.templates.push({ id: C.id('template'), createdAt: new Date().toISOString(), program: C.clone(draft) });
      }, 'Program saved. Earlier programs and workouts remain available.');
      draft = null; editTarget = null; importRaw = ''; renderPrograms(); window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  function totalSets(program, w) { return program.days.reduce((sum,d) => sum + d.slots.reduce((n,s) => n + (s.prescriptions.find(p => p.week === w)?.sets || 0),0),0); }
  function renderAI() {
    $('#content').innerHTML = `<section class="hero"><p class="eyebrow">CONVERSATION → PROGRAM → PROGRESS</p><h2>Plan with your AI</h2><p class="sub">Take your real equipment and preferences into a conversation. Bring back a program that fits your gyms.</p></section>
      <section class="panel"><ol class="instruction-list"><li>Fill in your brief and preview the planning packet.</li><li>Download or copy the packet into your AI chat. Discuss the weekly volume build, deload, and gym alternatives.</li><li>Ask for the final program as a JSON file or code block.</li><li>On this phone, open Programs → Import, choose the file or paste JSON, review, and save.</li></ol></section>
      <form id="brief" class="panel"><h3>Your planning brief</h3><label>Goals<textarea name="goals" required placeholder="What would you like this program to achieve?">${h(packetBrief.goals || '')}</textarea></label><label>Experience, constraints, and preferences<textarea name="constraints" placeholder="Training experience, session length, movements to avoid, preferred volume build…">${h(packetBrief.constraints || '')}</textarea></label><div class="fields"><label>Program weeks<input name="weeks" type="number" min="1" max="52" required value="${h(packetBrief.weeks || 6)}"></label><label>Desired start date<input name="startDate" type="date" required value="${h(packetBrief.startDate || new Date().toISOString().slice(0,10))}"></label></div><p class="sub">Select training weekdays and a default gym. Check alternatives you want planned for that day.</p>${C.DAYS.map((d,i) => `<div class="list-card"><label class="check"><input name="day-${i}" type="checkbox" ${packetBrief.days?.some(d => d.weekday === i) ? 'checked' : ''}>${d}</label><div class="fields"><label>Default gym<select name="gym-${i}">${gyms(packetBrief.days?.find(d => d.weekday === i)?.defaultGymId || 'la-shepherd')}</select></label><div>${data.catalog.gyms.map(g => `<label class="check"><input name="alt-${i}" type="checkbox" value="${h(g.id)}" ${packetBrief.days?.find(d => d.weekday === i)?.gymIds.includes(g.id) ? 'checked' : ''}>${h(g.name)} alternative</label>`).join('')}</div></div></div>`).join('')}
      <label class="check"><input id="includeHistory" type="checkbox">Include ${h(profileId)}’s recent machine-specific performance</label><details><summary>Preview optional history summary</summary><pre>${h(JSON.stringify(C.historySummary(profile()),null,2))}</pre></details><div class="actions"><button type="submit">Preview planning packet</button></div></form>
      <section id="packetPanel" class="panel ${packet ? '' : 'hidden'}"><h3>Review what you’ll share</h3><p class="sub">Only this packet is shared when you copy or download it. History is included only when selected above.</p><textarea id="packetText" class="mono" readonly aria-label="Planning packet">${h(packet)}</textarea><div class="actions"><button id="downloadPacket">Download packet (.txt)</button><button class="secondary" id="copyPacket">Copy packet</button><button class="secondary" id="goImport">Import finished program</button></div></section>`;
    bind('#brief','submit',e => {
      e.preventDefault(); const f = new FormData(e.target);
      const days = C.DAYS.flatMap((name,weekday) => f.has(`day-${weekday}`) ? [{ weekday, name, defaultGymId: f.get(`gym-${weekday}`), gymIds: [...new Set([f.get(`gym-${weekday}`),...f.getAll(`alt-${weekday}`)])] }] : []);
      if (!days.length) throw new Error('Select at least one training weekday.');
      packetBrief = { goals: f.get('goals'), constraints: f.get('constraints'), weeks: +f.get('weeks'), startDate: f.get('startDate'), days };
      packet = C.planningPacket(data,profileId,packetBrief,$('#includeHistory').checked); $('#packetPanel').classList.remove('hidden'); $('#packetText').value = packet; $('#packetPanel').scrollIntoView({behavior:'smooth'});
    });
    bind('#downloadPacket','click',() => download(`${profileId}-planning-packet.txt`,packet,'text/plain'));
    bind('#copyPacket','click',() => copy(packet)); bind('#goImport','click',() => navigate('programs'));
  }
  function renderGyms() {
    const catalog = data.catalog;
    const equipment = catalog.equipment.filter(e => e.gymId === gymId);
    const issues = equipment.filter(e => !e.verified || (!e.brand && !['none','fixed'].includes(e.loading)) || (!e.range && e.loading !== 'none'));
    $('#content').innerHTML = `<div class="row between"><div><p class="eyebrow">KNOW YOUR OPTIONS</p><h2>Gym catalog</h2></div><label>Gym<select id="catalogGym">${gyms(gymId)}</select></label></div><div class="fields"><div class="panel"><div class="metric">${equipment.filter(e => !e.retired).length}</div><span class="sub">equipment entries</span></div><div class="panel"><div class="metric">${new Set(catalog.setups.filter(s => s.gymId === gymId && C.availability(catalog,s).status === 'Available').map(s => s.exerciseId)).size}</div><span class="sub">available exercises</span></div><div class="panel"><div class="metric">${issues.length}</div><span class="sub">entries with details to verify</span></div></div>
      <div class="row"><button id="exerciseTab" class="${catalogTab === 'exercises' ? '' : 'secondary'}">Available exercises</button><button id="equipmentTab" class="${catalogTab === 'equipment' ? '' : 'secondary'}">Equipment</button></div><div class="fields"><label>Search<input id="catalogSearch" type="search" value="${h(search)}" placeholder="Leg extension, Matrix, cables…"></label><label class="check"><input id="checklist" type="checkbox" ${checklist ? 'checked' : ''}>Verification checklist</label></div><div id="catalogList"></div>
      <details class="panel"><summary>Add equipment</summary><form id="addEquipment"><div class="fields"><label>Name<input name="name" required></label><label>Brand (optional)<input name="brand"></label><label>Area / nickname<input name="area" value="Main floor"></label><label>Loading type<select name="loading">${options(['pin','plate','fixed','assisted','bodyweight','none','unknown'].map(x => [x,x]),'unknown')}</select></label><label>Capabilities (comma separated)<input name="capabilities" value="machine" required></label></div><button>Add equipment to this gym</button></form></details>
      <details class="panel"><summary>Add an exercise or equipment setup</summary><form id="addExercise"><div class="fields"><label>New exercise name<input name="name" required></label><label>Muscle group<input name="group" required placeholder="Back"></label></div><button>Add exercise</button></form><hr><form id="addSetup"><label>Exercise<select name="exerciseId">${options(catalog.exercises.map(e => [e.id,e.name]),catalog.exercises[0]?.id)}</select></label><p class="sub">Select every required component and the capability it must provide. For two-pulley exercises, use a station with the dual-pulley capability.</p><div class="scroll"><table><thead><tr><th>Required</th><th>Equipment</th><th>Capability</th></tr></thead><tbody>${equipment.filter(e => !e.retired).map(e => `<tr><td><input type="checkbox" name="required" value="${h(e.id)}" aria-label="Require ${h(e.name)}"></td><td>${h(equipmentName(e.id))}</td><td><select name="cap-${h(e.id)}" aria-label="Capability for ${h(e.name)}">${options(e.capabilities.map(c => [c,c]),e.capabilities[0])}</select></td></tr>`).join('')}</tbody></table></div><div class="fields"><label>Equipment whose load is recorded<select name="loadEquipmentId">${options(equipment.filter(e => !e.retired).map(e => [e.id,equipmentName(e.id)]),equipment[0]?.id)}</select></label><label>Weight meaning<select name="convention">${options(Object.entries(C.CONVENTIONS),'stack')}</select></label></div><label>Setup notes<textarea name="notes"></textarea></label><label class="check"><input name="verified" type="checkbox">I have verified this combination is usable at this gym</label><button>Add setup</button></form></details>
      <details class="panel"><summary>Advanced catalog editor</summary><p class="sub">Edit capabilities, existing setup requirements, conventions, and gym names. Keep permanent IDs stable. Retire equipment instead of deleting referenced entries.</p><textarea id="catalogJSON" class="mono" aria-label="Catalog JSON">${h(JSON.stringify(catalog,null,2))}</textarea><button id="saveCatalog">Validate and save catalog</button></details>`;
    renderCatalogList();
    bind('#catalogGym','change',e => { gymId=e.target.value; renderGyms(); });
    bind('#catalogSearch','input',e => { search=e.target.value; renderCatalogList(); });
    bind('#checklist','change',e => { checklist=e.target.checked; renderCatalogList(); });
    bind('#exerciseTab','click',() => { catalogTab='exercises'; renderGyms(); }); bind('#equipmentTab','click',() => { catalogTab='equipment'; renderGyms(); });
    bind('#addEquipment','submit',e => { e.preventDefault(); const f=new FormData(e.target);const next=C.clone(data);next.catalog.equipment.push({id:C.id('equipment'),gymId,name:f.get('name').trim(),brand:f.get('brand').trim(),area:f.get('area'),loading:f.get('loading'),capabilities:f.get('capabilities').split(',').map(x=>x.trim()).filter(Boolean),verified:false,retired:false,notes:'Added locally; verify capabilities.',source:'User entry',range:'',increment:''});const errors=C.validateCatalog(next.catalog);if(errors.length)throw new Error(errors[0]);commit(next);renderGyms(); });
    bind('#addExercise','submit',e => { e.preventDefault(); const f=new FormData(e.target);if(!f.get('name').trim()||!f.get('group').trim())throw new Error('Name and muscle group are required.');update(n => n.catalog.exercises.push({id:C.id('exercise'),name:f.get('name').trim(),group:f.get('group').trim()})); renderGyms(); });
    bind('#addSetup','submit',e => { e.preventDefault(); const f=new FormData(e.target), requirements=f.getAll('required').map(equipmentId=>({equipmentId,capability:f.get(`cap-${equipmentId}`)}));
      const s={id:C.id('setup'),gymId,exerciseId:f.get('exerciseId'),requirements,loadEquipmentId:f.get('loadEquipmentId'),convention:f.get('convention'),verified:f.has('verified'),notes:f.get('notes')};
      const next=C.clone(data);next.catalog.setups.push(s);const errors=C.validateCatalog(next.catalog);if(errors.length)throw new Error(errors[0]);commit(next);renderGyms();
    });
    bind('#saveCatalog','click',() => { const next=C.clone(data);next.catalog=C.parseProgramJSON($('#catalogJSON').value);const errors=C.validateData(next);if(errors.length)throw new Error(errors[0]);localStorage.setItem(C.ROLLBACK_KEY,JSON.stringify(data));commit(next,'Catalog saved. Undo is available in Data.');renderGyms(); });
  }
  function renderCatalogList() {
    const c=data.catalog, needle=search.toLowerCase();
    if(catalogTab==='equipment') {
      const entries=c.equipment.filter(e=>e.gymId===gymId && `${equipmentName(e.id)} ${e.notes}`.toLowerCase().includes(needle) && (!checklist || !e.verified || (!e.brand && !['none','fixed'].includes(e.loading)) || (!e.range && e.loading!=='none')));
      $('#catalogList').innerHTML=`<section class="panel">${entries.length?entries.map(e=>`<details><summary>${h(equipmentName(e.id))} ${badge(e.retired?'Unavailable':e.verified?'Available':'Needs verification')}</summary><form data-equipment="${h(e.id)}"><p class="sub">${h(e.id)}</p><div class="fields">${['name','brand','area','range','increment','notes'].map(k=>`<label>${h(k)}<input name="${k}" value="${h(e[k])}"></label>`).join('')}<label>Loading type<select name="loading">${options(['pin','plate','fixed','assisted','bodyweight','none','unknown'].map(x=>[x,x]),e.loading)}</select></label></div><label class="check"><input name="verified" type="checkbox" ${e.verified?'checked':''}>Availability and capabilities verified</label><label class="check"><input name="retired" type="checkbox" ${e.retired?'checked':''}>Retired / no longer available</label><p class="sub">Capabilities: ${h(e.capabilities.join(', '))}<br>Original note: ${h(e.source)}</p><button>Save equipment</button></form></details>`).join(''):'<p class="sub">No matching equipment.</p>'}</section>`;
      document.querySelectorAll('[data-equipment]').forEach(form=>form.addEventListener('submit',safe(e=>{e.preventDefault();const f=new FormData(form);if(!f.get('name').trim())throw new Error('Equipment name is required.');update(n=>{const item=n.catalog.equipment.find(x=>x.id===form.dataset.equipment);['name','brand','area','range','increment','notes','loading'].forEach(k=>item[k]=f.get(k));item.verified=f.has('verified');item.retired=f.has('retired');});renderGyms();})));
    } else {
      const entries=c.exercises.map(e=>({e,setups:c.setups.filter(s=>s.gymId===gymId && s.exerciseId===e.id)})).filter(({e,setups})=>setups.length && `${e.name} ${e.group} ${setups.map(setupName).join(' ')}`.toLowerCase().includes(needle) && (!checklist||setups.some(s=>C.availability(c,s).status!=='Available')));
      $('#catalogList').innerHTML=`<section class="panel">${entries.map(({e,setups})=>`<details><summary>${h(e.name)} <small>${h(e.group)} · ${setups.length} setup(s)</small> ${badge(setups.some(s=>C.availability(c,s).status==='Available')?'Available':setups.some(s=>C.availability(c,s).status==='Needs verification')?'Needs verification':'Unavailable')}</summary>${setups.map(s=>{const a=C.availability(c,s);return `<div class="list-card"><strong>${h(equipmentName(s.loadEquipmentId))}</strong> ${badge(a.status)}<p class="sub">Requires: ${s.requirements.map(r=>h(equipmentName(r.equipmentId))+' ['+h(r.capability)+']').join(' + ')}</p><p class="sub">${h(C.CONVENTIONS[s.convention])} · ${h(s.notes)}</p>${a.reasons.length?`<p class="error">${h(a.reasons.join('; '))}</p>`:''}<details><summary>Edit setup</summary><form data-setup="${h(s.id)}"><label>Weight meaning<select name="convention">${options(Object.entries(C.CONVENTIONS),s.convention)}</select></label><label>Setup notes<input name="notes" value="${h(s.notes)}"></label><label class="check"><input type="checkbox" name="verified" ${s.verified?'checked':''}>Setup verified</label><button>Save setup</button></form><p class="sub">Use the advanced catalog editor to change required components.</p></details></div>`;}).join('')}</details>`).join('')||'<p class="sub">No matching exercises. Add and verify equipment setups to expand the library.</p>'}</section>`;
      document.querySelectorAll('[data-setup]').forEach(form=>form.addEventListener('submit',safe(e=>{e.preventDefault();const f=new FormData(form);update(n=>{const s=n.catalog.setups.find(s=>s.id===form.dataset.setup);s.convention=f.get('convention');s.notes=f.get('notes');s.verified=f.has('verified');});renderGyms();})));
    }
  }
  function renderWorkout() {
    const r=run();
    if(!r){$('#content').innerHTML='<section class="hero empty"><p class="eyebrow">READY WHEN YOU ARE</p><h2>Let’s build your next chapter.</h2><p class="sub">Your gym catalog is ready. Create a program with your AI, import it, and start your first workout.</p><div class="actions"><button id="workoutPlan">Plan with AI</button><button class="secondary" id="workoutPrograms">Browse programs</button></div></section>';bind('#workoutPlan','click',()=>navigate('ai'));bind('#workoutPrograms','click',()=>navigate('programs'));return;}
    let session=activeSessionId?profile().sessions.find(s=>s.id===activeSessionId):null;
    if(session){week=session.week;dayId=session.dayId;}
    if(!session)week=Math.min(Math.max(1,week),r.program.durationWeeks);
    let day=session?.day||r.program.days.find(d=>d.id===dayId)||r.program.days[0];dayId=day.id;
    session=session||profile().sessions.find(s=>s.runId===r.id && s.week===week && s.dayId===dayId);
    if(session)day=session.day;
    workoutGym=session?.gymId||(day.gymIds.includes(workoutGym)?workoutGym:day.defaultGymId);
    const wi=session?.weekInfo||r.program.weeks.find(w=>w.week===week),count=day.slots.reduce((n,s)=>n+s.prescriptions.find(p=>p.week===week).sets,0),done=session?.sets.filter(s=>s.done).length||0;
    $('#content').innerHTML=`<div class="row between"><div><p class="eyebrow">${h(profileId.toUpperCase())}’S TRAINING</p><h2>${h(r.program.name)}</h2></div><button class="secondary" id="editRun">Edit future workouts</button></div><div class="week-buttons">${r.program.weeks.map(w=>`<button class="${w.week===week?'':'secondary'}" data-week="${w.week}">W${w.week}${w.deload?' · Deload':''}</button>`).join('')}</div><section class="panel"><div class="fields"><label>Training day<select id="workoutDay">${options(r.program.days.map(d=>[d.id,`${C.DAYS[d.weekday]} · ${d.name}`]),dayId)}</select></label><label>Actual gym<select id="workoutGym">${options(day.gymIds.map(g=>[g,gymName(g)]),workoutGym)}</select></label></div><div class="row between"><h3>${h(day.name)}</h3><span class="badge">${wi.deload?'Deload':'Training'} · Week ${week}</span></div><p class="sub">${h(wi.notes)} ${h(r.program.notes)}</p><p class="sub">Scheduled ${h(session?.date||C.scheduledDate(r.program.startDate,week,day.weekday))} · Program weeks begin on the start-date weekday.</p><div id="completion">${done}/${count} sets complete</div><progress id="completionBar" value="${done}" max="${count}"></progress>${session?'<p class="sub">This workout’s prescription is saved. Changing equipment affects new sets only.</p>':'<button id="startWorkout">Start workout</button>'}</section><div id="workoutExercises"></div>
      <details class="panel"><summary>Previous workouts in this run</summary>${profile().sessions.filter(s=>s.runId===r.id).map(s=>`<div class="list-card row between"><span>${h(s.date)} · ${h(s.day.name)} · W${s.week}</span><button class="secondary" data-session="${h(s.id)}">View / edit log</button></div>`).join('')||'<p class="sub">No workouts started yet.</p>'}</details>`;
    document.querySelectorAll('[data-week]').forEach(b=>b.addEventListener('click',()=>{week=+b.dataset.week;activeSessionId=null;workoutGym='';renderWorkout();}));
    bind('#workoutDay','change',e=>{dayId=e.target.value;activeSessionId=null;workoutGym='';renderWorkout();});
    bind('#workoutGym','change',e=>{workoutGym=e.target.value;if(session)update(n=>{n.profiles[profileId].sessions.find(s=>s.id===session.id).gymId=workoutGym;});renderWorkout();});
    bind('#startWorkout','click',()=>{
      for(const slot of day.slots){const v=slot.variants.find(v=>v.gymId===workoutGym),a=C.availability(data.catalog,data.catalog.setups.find(s=>s.id===v?.setupId));if(a.status!=='Available')throw new Error(`Resolve ${slot.id} before starting: ${a.reasons.join('; ')}`);}
      const s=C.makeSession(r,profileId,week,dayId,workoutGym);update(n=>n.profiles[profileId].sessions.push(s),'Workout started. Your prescription is saved.');renderWorkout();
    });
    bind('#editRun','click',()=>{editTarget={runId:r.id};draft=C.clone(r.program);importRaw=JSON.stringify(draft,null,2);view='programs';render();});
    document.querySelectorAll('[data-session]').forEach(b=>b.addEventListener('click',()=>{activeSessionId=b.dataset.session;renderWorkout();}));
    day.slots.forEach(slot=>renderWorkoutSlot(slot,session));
  }
  function renderWorkoutSlot(slot,session) {
    const v=slot.variants.find(v=>v.gymId===workoutGym),p=slot.prescriptions.find(p=>p.week===week),chosen=session?.choices?.find(c=>c.slotId===slot.id&&c.gymId===workoutGym),initial=data.catalog.setups.find(s=>s.id===(chosen?.setupId||v?.setupId));
    const panel=document.createElement('article');panel.className='panel';
    panel.innerHTML=`<p class="eyebrow">${h(slot.id)}</p><h3>${h(exerciseName(v?.exerciseId))}</h3><p class="sub">${p.sets} sets · ${p.repMin}–${p.repMax} reps · ${p.restSeconds}s rest · ${p.rir} RIR</p><p class="sub">${h(p.notes)}</p><label>Equipment / explicit substitute for new sets<select class="setup-choice" ${!session?'disabled':''}>${options(data.catalog.setups.filter(s=>s.gymId===workoutGym && (C.availability(data.catalog,s).status==='Available'||s.id===initial?.id)).map(s=>[s.id,setupName(s)]),initial?.id)}</select></label><div class="setup-info"></div><div class="set-list"></div>`;
    $('#workoutExercises').appendChild(panel);
    const selector=panel.querySelector('.setup-choice');
    function refreshInfo(){const s=data.catalog.setups.find(s=>s.id===selector.value);if(!s)return;const a=C.availability(data.catalog,s),attr=C.attribution(data.catalog,s),prior=C.priorPerformance(profile(),attr,session?.id);panel.querySelector('.setup-info').innerHTML=`<p class="sub">${h(C.CONVENTIONS[s.convention])} · ${h(s.notes)}</p>${badge(a.status)} ${a.reasons.map(h).join('; ')}<p class="callout">${prior.length?`Last on this setup (${h(prior[0].date)}): ${prior.filter(x=>x.date===prior[0].date).slice(0,6).map(x=>`${x.weight} lb × ${x.reps}`).join(', ')}`:'No completed sets yet on this exact setup.'}</p>`;}
    selector.addEventListener('change',safe(()=>{if(session)update(n=>{const target=n.profiles[profileId].sessions.find(s=>s.id===session.id);target.choices=target.choices||[];const choice=target.choices.find(c=>c.slotId===slot.id&&c.gymId===workoutGym);if(choice)choice.setupId=selector.value;else target.choices.push({slotId:slot.id,gymId:workoutGym,setupId:selector.value});},'Equipment choice saved for new sets.');refreshInfo();}));refreshInfo();
    if(!session)return;
    for(let setNumber=1;setNumber<=p.sets;setNumber++) {
      const saved=session.sets.find(s=>s.slotId===slot.id&&s.setNumber===setNumber),row=document.createElement('div');row.className='set-block';
      row.innerHTML=`<div class="sub attribution-label">${saved?h(`${saved.attribution.exerciseName} · ${saved.attribution.equipmentName} · ${C.CONVENTIONS[saved.attribution.convention]}`):'Equipment is recorded when you enter this set.'}</div><div class="set-row"><span>${setNumber}</span><label>Weight<input class="weight" aria-label="${h(slot.id)} set ${setNumber} weight" type="number" min="0" max="10000" step="any" inputmode="decimal" value="${saved?.weight??''}"></label><label>Reps<input class="reps" aria-label="${h(slot.id)} set ${setNumber} reps" type="number" min="1" max="200" step="1" inputmode="numeric" value="${saved?.reps??''}"></label><label>RIR<input class="rir" aria-label="${h(slot.id)} set ${setNumber} RIR" type="number" min="0" max="10" step="any" inputmode="decimal" value="${saved?.rir??''}"></label><label>Done<input class="done" aria-label="${h(slot.id)} set ${setNumber} done" type="checkbox" ${saved?.done?'checked':''}></label></div><label class="set-notes">Setup / side notes<input class="notes" placeholder="Seat 3, pad 2, left side…" value="${h(saved?.notes||'')}"></label>`;
      panel.querySelector('.set-list').appendChild(row);
      const save=safe(()=>{
        if([...row.querySelectorAll('input[type=number]')].some(i=>!i.checkValidity()))throw new Error('Check the set values: weight 0–10,000, whole reps 1–200, RIR 0–10.');
        const get=k=>row.querySelector(`.${k}`).value===''?null:Number(row.querySelector(`.${k}`).value);
        const weight=get('weight'),reps=get('reps'),rir=get('rir'),done=row.querySelector('.done').checked;
        if(done&&(weight===null||reps===null)){row.querySelector('.done').checked=false;throw new Error('Enter weight and reps before marking the set complete.');}
        let entry=profile().sessions.find(s=>s.id===session.id).sets.find(s=>s.slotId===slot.id&&s.setNumber===setNumber);
        if(!entry){const s=data.catalog.setups.find(s=>s.id===selector.value);if(C.availability(data.catalog,s).status!=='Available')throw new Error('Choose a verified, available setup before logging.');entry={slotId:slot.id,setNumber,attribution:C.attribution(data.catalog,s)};}
        entry={...entry,weight,reps,rir,done,notes:row.querySelector('.notes').value};
        update(n=>{const sets=n.profiles[profileId].sessions.find(s=>s.id===session.id).sets,index=sets.findIndex(s=>s.slotId===slot.id&&s.setNumber===setNumber);if(index<0)sets.push(entry);else sets[index]=entry;});
        row.querySelector('.attribution-label').textContent=`${gymName(entry.attribution.gymId)} · ${entry.attribution.exerciseName} · ${entry.attribution.equipmentName} · ${C.CONVENTIONS[entry.attribution.convention]}`;
        const completed=profile().sessions.find(s=>s.id===session.id).sets.filter(s=>s.done).length;$('#completion').textContent=`${completed}/${$('#completionBar').max} sets complete`;$('#completionBar').value=completed;
      });
      row.querySelectorAll('input').forEach(input=>input.addEventListener('change',save));
      if(saved)row.querySelector('.attribution-label').textContent=`${gymName(saved.attribution.gymId)} · ${saved.attribution.exerciseName} · ${saved.attribution.equipmentName} · ${C.CONVENTIONS[saved.attribution.convention]}`;
    }
  }
  function renderData() {
    $('#content').innerHTML=`<h2>Data & transfers</h2><section class="panel"><h3>Keep a copy. Share a library.</h3><p class="sub">Library exports contain the shared catalog and templates. Personal backups also contain only the selected person’s runs and workout history. Transfer files using your phone’s Files/Downloads picker or your usual sharing method.</p><div class="actions"><button id="exportLibrary">Export library</button><button id="exportProfile">Export ${h(profileId)} backup</button><button class="secondary" id="undo" ${localStorage.getItem(C.ROLLBACK_KEY)?'':'disabled'}>Undo last import / catalog edit</button></div></section><section class="panel"><h3>Import a library or personal backup</h3><label>Choose transfer file<input id="transferFile" type="file" accept=".json,application/json"></label><label>Or paste transfer JSON<textarea id="transferJSON" class="mono"></textarea></label><label>Conflicting IDs<select id="conflictPolicy"><option value="keep">Keep local conflicting entries</option><option value="incoming">Replace conflicting entries with incoming versions</option></select></label><button id="previewTransfer">Preview transfer</button><div id="transferPreview"></div></section><section class="panel"><h3>Device storage</h3><p class="sub">No account or automatic sync. Clearing browser storage removes local data. Download backups before changing phones.</p><p class="sub">The old six-week programs were replaced by this fresh-start version. Old backup formats are not supported.</p></section>`;
    bind('#exportLibrary','click',()=>download('family-workout-library.json',C.exportBundle(data)));
    bind('#exportProfile','click',()=>download(`${profileId}-workout-backup.json`,C.exportBundle(data,profileId)));
    bind('#undo','click',()=>{const previous=JSON.parse(localStorage.getItem(C.ROLLBACK_KEY));const errors=C.validateData(previous);if(errors.length)throw new Error(errors[0]);commit(previous,'Previous data restored.');localStorage.removeItem(C.ROLLBACK_KEY);transfer=null;renderData();});
    const invalidate=()=>{transfer=null;$('#transferPreview').replaceChildren();};
    bind('#transferJSON','input',invalidate);bind('#conflictPolicy','change',invalidate);
    bind('#transferFile','change',async e=>{if(e.target.files[0]){if(e.target.files[0].size>20e6)throw new Error('Transfer file is too large (maximum 20 MB).');$('#transferJSON').value=await e.target.files[0].text();previewTransfer();}});
    bind('#previewTransfer','click',previewTransfer);
  }
  function previewTransfer(){
    transfer=null;$('#transferPreview').replaceChildren();const bundle=C.parseProgramJSON($('#transferJSON').value),policy=$('#conflictPolicy').value,result=C.mergeBundle(data,bundle,policy);transfer={bundle,policy};
    $('#transferPreview').innerHTML=`<div class="callout">${bundle.kind==='profile'?`Personal backup for ${h(bundle.profileId)}; the other person’s history is unaffected.`:'Shared library only; no workout history is imported.'}<br>${bundle.catalog.equipment.length} equipment entries · ${bundle.templates.length} templates${bundle.profile?` · ${bundle.profile.sessions.length} workouts`:''}<br>${result.conflicts.length} conflicting entries. Policy: ${policy==='keep'?'keep local':'replace with incoming'}.</div><details><summary>Conflict details</summary><pre>${h(result.conflicts.join('\n')||'None')}</pre></details><button id="confirmTransfer">Apply reviewed transfer</button>`;
    bind('#confirmTransfer','click',()=>{if(!transfer)throw new Error('Preview the transfer first.');const next=C.mergeBundle(data,transfer.bundle,transfer.policy).next;localStorage.setItem(C.ROLLBACK_KEY,JSON.stringify(data));commit(next,'Transfer saved. Undo is available.');transfer=null;packet='';renderData();});
  }
  try { data=C.loadData(localStorage,window.WorkoutCatalog.seedCatalog()); }
  catch(e){$('#content').innerHTML=`<section class="panel"><h2>Stored data needs attention</h2><p class="error">${h(e.message)}</p><button id="recover">Download stored data for recovery</button></section>`;bind('#recover','click',()=>download('workout-recovery.json',localStorage.getItem(C.DATA_KEY)||''));return;}
  $('#version').textContent=`v${APP_VERSION}`;
  bind('#profile','change',e=>{profileId=e.target.value;settings.defaultProfile=profileId;localStorage.setItem(settingsKey,JSON.stringify(settings));packet='';packetBrief={};draft=null;editTarget=null;importRaw='';activeSessionId=null;week=1;dayId='';workoutGym='';render();});
  document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',safe(()=>navigate(b.dataset.view))));
  render();
  if('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
      const show=()=>{if(reg.waiting&&navigator.serviceWorker.controller){waitingWorker=reg.waiting;$('#update').classList.remove('hidden');}};show();
      reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',show));
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{});});
    }).catch(()=>notice('Offline setup is unavailable in this browser. Open the app over HTTPS or localhost.',true));
    let refreshing=false;bind('#refresh','click',()=>{refreshing=true;waitingWorker?.postMessage({type:'SKIP_WAITING'});});navigator.serviceWorker.addEventListener('controllerchange',()=>{if(refreshing)location.reload();});
  }
})();
