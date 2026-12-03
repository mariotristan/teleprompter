"use strict";

const STORAGE_KEY = "on-cue-v1";
const $ = (id) => document.getElementById(id);
const example = `Hello everyone,

Thank you for being here today. It's great to have a moment to connect, reflect, and look ahead together.

Let's start with what matters most: the people and ideas that bring us here.

Take a breath, find your pace, and make these words your own.`;
const newScript = (title = "Untitled script", body = "") => ({ id: crypto.randomUUID(), title, body });
let state;
let storageAvailable = true;
try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (stored && Array.isArray(stored.scripts) && stored.scripts.length && stored.scripts.every(s => typeof s.id === "string" && typeof s.title === "string" && typeof s.body === "string")) {
    state = stored;
  }
} catch (error) {
  storageAvailable = false;
  console.error("Could not read saved scripts:", error);
}
if (!state) {
  const first = newScript("Welcome, everyone", example);
  state = { scripts: [first], currentId: first.id, speed: 40, fontSize: 48, mirror: false };
}
if (!state.scripts.some(s => s.id === state.currentId)) state.currentId = state.scripts[0].id;
state.speed = Number.isFinite(Number(state.speed)) ? Math.min(150, Math.max(10, Number(state.speed))) : 40;
state.fontSize = Number.isFinite(Number(state.fontSize)) ? Math.min(96, Math.max(24, Number(state.fontSize))) : 48;
state.mirror = Boolean(state.mirror);
state.wordGuide = Boolean(state.wordGuide);
state.readingWidth = typeof state.readingWidth === "number" && Number.isFinite(state.readingWidth) && state.readingWidth >= 400 && state.readingWidth <= 1400 && state.readingWidth % 50 === 0 ? state.readingWidth : 1000;
state.contrast = state.contrast === "high" ? "high" : "standard";
state.theme = OnCueTheme.normalize(state.theme);
const reservedClickerCodes = new Set(["Space", "ArrowUp", "ArrowDown", "KeyR", "Escape", "Tab", "Enter", "NumpadEnter"]);
function validClickerCode(code) {
  return typeof code === "string" && /^(?:ArrowLeft|ArrowRight|PageUp|PageDown|Home|End|Backspace|Delete|Insert|Key[A-Z]|Digit[0-9]|Numpad[0-9]|F(?:[1-9]|1[0-2]))$/.test(code) && !reservedClickerCodes.has(code);
}
state.previousCueKey = validClickerCode(state.previousCueKey) ? state.previousCueKey : "ArrowLeft";
state.nextCueKey = validClickerCode(state.nextCueKey) && state.nextCueKey !== state.previousCueKey ? state.nextCueKey : (state.previousCueKey === "ArrowRight" ? "ArrowLeft" : "ArrowRight");
let presentation = null;
let noticeTimer;

