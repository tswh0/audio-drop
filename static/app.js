const form = document.getElementById('convert');
const format = form.elements.format;
const quality = form.elements.quality;
const urlInput = form.elements.url;
const pasteButton = form.querySelector('.paste');
const qualityField = quality.closest('label');
const button = document.getElementById('convert-button');
const metaForm = document.getElementById('meta');
const progress = document.querySelector('.progress');
const bar = progress.querySelector('.bar');
const fill = bar.firstElementChild;
const label = progress.querySelector('.phase-label');
const value = progress.querySelector('.phase-value');
const saveLink = document.querySelector('.save-link');
const notice = document.querySelector('.notice');
const versionBadge = document.querySelector('.version');

const JOB_KEY = 'audio-drop:job';
const FORMAT_KEY = 'audio-drop:format';
const QUALITY_KEY = 'audio-drop:quality';

const STRINGS = {
  de: {
    subtitle: 'YouTube-Link rein, Format wählen, getaggte Audiodatei raus.',
    link: 'YouTube-Link',
    format: 'Format',
    format_original: 'Original (keine Neukodierung)',
    quality: 'Qualität',
    source: 'Original',
    convert: 'Konvertieren',
    paste: 'Einfügen',
    paste_empty: 'Zwischenablage ist leer.',
    paste_failed: 'Zwischenablage nicht verfügbar – bitte manuell einfügen.',
    progress_label: 'Konvertierungsfortschritt',
    starting: 'Wird gestartet …',
    ready_download: 'Fertig. Download startet.',
    ready_edit: 'Fertig. Metadaten prüfen und herunterladen.',
    save_file: 'Datei speichern',
    meta_title: 'Titel',
    meta_artist: 'Künstler',
    meta_album: 'Album',
    download: 'Herunterladen',
    job_gone: 'Der Auftrag ist nicht mehr vorhanden. Bitte erneut versuchen.',
    unreachable: 'Server nicht erreichbar.',
    request_failed: 'Anfrage fehlgeschlagen.',
  },
  en: {
    subtitle: 'Drop a YouTube link, pick a format, take the tagged file.',
    link: 'YouTube link',
    format: 'Format',
    format_original: 'Original (no re-encode)',
    quality: 'Quality',
    source: 'Source',
    convert: 'Convert',
    paste: 'Paste',
    paste_empty: 'Clipboard is empty.',
    paste_failed: 'Clipboard unavailable — paste manually.',
    progress_label: 'Conversion progress',
    starting: 'Starting …',
    ready_download: 'Ready. Your download starts now.',
    ready_edit: 'Ready. Check the metadata and download.',
    save_file: 'Save file',
    meta_title: 'Title',
    meta_artist: 'Artist',
    meta_album: 'Album',
    download: 'Download',
    job_gone: 'The job is gone. Try again.',
    unreachable: 'Could not reach the server.',
    request_failed: 'Request failed.',
  },
};

const QUALITIES = {
  original: [],
  mp3: [320, 256, 192, 128],
  m4a: [256, 192, 128],
  opus: [192, 160, 128, 96],
};

let language = document.documentElement.lang === 'en' ? 'en' : 'de';
let expert = false;

function ui(key) {
  return STRINGS[language][key] || STRINGS.de[key] || key;
}

function applyLanguage() {
  document.documentElement.lang = language;
  bar.setAttribute('aria-label', ui('progress_label'));
  document.querySelectorAll('[data-i18n]').forEach((element) => {
    const text = STRINGS[language][element.dataset.i18n];
    if (text) element.textContent = text;
  });
}

function syncQuality() {
  const values = QUALITIES[format.value] || [];
  let saved = null;
  try {
    saved = localStorage.getItem(QUALITY_KEY);
  } catch {}
  quality.replaceChildren(
    ...(values.length
      ? values.map((points) => new Option(`${points} kbps`, points))
      : [new Option(ui('source'), '')])
  );
  if (saved && values.includes(Number(saved))) quality.value = saved;
  quality.disabled = values.length === 0;
  qualityField.hidden = !expert || values.length === 0;
}

function setProgress(percent, text) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent || 0)));
  fill.style.width = `${clamped}%`;
  bar.setAttribute('aria-valuenow', clamped);
  value.textContent = `${clamped}%`;
  if (text !== undefined) label.textContent = text;
}

