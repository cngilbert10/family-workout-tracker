(function () {
  'use strict';

  const APP_VERSION = '1.0.0';
  const SETTINGS_KEY = 'family-workout-tracker-settings-v1';
  const ROLLBACK_KEY = 'family-workout-tracker-import-rollback-v1';
  const HISTORY_KEYS = {
    cory: 'family-workout-tracker-history:cory:v1',
    via: 'family-workout-tracker-history:via:v1'
  };
  const PROFILE_IDS = Object.keys(window.WORKOUT_PROFILES);

  const elements = {};
  let settings = loadJson(SETTINGS_KEY, {});
  let activeProfileId = PROFILE_IDS.includes(settings.defaultProfile) ? settings.defaultProfile : 'cory';
  let state = {};
  let selectedWeek = 1;
  let selectedDay = window.WORKOUT_PROFILES[activeProfileId].days[0].key;
  let timerInterval = null;
  let timerRemaining = 0;
  let pendingImport = null;
  let waitingServiceWorker = null;
  let reloadForUpdate = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function cacheElements() {
    [
      'profileHeading', 'dateLabel', 'phaseBadge', 'activeProfileName', 'openSettingsBtn',
      'weekTitle', 'weekDates', 'weekGuidance', 'rirBadge', 'weekNav', 'dayTitle',
      'daySubtitle', 'progressText', 'progressBar', 'dayNav', 'exerciseList',
      'progressionTip', 'programNotesPanel', 'programNotes', 'dataCopy', 'todayBtn',
      'exportBtn', 'importFile', 'undoImportBtn', 'clearBtn', 'status', 'settingsPanel',
      'versionDisplay', 'profileSwitcher', 'legacyBox', 'legacyMessage', 'legacyActions',
      'updateBox', 'applyUpdateBtn', 'timerValue', 'stopTimer', 'firstLaunchModal',
      'importModal', 'importSummary', 'importTarget', 'importMode', 'importDetails',
      'cancelImportBtn', 'confirmImportBtn'
    ].forEach(id => { elements[id] = byId(id); });
  }

  function currentProfile() {
    return window.WORKOUT_PROFILES[activeProfileId];
  }

  function loadJson(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function loadHistory(profileId) {
    const value = loadJson(HISTORY_KEYS[profileId], {});
    return isPlainObject(value) ? value : {};
  }

  function saveHistory(message = 'Saved') {
    localStorage.setItem(HISTORY_KEYS[activeProfileId], JSON.stringify(state));
    showStatus(message);
  }

  function showStatus(message, persistent = false) {
    elements.status.textContent = message;
    clearTimeout(showStatus.timer);
    if (!persistent) {
      showStatus.timer = setTimeout(() => { elements.status.textContent = ''; }, 2200);
    }
  }

  function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function parseLocalDate(dateString) {
    const [year, month, day] = dateString.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  function dateOnly(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function calendarDayDifference(later, earlier) {
    const laterUtc = Date.UTC(later.getFullYear(), later.getMonth(), later.getDate());
    const earlierUtc = Date.UTC(earlier.getFullYear(), earlier.getMonth(), earlier.getDate());
    return Math.floor((laterUtc - earlierUtc) / 86400000);
  }

  function formatDate(date) {
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function weekDateRange(profile, week) {
    const start = parseLocalDate(profile.startDate);
    start.setDate(start.getDate() + (week - 1) * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return `${formatDate(start)}–${formatDate(end)}, ${end.getFullYear()}`;
  }

  function getTodaySelection(profile) {
    const now = dateOnly(new Date());
    const start = parseLocalDate(profile.startDate);
    const difference = calendarDayDifference(now, start);
    if (difference < 0 && profile.beforeStartMessage) {
      return { week: 1, day: profile.days[0].key, message: profile.beforeStartMessage };
    }

    const week = Math.min(6, Math.max(1, Math.floor(difference / 7) + 1));
    const scheduledDay = profile.dayOfWeekMap[now.getDay()] || null;
    return {
      week,
      day: scheduledDay || profile.restDayFallback,
      message: scheduledDay ? 'Showing today’s workout.' : profile.restDayMessage
    };
  }

  function setsFor(profile, dayKey, exercise, week) {
    if (week !== 6) return exercise[2][week - 1];
    if (profile.deloadStrategy === 'cory-fixed') {
      return profile.plan[dayKey].indexOf(exercise) < 2 ? 2 : 1;
    }
    return Math.max(1, Math.floor(exercise[2][4] / 2));
  }

  function keyFor(week, day, exerciseName, setIndex) {
    return `${week}|${day}|${exerciseName}|${setIndex}`;
  }

  function priorPerformance(exerciseName) {
    for (let week = selectedWeek - 1; week >= 1; week -= 1) {
      const entries = [];
      Object.entries(state).forEach(([key, value]) => {
        const [recordWeek, day, exercise, setNumber] = key.split('|');
        if (+recordWeek === week && day === selectedDay && exercise === exerciseName && (value.weight || value.reps)) {
          entries.push({ ...value, setNumber: +setNumber });
        }
      });
      entries.sort((a, b) => a.setNumber - b.setNumber);
      if (entries.length) {
        return `Last: ${entries.map(entry => `${entry.weight || '—'} lb × ${entry.reps || '—'}`).join(', ')}`;
      }
    }
    return 'No previous entry yet';
  }

  function renderWeekNavigation() {
    elements.weekNav.replaceChildren();
    for (let week = 1; week <= 6; week += 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `nav-btn${selectedWeek === week ? ' active' : ''}`;
      button.textContent = week === 6 ? 'W6 Deload' : `Week ${week}`;
      button.addEventListener('click', () => {
        selectedWeek = week;
        render();
      });
      elements.weekNav.appendChild(button);
    }
  }

  function renderDayNavigation() {
    const profile = currentProfile();
    elements.dayNav.replaceChildren();
    elements.dayNav.style.setProperty('--day-count', profile.days.length);
    profile.days.forEach(day => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `nav-btn${selectedDay === day.key ? ' active' : ''}`;
      button.innerHTML = `${escapeHtml(day.label)}<br><span>${escapeHtml(day.name)}</span>`;
      button.addEventListener('click', () => {
        selectedDay = day.key;
        render();
      });
      elements.dayNav.appendChild(button);
    });
  }

  function renderExercises() {
    const profile = currentProfile();
    elements.exerciseList.replaceChildren();

    profile.plan[selectedDay].forEach(exercise => {
      const [name, reps, , rest, cue] = exercise;
      const setCount = setsFor(profile, selectedDay, exercise, selectedWeek);
      const article = document.createElement('article');
      article.className = 'exercise';
      article.innerHTML = `
        <div class="exercise-title">${escapeHtml(name)}</div>
        <div class="exercise-meta">${setCount} sets · ${escapeHtml(reps)} reps · Rest ${escapeHtml(rest)}</div>
        <div class="previous">${escapeHtml(priorPerformance(name))}</div>
        ${cue ? `<details><summary>Technique cue</summary><p class="cue">${escapeHtml(cue)}</p></details>` : ''}
        <div class="set-grid header-row"><div>Set</div><div>Weight</div><div>Reps</div><div>RIR</div><div>Done</div></div>`;

      for (let setNumber = 1; setNumber <= setCount; setNumber += 1) {
        const recordKey = keyFor(selectedWeek, selectedDay, name, setNumber);
        const value = isPlainObject(state[recordKey]) ? state[recordKey] : {};
        const row = document.createElement('div');
        row.className = 'set-grid';
        row.innerHTML = `
          <div class="set-num">${setNumber}</div>
          <input type="number" inputmode="decimal" min="0" step="2.5" aria-label="${escapeHtml(name)} set ${setNumber} weight" placeholder="lb" value="${escapeHtml(value.weight ?? '')}">
          <input type="number" inputmode="numeric" min="0" step="1" aria-label="${escapeHtml(name)} set ${setNumber} reps" placeholder="reps" value="${escapeHtml(value.reps ?? '')}">
          <input type="number" inputmode="numeric" min="0" max="10" step="1" aria-label="${escapeHtml(name)} set ${setNumber} repetitions in reserve" placeholder="RIR" value="${escapeHtml(value.rir ?? '')}">
          <input type="checkbox" aria-label="Mark ${escapeHtml(name)} set ${setNumber} complete" ${value.done ? 'checked' : ''}>`;

        const [weightInput, repsInput, rirInput] = row.querySelectorAll('input[type="number"]');
        const doneInput = row.querySelector('input[type="checkbox"]');
        const update = () => {
          state[recordKey] = {
            weight: weightInput.value,
            reps: repsInput.value,
            rir: rirInput.value,
            done: doneInput.checked
          };
          saveHistory();
          updateProgress();
        };
        [weightInput, repsInput, rirInput, doneInput].forEach(input => input.addEventListener('change', update));
        [weightInput, repsInput, rirInput].forEach(input => input.addEventListener('input', update));
        article.appendChild(row);
      }
      elements.exerciseList.appendChild(article);
    });
    updateProgress();
  }

  function updateProgress() {
    const profile = currentProfile();
    let total = 0;
    let done = 0;
    profile.plan[selectedDay].forEach(exercise => {
      const count = setsFor(profile, selectedDay, exercise, selectedWeek);
      for (let setNumber = 1; setNumber <= count; setNumber += 1) {
        total += 1;
        if (state[keyFor(selectedWeek, selectedDay, exercise[0], setNumber)]?.done) done += 1;
      }
    });
    elements.progressText.textContent = `${done}/${total} sets`;
    elements.progressBar.style.width = `${total ? (done / total) * 100 : 0}%`;
  }

  function render() {
    const profile = currentProfile();
    const week = profile.weeks[selectedWeek];
    const day = profile.days.find(item => item.key === selectedDay) || profile.days[0];
    if (day.key !== selectedDay) selectedDay = day.key;

    document.documentElement.style.setProperty('--accent', profile.accent);
    elements.profileHeading.textContent = `${profile.name}’s workout`;
    elements.activeProfileName.textContent = profile.name;
    elements.dateLabel.textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    elements.phaseBadge.textContent = selectedWeek === 6 ? 'Deload' : `Week ${selectedWeek}`;
    elements.weekTitle.textContent = `Week ${selectedWeek} · ${week.name}`;
    elements.weekDates.textContent = profile.id === 'via' ? weekDateRange(profile, selectedWeek) : '';
    elements.weekGuidance.textContent = week.guidance;
    elements.rirBadge.textContent = week.rir;
    elements.dayTitle.textContent = `${day.full} · ${day.name}`;
    elements.daySubtitle.textContent = selectedWeek === 6 ? profile.deloadSubtitle : profile.regularSubtitle;
    elements.progressionTip.textContent = selectedWeek === 6 ? profile.deloadProgression : profile.progression;
    elements.programNotes.textContent = profile.programNotes;
    elements.programNotesPanel.classList.toggle('hidden', !profile.programNotes);
    elements.dataCopy.textContent = `${profile.name}’s entries save separately in this browser on this device.`;
    elements.exportBtn.textContent = `Export ${profile.name}`;
    elements.clearBtn.textContent = `Clear ${profile.name} history`;
    elements.profileSwitcher.value = activeProfileId;

    renderWeekNavigation();
    renderDayNavigation();
    renderExercises();
    refreshRollbackButton();
    renderLegacyMigrationOptions();
  }

  function jumpToToday(showMessage = true) {
    const selection = getTodaySelection(currentProfile());
    selectedWeek = selection.week;
    if (selection.day) selectedDay = selection.day;
    render();
    if (showMessage) showStatus(selection.message, true);
  }

  function switchProfile(profileId, remember = true) {
    if (!PROFILE_IDS.includes(profileId)) return;
    activeProfileId = profileId;
    state = loadHistory(profileId);
    selectedDay = currentProfile().days[0].key;
    if (remember) {
      settings.defaultProfile = profileId;
      settings.firstLaunchComplete = true;
      saveSettings();
    }
    jumpToToday(false);
  }

  function exportCurrentProfile() {
    const profile = currentProfile();
    const payload = {
      app: 'Family Workout Tracker',
      version: 2,
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      profile: {
        id: profile.id,
        name: profile.name,
        programId: profile.programId,
        programStart: profile.startDate
      },
      data: state
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${profile.exportFilePrefix}-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    showStatus(`${profile.name} backup exported`);
  }

  function normalizeRecord(record) {
    if (!isPlainObject(record)) return null;
    const weight = record.weight == null ? '' : String(record.weight);
    const reps = record.reps == null ? '' : String(record.reps);
    const rir = record.rir == null ? '' : String(record.rir);
    if (!/^\d*(?:\.\d+)?$/.test(weight) || !/^\d*$/.test(reps) || !/^\d*$/.test(rir)) return null;
    if (weight.length > 12 || reps.length > 5 || rir.length > 3 || typeof record.done !== 'boolean') return null;
    return { weight, reps, rir, done: record.done };
  }

  function validateHistory(profileId, data) {
    if (!isPlainObject(data)) return { valid: false, data: {}, count: 0, error: 'Backup data is not an object.' };
    const profile = window.WORKOUT_PROFILES[profileId];
    const cleaned = {};
    for (const [key, record] of Object.entries(data)) {
      const parts = key.split('|');
      if (parts.length !== 4) return { valid: false, data: {}, count: 0, error: `Invalid record key: ${key}` };
      const [weekText, dayKey, exerciseName, setText] = parts;
      const week = Number(weekText);
      const setNumber = Number(setText);
      const exercise = profile.plan[dayKey]?.find(item => item[0] === exerciseName);
      if (!Number.isInteger(week) || week < 1 || week > 6 || !exercise || !Number.isInteger(setNumber)) {
        return { valid: false, data: {}, count: 0, error: `Record does not belong to ${profile.name}: ${key}` };
      }
      const maxSets = setsFor(profile, dayKey, exercise, week);
      if (setNumber < 1 || setNumber > maxSets) return { valid: false, data: {}, count: 0, error: `Invalid set number in: ${key}` };
      const normalized = normalizeRecord(record);
      if (!normalized) return { valid: false, data: {}, count: 0, error: `Invalid values in: ${key}` };
      cleaned[key] = normalized;
    }
    return { valid: true, data: cleaned, count: Object.keys(cleaned).length, error: '' };
  }

  function identifyImport(payload, forcedProfileId = null) {
    if (!isPlainObject(payload)) throw new Error('That file is not a supported workout backup.');
    let data = payload.data ?? payload;
    let targetId = forcedProfileId;
    let sourceLabel = 'workout backup';
    let targetLocked = Boolean(forcedProfileId);

    if (!targetId && payload.app === 'Family Workout Tracker' && payload.version === 2) {
      targetId = payload.profile?.id;
      sourceLabel = `${payload.profile?.name || 'Family'} profile backup`;
      targetLocked = true;
    } else if (!targetId && payload.app === window.WORKOUT_PROFILES.cory.legacyAppName && payload.version === 1) {
      targetId = 'cory';
      sourceLabel = 'Cory’s old app backup';
      targetLocked = true;
    } else if (!targetId && payload.app === window.WORKOUT_PROFILES.via.legacyAppName && payload.version === 1) {
      targetId = 'via';
      sourceLabel = 'Via’s old app backup';
      targetLocked = true;
    }

    if (!isPlainObject(data)) throw new Error('This backup does not contain workout records.');

    if (!PROFILE_IDS.includes(targetId)) {
      const matches = PROFILE_IDS.filter(profileId => validateHistory(profileId, data).valid);
      if (matches.length === 1) {
        targetId = matches[0];
        targetLocked = true;
      } else if (matches.length > 1) {
        targetId = activeProfileId;
        targetLocked = false;
        sourceLabel = 'raw legacy backup';
      } else {
        throw new Error('The records do not match Cory’s or Via’s program.');
      }
    }

    const validation = validateHistory(targetId, data);
    if (!validation.valid) throw new Error(validation.error);
    return { targetId, data: validation.data, count: validation.count, sourceLabel, targetLocked };
  }

  function openImportPreview(payload, forcedProfileId = null, sourceLabelOverride = null) {
    try {
      pendingImport = identifyImport(payload, forcedProfileId);
      if (sourceLabelOverride) pendingImport.sourceLabel = sourceLabelOverride;
      const target = window.WORKOUT_PROFILES[pendingImport.targetId];
      const current = loadHistory(pendingImport.targetId);
      const conflicts = Object.keys(pendingImport.data).filter(key => Object.hasOwn(current, key)).length;
      elements.importSummary.textContent = `${pendingImport.sourceLabel} contains ${pendingImport.count} saved set${pendingImport.count === 1 ? '' : 's'}.`;
      elements.importTarget.value = pendingImport.targetId;
      elements.importTarget.disabled = pendingImport.targetLocked;
      elements.importMode.value = 'merge';
      elements.importDetails.textContent = `${conflicts} matching set${conflicts === 1 ? '' : 's'} already exist in ${target.name}’s history. A rollback copy will be saved before import.`;
      elements.importModal.classList.remove('hidden');
      elements.confirmImportBtn.focus();
    } catch (error) {
      pendingImport = null;
      showStatus(error.message || 'That file could not be imported.', true);
    }
  }

  function confirmImport() {
    if (!pendingImport) return;
    const targetId = elements.importTarget.value;
    const validation = validateHistory(targetId, pendingImport.data);
    if (!validation.valid) {
      showStatus(validation.error, true);
      closeImportModal();
      return;
    }

    const previous = loadHistory(targetId);
    localStorage.setItem(ROLLBACK_KEY, JSON.stringify({ profileId: targetId, createdAt: new Date().toISOString(), data: previous }));
    const next = elements.importMode.value === 'replace' ? validation.data : { ...previous, ...validation.data };
    localStorage.setItem(HISTORY_KEYS[targetId], JSON.stringify(next));
    closeImportModal();
    if (targetId === activeProfileId) {
      state = next;
      render();
    } else {
      refreshRollbackButton();
    }
    showStatus(`${validation.count} saved set${validation.count === 1 ? '' : 's'} imported into ${window.WORKOUT_PROFILES[targetId].name}`, true);
  }

  function closeImportModal() {
    pendingImport = null;
    elements.importModal.classList.add('hidden');
    elements.importTarget.disabled = false;
  }

  function refreshRollbackButton() {
    const rollback = loadJson(ROLLBACK_KEY, null);
    const available = isPlainObject(rollback) && PROFILE_IDS.includes(rollback.profileId) && isPlainObject(rollback.data);
    elements.undoImportBtn.classList.toggle('hidden', !available);
    if (available) elements.undoImportBtn.textContent = `Undo last ${window.WORKOUT_PROFILES[rollback.profileId].name} import`;
  }

  function undoLastImport() {
    const rollback = loadJson(ROLLBACK_KEY, null);
    if (!isPlainObject(rollback) || !PROFILE_IDS.includes(rollback.profileId) || !isPlainObject(rollback.data)) return;
    localStorage.setItem(HISTORY_KEYS[rollback.profileId], JSON.stringify(rollback.data));
    localStorage.removeItem(ROLLBACK_KEY);
    if (rollback.profileId === activeProfileId) {
      state = rollback.data;
      render();
    }
    showStatus(`${window.WORKOUT_PROFILES[rollback.profileId].name} history restored`, true);
  }

  function renderLegacyMigrationOptions() {
    const found = [];
    PROFILE_IDS.forEach(profileId => {
      const profile = window.WORKOUT_PROFILES[profileId];
      const raw = localStorage.getItem(profile.legacyStorageKey);
      if (!raw) return;
      try {
        const validation = validateHistory(profileId, JSON.parse(raw));
        if (validation.valid && validation.count > 0) found.push({ profileId, count: validation.count });
      } catch {
        // Malformed legacy data remains untouched and can still be exported from its original app.
      }
    });

    elements.legacyBox.classList.toggle('hidden', found.length === 0);
    elements.legacyActions.replaceChildren();
    if (!found.length) return;
    elements.legacyMessage.textContent = found.map(item => `${window.WORKOUT_PROFILES[item.profileId].name}: ${item.count} saved sets`).join(' · ');
    found.forEach(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn';
      button.textContent = `Review ${window.WORKOUT_PROFILES[item.profileId].name} migration`;
      button.addEventListener('click', () => {
        const profile = window.WORKOUT_PROFILES[item.profileId];
        const data = loadJson(profile.legacyStorageKey, {});
        openImportPreview(data, item.profileId, `${profile.name} data found from the old app`);
      });
      elements.legacyActions.appendChild(button);
    });
  }

  function handleImportFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        openImportPreview(JSON.parse(reader.result));
      } catch {
        showStatus('That file is not valid JSON and could not be imported.', true);
      }
    };
    reader.onerror = () => showStatus('That file could not be read.', true);
    reader.readAsText(file);
  }

  function clearCurrentHistory() {
    const profile = currentProfile();
    if (!confirm(`Delete all ${profile.name} workout entries from this device? The other profile and old-app data will not be changed.`)) return;
    state = {};
    localStorage.removeItem(HISTORY_KEYS[activeProfileId]);
    render();
    showStatus(`${profile.name} history cleared`, true);
  }

  function updateTimer() {
    const minutes = String(Math.floor(timerRemaining / 60)).padStart(2, '0');
    const seconds = String(timerRemaining % 60).padStart(2, '0');
    elements.timerValue.textContent = `${minutes}:${seconds}`;
    document.title = timerRemaining > 0 ? `${minutes}:${seconds} · Family Workout` : 'Family Workout Tracker';
  }

  function startTimer(seconds) {
    clearInterval(timerInterval);
    timerRemaining = seconds;
    updateTimer();
    timerInterval = setInterval(() => {
      timerRemaining -= 1;
      updateTimer();
      if (timerRemaining <= 0) {
        clearInterval(timerInterval);
        timerInterval = null;
        if ('vibrate' in navigator) navigator.vibrate([200, 100, 200]);
      }
    }, 1000);
  }

  function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    timerRemaining = 0;
    updateTimer();
  }

  function showUpdate(registration) {
    waitingServiceWorker = registration.waiting;
    if (waitingServiceWorker && navigator.serviceWorker.controller) elements.updateBox.classList.remove('hidden');
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
    try {
      const registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      showUpdate(registration);
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') showUpdate(registration);
        });
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {});
      });
      window.addEventListener('online', () => registration.update().catch(() => {}));
    } catch {
      showStatus('Offline support will retry on the next visit.', true);
    }
  }

  function bindEvents() {
    elements.openSettingsBtn.addEventListener('click', () => {
      elements.settingsPanel.scrollIntoView({ block: 'start' });
      elements.profileSwitcher.focus({ preventScroll: true });
    });
    elements.profileSwitcher.addEventListener('change', event => {
      switchProfile(event.target.value, true);
      showStatus(`Now training as ${currentProfile().name}`, true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    document.querySelectorAll('[data-choose-profile]').forEach(button => {
      button.addEventListener('click', () => {
        switchProfile(button.dataset.chooseProfile, true);
        elements.firstLaunchModal.classList.add('hidden');
      });
    });
    elements.todayBtn.addEventListener('click', () => jumpToToday(true));
    elements.exportBtn.addEventListener('click', exportCurrentProfile);
    elements.importFile.addEventListener('change', event => {
      const file = event.target.files[0];
      if (file) handleImportFile(file);
      event.target.value = '';
    });
    elements.confirmImportBtn.addEventListener('click', confirmImport);
    elements.cancelImportBtn.addEventListener('click', closeImportModal);
    elements.undoImportBtn.addEventListener('click', undoLastImport);
    elements.clearBtn.addEventListener('click', clearCurrentHistory);
    document.querySelectorAll('[data-seconds]').forEach(button => button.addEventListener('click', () => startTimer(+button.dataset.seconds)));
    elements.stopTimer.addEventListener('click', stopTimer);
    elements.applyUpdateBtn.addEventListener('click', () => {
      if (!waitingServiceWorker) return;
      reloadForUpdate = true;
      waitingServiceWorker.postMessage({ type: 'SKIP_WAITING' });
    });
    navigator.serviceWorker?.addEventListener('controllerchange', () => {
      if (reloadForUpdate) location.reload();
    });
  }

  function initialize() {
    cacheElements();
    elements.versionDisplay.textContent = `App v${APP_VERSION}`;
    bindEvents();
    state = loadHistory(activeProfileId);
    jumpToToday(false);
    if (!settings.firstLaunchComplete || !PROFILE_IDS.includes(settings.defaultProfile)) {
      elements.firstLaunchModal.classList.remove('hidden');
    }
    registerServiceWorker();
  }

  initialize();
}());