function notify(message) {
  $("notice").textContent = message;
  $("notice").classList.add("visible");
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $("notice").classList.remove("visible"), 6000);
}
function save(candidate = state) {
  if (!storageAvailable) {
    $("save-status").textContent = "Not saved — storage unavailable";
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(candidate));
    $("save-status").innerHTML = "<i></i> Saved locally";
    return true;
  } catch (error) {
    console.error("Could not save scripts:", error);
    $("save-status").textContent = "Not saved — storage unavailable";
    notify("Couldn't save locally. Your changes are only in memory; check browser storage or available space.");
    return false;
  }
}
function current() { return state.scripts.find(s => s.id === state.currentId); }
function renderList(focusId, focusAction) {
  const list = $("script-list");
  list.replaceChildren();
  for (const [index, script] of state.scripts.entries()) {
    const row = document.createElement("div");
    row.className = "script-row";
    const button = document.createElement("button");
    button.type = "button";
    button.className = `script-item${script.id === state.currentId ? " active" : ""}`;
    button.setAttribute("aria-current", script.id === state.currentId ? "true" : "false");
    button.title = script.title.trim() || "Untitled script";
    const icon = document.createElement("span");
    icon.className = "file-icon";
    icon.textContent = "▤";
    const name = document.createElement("span");
    name.className = "script-name";
    name.textContent = script.title.trim() || "Untitled script";
    const arrow = document.createElement("span");
    arrow.className = "script-arrow";
    arrow.textContent = script.id === state.currentId ? "→" : "";
    button.append(icon, name, arrow);
    button.addEventListener("click", () => { state.currentId = script.id; save(); render(); });
    const controls = document.createElement("div");
    controls.className = "script-actions";
    row.dataset.scriptId = script.id;
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "script-action script-drag";
    handle.textContent = "⠿";
    handle.setAttribute("aria-label", `Reorder ${script.title.trim() || "Untitled script"}, position ${index + 1} of ${state.scripts.length}`);
    handle.setAttribute("aria-describedby", "reorder-hint");
    handle.title = "Drag to reorder; use arrow keys to move";
    handle.addEventListener("keydown", event => {
      const direction = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
      if (!direction) return;
      event.preventDefault();
      moveScript(script.id, index + direction, true);
    });
    setupScriptDrag(handle, row, script.id);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "script-action";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Delete ${script.title.trim() || "Untitled script"}`);
    remove.title = `Delete ${script.title.trim() || "Untitled script"}`;
    remove.addEventListener("click", () => deleteScript(script.id, true));
    controls.append(handle, remove);
    row.append(button, controls);
    list.append(row);
    if (script.id === focusId) {
      (focusAction === "handle" ? handle : button).focus();
    }
  }
}
function setupScriptDrag(handle, row, id) {
  let drag = null;
  function targetAt(event) {
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const targetRow = target && target.closest(".script-row");
    return targetRow && $("script-list").contains(targetRow) ? targetRow : null;
  }
  function clearDrag() {
    if (drag.target) drag.target.classList.remove("script-drop-target");
    row.classList.remove("script-dragging");
  }
  handle.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, target: null, active: false };
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.active && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    drag.active = true;
    row.classList.add("script-dragging");
    const target = targetAt(event);
    if (target !== drag.target) {
      if (drag.target) drag.target.classList.remove("script-drop-target");
      drag.target = target;
      if (target) target.classList.add("script-drop-target");
    }
  });
  handle.addEventListener("pointerup", event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const target = drag.active ? targetAt(event) : null;
    clearDrag();
    drag = null;
    if (target) moveScript(id, state.scripts.findIndex(script => script.id === target.dataset.scriptId), false);
  });
  handle.addEventListener("pointercancel", event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    clearDrag();
    drag = null;
    notify("Script reorder cancelled.");
  });
  handle.addEventListener("lostpointercapture", () => {
    if (!drag) return;
    clearDrag();
    drag = null;
    notify("Script reorder cancelled.");
  });
}
function moveScript(id, destination, focusHandle) {
  const index = state.scripts.findIndex(script => script.id === id);
  if (index < 0 || destination < 0 || destination >= state.scripts.length || index === destination) return;
  const scripts = state.scripts.slice();
  scripts.splice(destination, 0, scripts.splice(index, 1)[0]);
  const next = { ...state, scripts };
  if (!save(next)) {
    notify("Script order not changed: couldn't save locally. Check browser storage or available space.");
    return;
  }
  state = next;
  renderList(focusHandle ? id : undefined, "handle");
  notify(`Moved "${scripts[destination].title.trim() || "Untitled script"}" to position ${destination + 1} of ${scripts.length}.`);
}
function deleteScript(id, focusList = false) {
  const script = state.scripts.find(item => item.id === id);
  if (!script || !confirm(`Delete "${script.title.trim() || "Untitled script"}"? This cannot be undone.`)) return;
  const scripts = state.scripts.filter(item => item.id !== id);
  if (!scripts.length) scripts.push(newScript());
  const next = { ...state, scripts, currentId: state.currentId === id ? scripts[0].id : state.currentId };
  if (!save(next)) {
    notify("Script not deleted: couldn't save locally. Check browser storage or available space.");
    return;
  }
  state = next;
  render();
  if (focusList) renderList(state.currentId, "select");
  notify(`Deleted "${script.title.trim() || "Untitled script"}".`);
}
function syncReadingSlider(slider, output, value, unit) {
  slider.value = value;
  output.textContent = `${value} ${unit}`;
  slider.setAttribute("aria-valuetext", output.textContent);
}
function renderReadingSettings() {
  syncReadingSlider($("speed"), $("speed-value"), state.speed, "px/sec");
  syncReadingSlider($("font-size"), $("font-value"), state.fontSize, "px");
  syncReadingSlider($("reading-width"), $("width-value"), state.readingWidth, "px");
}
function renderContent() {
  const script = current();
  const words = script.body.trim() ? script.body.trim().split(/\s+/).length : 0;
  $("word-count").textContent = `${words} ${words === 1 ? "word" : "words"}`;
  $("read-time").textContent = `~${words ? Math.max(1, Math.ceil(words / 130)) : 0} min read`;
  $("preview-text").textContent = script.body ? scriptLines(script.body).map(line => line.text).join("") : "Your words will appear here, ready for the moment.";
  $("preview-text").classList.toggle("mirrored", state.mirror);
  renderReadingSettings();
  $("mirror").checked = state.mirror;
  $("word-guide").checked = state.wordGuide;
  $("contrast").value = state.contrast;
  $("theme").value = state.theme;
  $("preview-text").style.maxWidth = `${state.readingWidth / 10}%`;
  $("preview-text").parentElement.dataset.contrast = state.contrast;
  if (presentation) presentation.updateSettings();
}
function render() {
  $("script-title").value = current().title;
  $("script-body").value = current().body;
  renderList();
  renderContent();
}
function addScript(title, body) {
  const script = newScript(title, body);
  state.scripts.unshift(script);
  state.currentId = script.id;
  const saved = save();
  render();
  return saved;
}
$("new-script").addEventListener("click", () => { addScript("Untitled script", ""); $("script-title").focus(); $("script-title").select(); });
$("delete-script").addEventListener("click", () => deleteScript(state.currentId));
$("script-title").addEventListener("input", (event) => { current().title = event.target.value; save(); renderList(); });
$("script-body").addEventListener("input", (event) => { current().body = event.target.value; save(); renderContent(); });
$("speed").addEventListener("input", (event) => { state.speed = Number(event.target.value); save(); renderContent(); });
$("font-size").addEventListener("input", (event) => { state.fontSize = Number(event.target.value); save(); renderContent(); });
$("mirror").addEventListener("change", (event) => { state.mirror = event.target.checked; save(); renderContent(); });
$("word-guide").addEventListener("change", (event) => { state.wordGuide = event.target.checked; save(); renderContent(); });
$("reading-width").addEventListener("input", (event) => { state.readingWidth = Number(event.target.value); save(); renderContent(); });
$("contrast").addEventListener("change", (event) => { state.contrast = event.target.value; save(); renderContent(); });
$("theme").addEventListener("change", (event) => { state.theme = OnCueTheme.normalize(event.target.value); OnCueTheme.apply(state.theme); save(); });

function downloadFile(contents, filename, type) {
  let url;
  let link;
  try {
    const blob = new Blob([contents], { type });
    if (blob.size > OnCueBackup.MAX_BYTES && type === "application/json;charset=utf-8") {
      throw new Error("The backup exceeds the 50 MiB restore limit.");
    }
    url = URL.createObjectURL(blob);
    link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    notify("Download started. Save the file somewhere safe outside browser site data.");
  } catch (error) {
    console.error("Download failed:", error);
    notify(`Couldn't start the download. ${error.message || "Check your browser download settings and try again."}`);
  } finally {
    if (link) link.remove();
    if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
function scriptFilename(title) {
  const name = title.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/[. ]+$/g, "").slice(0, 100).replace(/[. ]+$/g, "");
  return `${!name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) ? "script" : name}.txt`;
}
$("export-script").addEventListener("click", () => downloadFile(current().body, scriptFilename(current().title), "text/plain;charset=utf-8"));
$("export-backup").addEventListener("click", () => {
  try {
    downloadFile(OnCueBackup.serialize(state.scripts), "on-cue-library-backup.json", "application/json;charset=utf-8");
  } catch (error) {
    console.error("Backup creation failed:", error);
    notify("Couldn't create the backup. Free up memory or export individual scripts and try again.");
  }
});
$("restore-backup").addEventListener("click", () => $("backup-file").click());
$("backup-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const button = $("restore-backup");
  button.disabled = true;
  try {
    if (!file.size) throw new Error("The backup file is empty. Choose a valid On Cue backup.");
    if (file.size > OnCueBackup.MAX_BYTES) throw new Error("The backup exceeds the 50 MiB limit. Choose a smaller backup.");
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    } catch (error) {
      console.error("Backup file read failed:", error);
      throw new Error("Couldn't read the file as UTF-8. Choose a readable On Cue backup and try again.");
    }
    const scripts = OnCueBackup.parse(text);
    const restored = OnCueBackup.restore(state, scripts, () => crypto.randomUUID(), save);
    if (!restored) {
      notify("Backup not restored: couldn't save locally. Check browser storage or available space and try again.");
      return;
    }
    state = restored;
    render();
    notify(`Restored ${scripts.length} ${scripts.length === 1 ? "script" : "scripts"} as additions. Repeated restores add duplicates.`);
  } catch (error) {
    console.error("Backup restore failed:", error);
    notify(`Backup not restored. ${error.message || "Couldn't read the file; choose a valid UTF-8 backup and try again."}`);
  } finally {
    event.target.value = "";
    button.disabled = false;
  }
});

