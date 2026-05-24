// WikiVoice PWA — Voice-to-Wiki recorder
// Sends voice notes to Telegram bot with /wikisave caption

const $ = (id) => document.getElementById(id);

// State
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let timerInterval = null;
let startTime = 0;

// DOM
const recordBtn = $('recordBtn');
const recordIcon = $('recordIcon');
const status = $('status');
const timer = $('timer');
const hint = $('hint');
const lastSave = $('lastSave');
const setupOverlay = $('setupOverlay');
const setupBtn = $('setupBtn');
const tokenInput = $('tokenInput');
const chatIdInput = $('chatIdInput');

// Config
function getConfig() {
  const token = localStorage.getItem('wv_token');
  const chatId = localStorage.getItem('wv_chatId');
  return token && chatId ? { token, chatId } : null;
}

function saveConfig(token, chatId) {
  localStorage.setItem('wv_token', token);
  localStorage.setItem('wv_chatId', chatId);
}

// Init
function init() {
  const cfg = getConfig();
  if (!cfg) {
    setupOverlay.classList.remove('hidden');
  } else {
    setupOverlay.classList.add('hidden');
  }

  // Load last save info
  const saved = localStorage.getItem('wv_lastSave');
  if (saved) lastSave.textContent = saved;

  recordBtn.addEventListener('click', toggleRecording);
  setupBtn.addEventListener('click', handleSetup);
}

function handleSetup() {
  const token = tokenInput.value.trim();
  const chatId = chatIdInput.value.trim();
  if (!token || !chatId) return;
  saveConfig(token, chatId);
  setupOverlay.classList.add('hidden');
}

// Recording
async function toggleRecording() {
  if (isRecording) {
    stopRecording();
  } else {
    await startRecording();
  }
}

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    // Prefer ogg/opus (Telegram native), fallback to webm/opus
    const mimeType = MediaRecorder.isTypeSupported('audio/ogg; codecs=opus')
      ? 'audio/ogg; codecs=opus'
      : 'audio/webm; codecs=opus';

    mediaRecorder = new MediaRecorder(stream, { mimeType });
    audioChunks = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      // Stop all tracks
      stream.getTracks().forEach(t => t.stop());

      const ext = mimeType.includes('ogg') ? 'ogg' : 'webm';
      const blob = new Blob(audioChunks, { type: mimeType });
      await sendToTelegram(blob, ext);
    };

    mediaRecorder.start(250); // collect chunks every 250ms
    isRecording = true;

    // UI updates
    recordBtn.classList.add('recording');
    status.textContent = 'Recording...';
    status.className = 'status recording';
    timer.className = 'timer active';
    hint.textContent = 'Tap to stop';

    // Haptic feedback
    if (navigator.vibrate) navigator.vibrate(50);

    // Timer
    startTime = Date.now();
    timerInterval = setInterval(updateTimer, 100);
  } catch (err) {
    status.textContent = 'Microphone access denied';
    status.className = 'status error';
    console.error('Mic error:', err);
  }
}

function stopRecording() {
  if (!mediaRecorder || mediaRecorder.state === 'inactive') return;

  mediaRecorder.stop();
  isRecording = false;

  // UI
  recordBtn.classList.remove('recording');
  clearInterval(timerInterval);

  // Haptic
  if (navigator.vibrate) navigator.vibrate([30, 30, 30]);
}

function updateTimer() {
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;
  timer.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Send to Telegram
async function sendToTelegram(blob, ext) {
  const cfg = getConfig();
  if (!cfg) {
    status.textContent = 'Not configured';
    status.className = 'status error';
    return;
  }

  status.textContent = 'Sending to wiki...';
  status.className = 'status sending';
  hint.textContent = '';

  try {
    const formData = new FormData();
    formData.append('chat_id', cfg.chatId);
    formData.append('voice', blob, `voice.${ext}`);
    formData.append('caption', '/wikisave');

    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/sendVoice`, {
      method: 'POST',
      body: formData,
    });

    const data = await res.json();

    if (data.ok) {
      status.textContent = 'Sent! Check Telegram for confirmation.';
      status.className = 'status sent';
      hint.textContent = 'Tap to record again';

      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const saveText = `Last sent: ${now}`;
      lastSave.textContent = saveText;
      localStorage.setItem('wv_lastSave', saveText);

      // Reset timer
      timer.textContent = '0:00';
      timer.className = 'timer';

      // Reset status after 3s
      setTimeout(() => {
        status.textContent = 'Ready';
        status.className = 'status';
      }, 3000);
    } else {
      throw new Error(data.description || 'Telegram API error');
    }
  } catch (err) {
    status.textContent = `Error: ${err.message}`;
    status.className = 'status error';
    hint.textContent = 'Tap to try again';
    timer.className = 'timer';
    console.error('Send error:', err);
  }
}

// Register service worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// Start
init();