function clearJob() {
  try {
    sessionStorage.removeItem(JOB_KEY);
  } catch {}
}

function reset() {
  clearJob();
  button.disabled = false;
  progress.hidden = true;
  saveLink.hidden = true;
  metaForm.hidden = true;
  fill.style.width = '0%';
  delete document.body.dataset.state;
}

function showNotice(message) {
  notice.textContent = message;
  notice.hidden = false;
}

function fail(message) {
  reset();
  showNotice(message);
}

async function poll(id, failures = 0) {
  let job;
  try {
    const response = await fetch(`/api/job/${id}`, { cache: 'no-store' });
    if (response.status === 404) return fail(ui('job_gone'));
    if (!response.ok) throw new Error(ui('request_failed'));
    job = await response.json();
  } catch {
    if (failures < 3) return setTimeout(() => poll(id, failures + 1), 1500);
    return fail(ui('unreachable'));
  }

  if (job.status === 'error') return fail(job.error || ui('request_failed'));

  setProgress(job.progress, job.phase || ui('starting'));

  if (job.status === 'ready') {
    clearJob();
    document.body.dataset.state = 'ready';
    button.disabled = false;
    if (expert) {
      metaForm.action = `/api/job/${id}/download`;
      metaForm.elements.title.value = job.title || '';
      metaForm.elements.artist.value = job.artist || '';
      metaForm.elements.album.value = job.album || '';
      metaForm.hidden = false;
      setProgress(100, ui('ready_edit'));
      metaForm.scrollIntoView({ block: 'nearest' });
      metaForm.elements.title.focus();
    } else {
      const fileUrl = `/api/job/${id}/file`;
      saveLink.href = fileUrl;
      if (job.filename) saveLink.download = job.filename;
      saveLink.hidden = false;
      setProgress(100, ui('ready_download'));
      window.location.assign(fileUrl);
    }
    return;
  }

  setTimeout(() => poll(id, 0), 700);
}

try {
  const savedFormat = localStorage.getItem(FORMAT_KEY);
  if (savedFormat && Object.hasOwn(QUALITIES, savedFormat)) format.value = savedFormat;
} catch {}

format.addEventListener('change', () => {
  try {
    localStorage.setItem(FORMAT_KEY, format.value);
  } catch {}
  syncQuality();
});

quality.addEventListener('change', () => {
  try {
    localStorage.setItem(QUALITY_KEY, quality.value);
  } catch {}
});

syncQuality();

pasteButton.addEventListener('click', async () => {
  if (!navigator.clipboard?.readText) {
    urlInput.focus();
    return showNotice(ui('paste_failed'));
  }

  try {
    const text = (await navigator.clipboard.readText()).trim();
    if (!text) return showNotice(ui('paste_empty'));
    urlInput.value = text;
    notice.hidden = true;
    urlInput.focus();
  } catch {
    urlInput.focus();
    showNotice(ui('paste_failed'));
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  notice.hidden = true;
  saveLink.hidden = true;
  metaForm.hidden = true;
  progress.hidden = false;
  document.body.dataset.state = 'working';
  setProgress(0, ui('starting'));
  button.disabled = true;

  let response;
  try {
    response = await fetch('/api/convert', { method: 'POST', body: new FormData(form) });
  } catch {
    return fail(ui('unreachable'));
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) return fail(data.error || ui('request_failed'));

  try {
    sessionStorage.setItem(JOB_KEY, data.id);
  } catch {}
  poll(data.id);
});

(async () => {
  try {
    const response = await fetch('/api/config', { cache: 'no-store' });
    if (response.ok) {
      const config = await response.json();
      expert = Boolean(config.expert);
      language = config.language === 'en' ? 'en' : 'de';
      if (config.version) {
        versionBadge.textContent = config.version;
        versionBadge.hidden = false;
      }
    }
  } catch {}
  applyLanguage();
  syncQuality();
  try {
    const pending = sessionStorage.getItem(JOB_KEY);
    if (pending) {
      progress.hidden = false;
      document.body.dataset.state = 'working';
      button.disabled = true;
      poll(pending);
    }
  } catch {}
})();