$("import-file").addEventListener("click", () => $("script-file").click());
function loadMammoth() {
  if (window.mammoth) return Promise.resolve(window.mammoth);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("./vendor/mammoth.browser.min.js", location.href).href;
    script.onload = () => window.mammoth ? resolve(window.mammoth) : reject(new Error("Word parser did not load"));
    script.onerror = () => { script.remove(); reject(new Error("Word parser did not load")); };
    document.head.append(script);
  });
}
async function extractPdf(file) {
  const pdfjs = await import("./vendor/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdf.worker.mjs", location.href).href;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  try {
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => (item.str || "") + (item.hasEOL ? "\n" : " ")).join("").trim());
      page.cleanup();
    }
    return pages.join("\n\n").trim();
  } finally {
    await pdf.destroy();
  }
}
$("script-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const button = $("import-file");
  button.disabled = true;
  button.textContent = "Reading file…";
  const extension = file.name.split(".").pop().toLowerCase();
  try {
    let text;
    if (extension === "pdf") {
      text = await extractPdf(file);
    } else if (extension === "docx") {
      const mammoth = await loadMammoth();
      text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    } else if (["txt", "md", "markdown"].includes(extension)) {
      text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    } else if (extension === "doc") {
      notify("Older .doc files aren't supported. Save the document as .docx and import it again.");
      return;
    } else {
      notify("Unsupported file type. Choose a PDF, DOCX, TXT, or Markdown file.");
      return;
    }
    if (!text.trim()) {
      notify(extension === "pdf" ? "No extractable text found. This may be a scanned or image-only PDF; OCR is not supported." : "No text found in this file. Nothing was imported.");
      return;
    }
    const saved = addScript(file.name.replace(/\.[^.]+$/, "") || "Imported script", text);
    notify(saved ? "File imported as a new editable script." : "File imported, but couldn't save locally. Your changes are only in memory.");
  } catch (error) {
    console.error("File import failed:", error);
    if (extension === "pdf") notify(error.name === "PasswordException" ? "This PDF is password-protected. Unlock it before importing." : "Couldn't read this PDF. Check that the file is a valid, readable PDF.");
    else if (extension === "docx") notify("Couldn't read this Word document. Check that it's a valid, unlocked .docx file.");
    else notify("Couldn't read this file. Make sure it is valid UTF-8 text.");
  } finally {
    event.target.value = "";
    button.disabled = false;
    button.textContent = "↑  Import file";
  }
});

function scriptLines(text) {
  return text.split(/(\r\n|\r|\n)/).map(line => {
    const heading = /^( {0,3})#{1,6}[ \t]+(.+?)[ \t]*$/.exec(line);
    if (!heading) return { text: line, cue: false };
    const title = heading[2].replace(/[ \t]+#+[ \t]*$/, "").trim();
    return title ? { text: heading[1] + title, cue: true } : { text: line, cue: false };
  });
}

function openPresenter() {
  if (presentation) return;
  createPresenter(window, false);
}
function createPresenter(targetWindow, isPip, previousPosition = 0, timer = new PresenterTimer(), independentTimer = false, wasPlaying = false) {
  const doc = targetWindow.document;
  let pipStyle = null;
  if (isPip) {
    doc.title = "On Cue — Always on top";
    doc.body.className = "pip-body";
    pipStyle = doc.createElement("link");
    pipStyle.rel = "stylesheet";
    pipStyle.href = new URL("styles.css", location.href).href;
    doc.head.append(pipStyle);
  }
  const root = doc.createElement("section");
  root.className = "presenter";
  root.setAttribute("aria-label", "Teleprompter presentation");
  root.innerHTML = `<div class="presenter-header"><span class="presenter-chip">${isPip ? "ALWAYS ON TOP" : "PRESENTING"}</span><span class="presenter-title"></span><button class="pip-button" type="button">Always on top ↗</button><button class="close-button" type="button">Close ✕</button></div><div class="presenter-timer" aria-label="Presenter timer"><div class="timer-main"><span class="timer-label">Elapsed</span><span class="timer-display" aria-label="Elapsed time">00:00:00</span><button class="timer-toggle" type="button">Start timer</button><button class="timer-reset" type="button">Reset timer</button><span class="timer-expired" role="status"></span></div><details class="timer-settings"><summary>Timer settings</summary><form class="timer-form" novalidate><span>Countdown duration</span><label>Hours <input class="timer-hours" type="text" inputmode="numeric" value="0" size="4"></label><label>Minutes <input class="timer-minutes" type="text" inputmode="numeric" value="0" size="2"></label><label>Seconds <input class="timer-seconds" type="text" inputmode="numeric" value="0" size="2"></label><button type="submit">Set countdown</button><button class="timer-elapsed" type="button">Use elapsed</button><span class="timer-error" role="status" id="timer-error"></span></form></details></div><div class="presenter-scroll" tabindex="0" aria-label="Scroll script"><div class="presenter-copy"></div></div><div class="presenter-footer"><div class="presenter-controls"><button class="presenter-play" type="button">▶ Play</button><button class="restart-button" type="button">↺ Restart</button><label>Speed <input class="presenter-speed" type="range" min="10" max="150" step="5"></label><label>Size <input class="presenter-size" type="range" min="24" max="96" step="2"></label><label>Width <input class="presenter-width" type="range" min="400" max="1400" step="50"></label><label>Contrast <select class="presenter-contrast"><option value="standard">Standard</option><option value="high">High contrast</option></select></label><button class="mirror-button" type="button"></button><button class="guide-button" type="button"></button></div><span class="presenter-help">SPACE play / pause · ↑↓ speed · R restart · ESC close</span><span class="presenter-message" role="status"></span></div>`;
  const timerMode = doc.createElement("label");
  timerMode.className = "timer-mode";
  timerMode.innerHTML = '<input class="timer-independent" type="checkbox"> Control timer independently of playback';
  root.querySelector(".presenter-timer").insertBefore(timerMode, root.querySelector(".timer-settings"));
  (isPip ? doc.body : $("presenter-host")).append(root);
  const scroll = root.querySelector(".presenter-scroll");
  const copy = root.querySelector(".presenter-copy");
  const play = root.querySelector(".presenter-play");
  const speed = root.querySelector(".presenter-speed");
  const size = root.querySelector(".presenter-size");
  const width = root.querySelector(".presenter-width");
  const sliderOutputs = [speed, size, width].map(slider => {
    const output = doc.createElement("output");
    output.className = "presenter-value";
    output.setAttribute("aria-hidden", "true");
    slider.parentElement.classList.add("presenter-slider");
    slider.parentElement.append(output);
    return output;
  });
  const contrast = root.querySelector(".presenter-contrast");
  const mirror = root.querySelector(".mirror-button");
  const guideButton = root.querySelector(".guide-button");
  const controls = root.querySelector(".presenter-controls");
  const cueControls = doc.createElement("div");
  cueControls.className = "cue-controls";
  cueControls.innerHTML = '<button class="cue-previous" type="button">← Previous cue</button><button class="cue-next" type="button">Next cue →</button><span class="cue-status" role="status"></span>';
  root.querySelector(".presenter-footer").insertBefore(cueControls, controls);
  const clickerSettings = doc.createElement("details");
  clickerSettings.className = "clicker-settings";
  clickerSettings.innerHTML = '<summary>Clicker keys</summary><p>Choose a control, then press a key on your clicker or keyboard.</p><button class="bind-previous" type="button"></button> <button class="bind-next" type="button"></button><span class="binding-message" role="status"></span>';
  controls.append(clickerSettings);
  const wakeStatus = doc.createElement("span");
  wakeStatus.className = "wake-status";
  wakeStatus.setAttribute("role", "status");
  root.querySelector(".presenter-footer").append(wakeStatus);
  const moreControls = doc.createElement("button");
  moreControls.type = "button";
  moreControls.className = "mobile-controls-toggle";
  moreControls.textContent = "More controls";
  moreControls.setAttribute("aria-expanded", "false");
  controls.insertBefore(moreControls, root.querySelector(".presenter-speed").parentElement);
  moreControls.addEventListener("click", () => {
    const expanded = controls.classList.toggle("mobile-expanded");
    moreControls.setAttribute("aria-expanded", String(expanded));
    moreControls.textContent = expanded ? "Fewer controls" : "More controls";
  });
  const pip = root.querySelector(".pip-button");
  const message = root.querySelector(".presenter-message");
  const timerLabel = root.querySelector(".timer-label");
  const timerDisplay = root.querySelector(".timer-display");
  const timerToggle = root.querySelector(".timer-toggle");
  const timerIndependent = timerMode.querySelector(".timer-independent");
  const timerReset = root.querySelector(".timer-reset");
  const timerExpired = root.querySelector(".timer-expired");
  const timerError = root.querySelector(".timer-error");
  const timerInputs = [".timer-hours", ".timer-minutes", ".timer-seconds"].map(selector => root.querySelector(selector));
  let playing = wasPlaying;
  timerIndependent.checked = independentTimer;
  if (timer.duration !== null) {
    const seconds = timer.duration / 1000;
    timerInputs[0].value = Math.floor(seconds / 3600);
    timerInputs[1].value = Math.floor(seconds / 60) % 60;
    timerInputs[2].value = seconds % 60;
  }
  function renderTimer() {
    const current = timer.read();
    const countdown = current.duration !== null;
    const total = countdown ? Math.ceil((current.duration - current.elapsed) / 1000) : Math.floor(current.elapsed / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(total / 60) % 60;
    const seconds = total % 60;
    timerLabel.textContent = countdown ? "Remaining" : "Elapsed";
    timerDisplay.textContent = [hours, minutes, seconds].map(value => String(value).padStart(2, "0")).join(":");
    timerDisplay.setAttribute("aria-label", `${countdown ? "Remaining" : "Elapsed"} time ${hours} hours ${minutes} minutes ${seconds} seconds`);
    timerToggle.textContent = current.running ? "Pause timer" : current.elapsed ? "Resume timer" : "Start timer";
    timerToggle.disabled = current.expired;
    timerToggle.hidden = !independentTimer;
    timerReset.textContent = countdown ? "Reset to duration" : "Reset to zero";
    const expiryMessage = current.expired ? "Time is up" : "";
    if (timerExpired.textContent !== expiryMessage) timerExpired.textContent = expiryMessage;
  }
  function clearTimerError() {
    timerError.textContent = "";
    timerInputs.forEach(input => { input.removeAttribute("aria-invalid"); input.removeAttribute("aria-describedby"); });
  }
  function syncTimerToPlayback() {
    if (!independentTimer) {
      if (playing) timer.start();
      else timer.pause();
    }
    renderTimer();
  }
  timerIndependent.addEventListener("change", () => {
    independentTimer = timerIndependent.checked;
    syncTimerToPlayback();
  });
  timerToggle.addEventListener("click", () => {
    if (timer.read().running) timer.pause();
    else timer.start();
    renderTimer();
  });
  timerReset.addEventListener("click", () => { timer.reset(); syncTimerToPlayback(); });
  root.querySelector(".timer-elapsed").addEventListener("click", () => {
    timer.configure(null);
    clearTimerError();
    syncTimerToPlayback();
  });
  root.querySelector(".timer-form").addEventListener("submit", event => {
    event.preventDefault();
    const values = timerInputs.map(input => input.value.trim());
    const numbers = values.map(Number);
    if (values.some(value => !/^\d+$/.test(value)) || numbers[0] > 9999 || numbers[1] > 59 || numbers[2] > 59 || numbers.every(value => value === 0)) {
      timerInputs.forEach(input => { input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", "timer-error"); });
      timerError.textContent = "Enter a nonzero duration: hours 0–9999, minutes and seconds 0–59.";
      return;
    }
    timer.configure((numbers[0] * 3600 + numbers[1] * 60 + numbers[2]) * 1000);
    clearTimerError();
    syncTimerToPlayback();
  });
  renderTimer();
  const timerInterval = targetWindow.setInterval(renderTimer, 250);
  root.querySelector(".presenter-title").textContent = current().title.trim() || "Untitled script";
  const scriptText = current().body || "Your script is empty. Close the presenter to add your words.";
  const guide = doc.createElement("div");
  guide.className = "reading-guide";
  guide.setAttribute("aria-hidden", "true");
  root.insertBefore(guide, scroll);
  let lastTime = null;
  let frame = 0;
  let position = typeof previousPosition === "number" ? previousPosition : previousPosition.position;
  let closed = false;
  let lines = [];
  let activeWord = null;
  const cues = [];
  let binding = null;
  let anchor = typeof previousPosition === "object" ? previousPosition.anchor : null;
  const visualViewport = !isPip ? targetWindow.visualViewport : null;
  function fitViewport() {
    if (visualViewport) {
      root.style.top = `${visualViewport.offsetTop}px`;
      root.style.left = `${visualViewport.offsetLeft}px`;
      root.style.width = `${visualViewport.width}px`;
      root.style.height = `${visualViewport.height}px`;
    }
    layoutWords();
  }
  function layoutWords() {
    if (Math.abs(scroll.scrollTop - position) > 1) {
      position = scroll.scrollTop;
      updateWord();
    }
    guide.style.top = `${scroll.offsetTop + scroll.clientHeight * 0.35}px`;
    lines = [];
    const scrollTop = scroll.getBoundingClientRect().top;
    for (const word of copy.querySelectorAll(".guide-word")) {
      const top = word.getBoundingClientRect().top - scrollTop + scroll.scrollTop;
      let line = lines[lines.length - 1];
      if (!line || Math.abs(line.top - top) > 2) {
        line = { top, words: [] };
        lines.push(line);
      }
      line.words.push(word);
    }
    if (anchor) {
      const line = lines.find(item => item.words.includes(anchor.word));
      if (line) {
        scroll.scrollTop = line.top + anchor.offset - scroll.clientHeight * 0.35;
        position = scroll.scrollTop;
      }
    }
    updateWord();
  }
  function updateWord() {
    if (!lines.length) return;
    const target = scroll.scrollTop + scroll.clientHeight * 0.35;
    let index = 0;
    while (index < lines.length - 1 && target >= (lines[index].top + lines[index + 1].top) / 2) index++;
    const line = lines[index];
    anchor = { word: line.words[0], offset: target - line.top };
    const currentCue = cues.reduce((found, cue, cueIndex) => cueTop(cue) <= target + 2 ? cueIndex : found, -1);
    const cueStatus = cues.length ? (currentCue < 0 ? `Before first cue · ${cues.length} total` : `Cue ${currentCue + 1} of ${cues.length}: ${cues[currentCue].title}`) : "No section cues";
    const status = root.querySelector(".cue-status");
    if (status.textContent !== cueStatus) status.textContent = cueStatus;
    if (!state.wordGuide) return;
    const before = index ? (lines[index - 1].top + line.top) / 2 : line.top - 20;
    const after = index + 1 < lines.length ? (line.top + lines[index + 1].top) / 2 : line.top + 20;
    const fraction = Math.max(0, Math.min(0.999999, (target - before) / (after - before)));
    const word = line.words[Math.floor(fraction * line.words.length)];
    if (word !== activeWord) {
      if (activeWord) activeWord.classList.remove("active-word");
      word.classList.add("active-word");
      activeWord = word;
    }
  }
  function renderWords() {
    activeWord = null;
    lines = [];
    copy.replaceChildren();
    const fragment = doc.createDocumentFragment();
    for (const line of scriptLines(scriptText)) {
      let firstWord = null;
      for (const part of line.text.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) fragment.append(doc.createTextNode(part));
        else {
          const word = doc.createElement("span");
          word.className = "guide-word";
          word.textContent = part;
          if (!firstWord) firstWord = word;
          fragment.append(word);
        }
      }
      if (line.cue && firstWord) cues.push({ word: firstWord, title: line.text.trim() });
    }
    copy.append(fragment);
    root.querySelector(".cue-previous").disabled = !cues.length;
    root.querySelector(".cue-next").disabled = !cues.length;
    if (!cues.length) root.querySelector(".cue-status").textContent = "No section cues";
    layoutWords();
  }
  function cueTop(cue) {
    return cue.word.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop;
  }
  function jumpCue(direction) {
    const target = scroll.scrollTop + scroll.clientHeight * 0.35;
    const tops = cues.map(cueTop);
    let index;
    if (direction > 0) index = tops.findIndex(top => top > target + 2);
    else {
      index = tops.length - 1;
      while (index >= 0 && tops[index] >= target - 2) index--;
    }
    if (index < 0) return;
    scroll.scrollTop = tops[index] - scroll.clientHeight * 0.35;
    position = scroll.scrollTop;
    updateWord();
  }
  const wakeDocument = window.document;
  const wakeApi = window.navigator && window.navigator.wakeLock;
  let wakeLock = null;
  let wakePending = false;
  let wakeGeneration = 0;
  function releaseWakeLock() {
    wakeGeneration++;
    const lock = wakeLock;
    wakeLock = null;
    if (lock) lock.release().catch(error => console.error("Could not release screen wake lock:", error));
  }
  async function acquireWakeLock() {
    if (!wakeApi) {
      wakeStatus.textContent = "Screen wake lock unavailable; keep the display awake in your device settings.";
      return;
    }
    if (closed || !playing || wakeDocument.visibilityState === "hidden" || wakeLock || wakePending) return;
    wakePending = true;
    const generation = wakeGeneration;
    try {
      const lock = await wakeApi.request("screen");
      if (generation !== wakeGeneration || closed || !playing || wakeDocument.visibilityState === "hidden") {
        await lock.release();
      } else {
        wakeLock = lock;
        wakeStatus.textContent = "Display stays awake while playing.";
        lock.addEventListener("release", () => {
          if (wakeLock === lock) {
            wakeLock = null;
            if (playing && !closed) wakeStatus.textContent = "Screen wake lock released; the display may sleep.";
          }
        });
      }
    } catch (error) {
      console.error("Could not acquire screen wake lock:", error);
      if (!closed && playing && generation === wakeGeneration) wakeStatus.textContent = "Could not keep the display awake; check browser and device settings.";
    } finally {
      wakePending = false;
      if (generation !== wakeGeneration && !closed && playing && wakeDocument.visibilityState !== "hidden") acquireWakeLock();
    }
  }
  function onVisibilityChange() {
    if (wakeDocument.visibilityState === "hidden") releaseWakeLock();
    else if (playing) acquireWakeLock();
  }
  function syncWakeLock() {
    if (playing) acquireWakeLock();
    else {
      releaseWakeLock();
      wakeStatus.textContent = wakeApi ? "" : "Screen wake lock unavailable; keep the display awake in your device settings.";
    }
  }
  function sync() {
    copy.style.fontSize = `${state.fontSize}px`;
    copy.style.maxWidth = `${state.readingWidth}px`;
    root.dataset.contrast = state.contrast;
    copy.classList.toggle("mirrored", state.mirror);
    syncReadingSlider(speed, sliderOutputs[0], state.speed, "px/sec");
    syncReadingSlider(size, sliderOutputs[1], state.fontSize, "px");
    syncReadingSlider(width, sliderOutputs[2], state.readingWidth, "px");
    renderReadingSettings();
    contrast.value = state.contrast;
    mirror.textContent = state.mirror ? "Mirror on" : "Mirror off";
    mirror.setAttribute("aria-pressed", String(state.mirror));
    guideButton.textContent = state.wordGuide ? "Word guide on" : "Word guide off";
    guideButton.setAttribute("aria-pressed", String(state.wordGuide));
    guide.hidden = !state.wordGuide;
    play.textContent = playing ? "Ⅱ Pause" : "▶ Play";
  }
  function tick(time) {
    if (!playing || closed) return;
    if (lastTime !== null) {
      position += Math.min(time - lastTime, 100) * state.speed / 1000;
      scroll.scrollTop = position;
      if (position >= scroll.scrollHeight - scroll.clientHeight) { playing = false; syncWakeLock(); syncTimerToPlayback(); sync(); return; }
    }
    lastTime = time;
    frame = targetWindow.requestAnimationFrame(tick);
  }
  function toggle() {
    playing = !playing;
    if (playing && scroll.scrollTop >= scroll.scrollHeight - scroll.clientHeight - 1) { scroll.scrollTop = 0; position = 0; }
    lastTime = null;
    if (playing) frame = targetWindow.requestAnimationFrame(tick);
    else targetWindow.cancelAnimationFrame(frame);
    syncWakeLock();
    syncTimerToPlayback();
    sync();
  }
  function close() {
    if (closed) return;
    closed = true;
    playing = false;
    releaseWakeLock();
    wakeDocument.removeEventListener("visibilitychange", onVisibilityChange);
    targetWindow.cancelAnimationFrame(frame);
    targetWindow.clearInterval(timerInterval);
    doc.removeEventListener("keydown", onKey);
    targetWindow.removeEventListener("resize", fitViewport);
    targetWindow.removeEventListener("pagehide", close);
    if (visualViewport) {
      visualViewport.removeEventListener("resize", fitViewport);
      visualViewport.removeEventListener("scroll", fitViewport);
    }
    if (resizeObserver) resizeObserver.disconnect();
    root.remove();
    presentation = null;
    if (isPip && !targetWindow.closed) targetWindow.close();
    renderContent();
  }
  function onKey(event) {
    if (binding) {
      event.preventDefault();
      if (event.code === "Escape") {
        binding = null;
        clickerSettings.querySelector(".binding-message").textContent = "Key assignment cancelled.";
      } else if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !validClickerCode(event.code) || event.key.toLowerCase() === "r") {
        clickerSettings.querySelector(".binding-message").textContent = "Choose an unmodified key that is not reserved for presenter controls.";
      } else if (event.code === state[binding === "previousCueKey" ? "nextCueKey" : "previousCueKey"]) {
        clickerSettings.querySelector(".binding-message").textContent = "Choose a different key for each cue control.";
      } else {
        state[binding] = event.code;
        binding = null;
        save();
        renderBindings();
        clickerSettings.querySelector(".binding-message").textContent = "Clicker key saved.";
      }
      return;
    }
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.target.closest("input, select, textarea, [contenteditable]:not([contenteditable='false'])") || (event.code === "Space" && event.target.closest("button, summary"))) return;
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (event.key.toLowerCase() === "r") { event.preventDefault(); scroll.scrollTop = 0; position = 0; updateWord(); }
    else if (event.code === state.previousCueKey || event.code === state.nextCueKey) {
      event.preventDefault();
      if (!event.repeat) jumpCue(event.code === state.nextCueKey ? 1 : -1);
      return;
    }
    else if (event.code === "Space") { event.preventDefault(); toggle(); }
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault(); state.speed = Math.max(10, Math.min(150, state.speed + (event.key === "ArrowUp" ? 5 : -5))); save(); sync();
    }
  }
  root.querySelector(".close-button").addEventListener("click", close);
  function renderBindings() {
    clickerSettings.querySelector(".bind-previous").textContent = `Previous cue: ${state.previousCueKey}`;
    clickerSettings.querySelector(".bind-next").textContent = `Next cue: ${state.nextCueKey}`;
  }
  for (const [selector, key] of [[".bind-previous", "previousCueKey"], [".bind-next", "nextCueKey"]]) {
    clickerSettings.querySelector(selector).addEventListener("click", () => {
      binding = key;
      clickerSettings.querySelector(".binding-message").textContent = "Press a key to assign it, or Escape to cancel.";
    });
  }
  clickerSettings.addEventListener("toggle", () => { if (!clickerSettings.open) binding = null; });
  root.querySelector(".cue-previous").addEventListener("click", () => jumpCue(-1));
  root.querySelector(".cue-next").addEventListener("click", () => jumpCue(1));
  play.addEventListener("click", toggle);
  root.querySelector(".restart-button").addEventListener("click", () => { scroll.scrollTop = 0; position = 0; updateWord(); });
  scroll.addEventListener("scroll", () => {
    if (Math.abs(scroll.scrollTop - position) > 1) position = scroll.scrollTop;
    updateWord();
  });
  speed.addEventListener("input", () => { state.speed = Number(speed.value); save(); sync(); });
  size.addEventListener("input", () => { state.fontSize = Number(size.value); save(); sync(); layoutWords(); });
  width.addEventListener("input", () => { state.readingWidth = Number(width.value); save(); sync(); layoutWords(); });
  contrast.addEventListener("change", () => { state.contrast = contrast.value; save(); sync(); });
  mirror.addEventListener("click", () => { state.mirror = !state.mirror; save(); sync(); layoutWords(); });
  guideButton.addEventListener("click", () => {
    state.wordGuide = !state.wordGuide;
    if (!state.wordGuide && activeWord) { activeWord.classList.remove("active-word"); activeWord = null; }
    save(); sync(); layoutWords();
  });
  if (isPip) {
    pip.remove();
  } else {
    if (!("documentPictureInPicture" in window)) {
      pip.textContent = "Always on top unavailable";
      pip.addEventListener("click", () => { message.textContent = "Always on top requires Document Picture-in-Picture in a supported Chrome or Edge browser."; });
    } else {
      let openingPip = false;
      pip.addEventListener("click", async () => {
        if (openingPip) return;
        openingPip = true;
        pip.disabled = true;
        try {
          const pipWindow = await window.documentPictureInPicture.requestWindow({ width: 650, height: 480 });
          if (closed) { pipWindow.close(); return; }
          const words = [...copy.querySelectorAll(".guide-word")];
          const oldPosition = { position: scroll.scrollTop, anchorIndex: anchor ? words.indexOf(anchor.word) : -1, anchorOffset: anchor ? anchor.offset : 0 };
          const oldPlaying = playing;
          close();
          createPresenter(pipWindow, true, oldPosition, timer, independentTimer, oldPlaying);
        } catch (error) {
          console.error("Could not open always-on-top window:", error);
          message.textContent = "Could not open the always-on-top window. Check your browser settings and try again.";
        } finally {
          openingPip = false;
          pip.disabled = false;
        }
      });
    }
  }
  doc.addEventListener("keydown", onKey);
  wakeDocument.addEventListener("visibilitychange", onVisibilityChange);
  targetWindow.addEventListener("pagehide", close, { once: true });
  targetWindow.addEventListener("resize", fitViewport);
  if (visualViewport) {
    visualViewport.addEventListener("resize", fitViewport);
    visualViewport.addEventListener("scroll", fitViewport);
  }
  const resizeObserver = targetWindow.ResizeObserver ? new targetWindow.ResizeObserver(layoutWords) : null;
  if (resizeObserver) { resizeObserver.observe(scroll); resizeObserver.observe(copy); }
  presentation = { close, updateSettings() { sync(); layoutWords(); } };
  renderBindings();
  syncWakeLock();
  sync();
  renderWords();
  fitViewport();
  function restorePosition() {
    if (closed) return;
    if (typeof previousPosition === "object" && previousPosition.anchorIndex >= 0) {
      const word = copy.querySelectorAll(".guide-word")[previousPosition.anchorIndex];
      if (word) anchor = { word, offset: previousPosition.anchorOffset };
      position = scroll.scrollTop;
      layoutWords();
    } else {
      scroll.scrollTop = position;
      updateWord();
    }
  }
  restorePosition();
  if (pipStyle) {
    pipStyle.addEventListener("load", restorePosition, { once: true });
    pipStyle.addEventListener("error", () => { message.textContent = "Could not load presenter styles in the always-on-top window."; }, { once: true });
  }
  if (playing) frame = targetWindow.requestAnimationFrame(tick);
  scroll.focus();
}
$("present").addEventListener("click", openPresenter);
$("present-top").addEventListener("click", openPresenter);
render();
save();
if (!storageAvailable) notify("Couldn't access saved scripts. Changes will not be saved in this browser session.");
