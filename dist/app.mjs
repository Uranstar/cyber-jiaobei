import { trackHands } from './camera.mjs';
import { makeTable } from './cups.mjs';
import { PrayerGesture } from './gesture.mjs';
import { makePoster } from './poster.mjs';
import { makeSound } from './sound.mjs';

const $ = selector => document.querySelector(selector);
const question = $('#question');
const stage = $('#stage');
const status = $('#stage-state');
const caption = $('#stage-caption');
const hint = $('#hint');
const cast = $('#cast');
const castLabel = $('#cast-label');
const video = $('#camera');
const clickMode = $('#click-mode');
const handMode = $('#hand-mode');
const panel = $('#result');
const controls = $('#controls');
const setup = $('#setup');
const pending = $('#pending');
const actions = $('#result-actions');
const faceLabels = [...$('#result-faces').children];

function showView(view) {
  controls.dataset.view = view;
  setup.hidden = view !== 'setup';
  pending.hidden = view !== 'throwing';
  panel.hidden = actions.hidden = view !== 'result';
  hint.hidden = view === 'throwing' || (view === 'result' && mode === 'click');
}
const announcement = $('#announcement');
const copyLink = $('#copy-link');
const publicLink = new URL('./', location.href).href;
const table = makeTable($('#cups'));
const gesture = new PrayerGesture();
const sound = makeSound();
const hapticsButton = $('#haptics');
let haptics = typeof navigator.vibrate === 'function';

function bindToggle(button, supported, onToggle) {
  button.hidden = !supported;
  if (!supported) return;
  button.addEventListener('click', () => {
    const enabled = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(enabled));
    onToggle(enabled);
  });
}

bindToggle($('#music'), sound.supported, enabled => {
  sound.music(enabled);
  sound.unlock();
});
bindToggle($('#effects'), sound.supported, enabled => {
  sound.effects(enabled);
  sound.unlock();
});
bindToggle(hapticsButton, haptics, enabled => {
  haptics = enabled;
  if (!enabled) navigator.vibrate(0);
});


const results = [
  {
    title: '阴筊',
    summary: '暂缓 · 先观察',
    description: '两面皆弧 · 民俗里常解作未获允准。',
    reading: '在掷筊民俗里，这一筊常解作未获允准。可以先缓一缓，看看是否还有条件或时机需要确认。'
  },
  {
    title: '圣筊',
    summary: '允准 · 可再确认',
    description: '一平一弧 · 民俗里常解作同意。',
    reading: '在掷筊民俗里，这一筊常解作同意。若想再确认，可以围绕同一个问题，再掷一筊。'
  },
  {
    title: '笑筊',
    summary: '问意未明 · 换个问法',
    description: '两面皆平 · 民俗里常解作问意未明。',
    reading: '在掷筊民俗里，这一筊常解作问题还不够明确。可以把问题缩小到一件事，改成能用「是」或「否」回答的问法。'
  }
];

let stopCamera;
let mode = 'click';
let phase = 'idle';
let busy = false;
let result;
let streak = 0;
let streakQuestion;
let poster;
let handState;

function setStatus(label, message) {
  status.lastChild.textContent = ' ' + label;
  caption.textContent = message;
}

function setPhase(next) {
  phase = next;
  const glow = next === 'holding' || next === 'ready';
  stage.dataset.praying = String(glow);
  table.setPrayer(glow);
  if (next === 'waiting') {
    setStatus('识别中', '双手合十，保持片刻');
    hint.textContent = '把双手放在镜头中央，合十片刻。';
  }
  if (next === 'holding') {
    setStatus('祈愿中', '保持合十');
    hint.textContent = '保持合十，等待筊杯亮起。';
  }
  if (next === 'ready') {
    setStatus('准备投掷', '分开双手，张开手掌');
    hint.textContent = '祈愿完成。分开双手、张开手掌掷筊。';
  }
}

function useClick(message = '想好问题，轻点下方按钮。') {
  stopCamera?.();
  stopCamera = undefined;
  mode = 'click';
  setPhase('idle');
  gesture.reset();
  clickMode.setAttribute('aria-pressed', 'true');
  handMode.setAttribute('aria-pressed', 'false');
  $('#privacy').hidden = true;
  hint.textContent = message;
  if (busy) return;
  hint.hidden = false;
  setStatus(result ? '已落定' : '待掷', result ? result.title : '一念之间，两杯落定');
  castLabel.textContent = result ? '再掷一筊' : '掷一筊';
}

function useCamera() {
  if (mode === 'hand') return;
  sound.unlock();
  mode = 'hand';
  handState = 'loading';
  setPhase('loading');
  clickMode.setAttribute('aria-pressed', 'false');
  handMode.setAttribute('aria-pressed', 'true');
  $('#privacy').hidden = false;
  if (!busy) setStatus('正在开启', '等待摄像头');
  hint.textContent = '请允许使用摄像头，手势模型正在准备。';
  if (!busy) castLabel.textContent = '点击掷一筊';
  gesture.reset();
  stopCamera = trackHands(video, {
    onReady() {
      handState = 'waiting';
      if (!busy) {
        setPhase('waiting');
        if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    },
    onFrame(landmarks, aspect, now) {
      if (busy) return;
      const next = gesture.update(landmarks, aspect, now);
      if (next === 'cast') {
        toss(true);
        return;
      }
      if (next === 'waiting' && phase === 'result') return;
      if (next !== phase) setPhase(next);
    },
    onError(error) {
      const denied = ['NotAllowedError', 'PermissionDeniedError'].includes(error.name);
      useClick(denied ? '摄像头权限未开启，仍可点击掷筊。' : '手势模式暂不可用，仍可点击掷筊。');
      console.warn('Camera mode unavailable:', error);
    }
  });
}

function readFaces() {
  const draws = crypto.getRandomValues(new Uint8Array(2));
  return Array.from(draws, value => Boolean(value & 1));
}

async function toss(byHand = false) {
  if (busy) return;
  busy = true;
  cast.disabled = true;
  castLabel.textContent = '筊杯翻转中';
  const autoScroll = byHand || stage.getBoundingClientRect().top < 0;
  if (autoScroll) stage.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  const asked = question.value.trim();
  announcement.textContent = '';
  setPhase('throwing');
  setStatus('投掷中', '筊杯翻转中');
  gesture.reset();
  showView('throwing');
  poster = undefined;
  copyLink.textContent = '复制链接';
  const faces = readFaces();
  const resultIndex = Number(faces[0]) + Number(faces[1]);
  const selected = results[resultIndex];
  if (asked !== streakQuestion) streak = 0;
  streakQuestion = asked;
  streak = selected.title === '圣筊' ? streak + 1 : 0;
  sound.begin();
  await table.throw(faces, (strength, cup) => {
    sound.impact(strength, cup);
    if (haptics && strength > .27 && !document.hidden) {
      navigator.vibrate(Math.round(8 + 15 * strength));
    }
  });
  sound.result(resultIndex);

  const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long' }).format(new Date());
  result = { ...selected, question: asked, date, faces, streak };
  $('#result-title').textContent = result.title;
  panel.dataset.outcome = String(resultIndex);
  $('#result-summary').textContent = result.summary;
  $('#result-description').textContent = result.reading;
  faces.forEach((flat, i) => {
    faceLabels[i].firstElementChild.dataset.flat = String(flat);
    faceLabels[i].lastElementChild.textContent = (i ? '右杯 ' : '左杯 ') + (flat ? '平面朝上' : '弧面朝上');
  });
  $('#result-question').hidden = !asked;
  $('#result-question').textContent = asked;
  $('#streak').hidden = streak === 0;
  $('#streak').textContent = streak >= 3
    ? '达成三连圣筊' + (streak > 3 ? ' · 连续 ' + streak + ' 次' : '！')
    : '连续圣筊 ' + streak + ' / 3';
  showView('result');
  announcement.textContent = '掷筊结果：' + result.title + '。' + result.description;
  busy = false;
  cast.disabled = false;
  setPhase('result');
  setStatus('已落定', selected.title);
  if (mode === 'hand' && handState === 'waiting') hint.textContent = '再次合十继续，或点击再掷一筊。';
  castLabel.textContent = '再掷一筊';
  const current = result;
  makePoster(current).then(blob => {
    if (result === current && !busy && blob) poster = new File([blob], '赛博掷筊-' + current.title + '.png', { type: 'image/png' });
  }).catch(console.warn);
  if (!byHand) {
    $('#result-title').focus({ preventScroll: true });
  }
  if (!byHand || matchMedia('(max-width: 620px)').matches) {
    controls.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
}

function saveFile(file) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function getPoster() {
  if (poster) return poster;
  const current = result;
  const blob = await makePoster(current);
  if (!blob) throw new Error('Poster unavailable');
  return new File([blob], '赛博掷筊-' + current.title + '.png', { type: 'image/png' });
}

async function savePoster() {
  try {
    saveFile(await getPoster());
  } catch {
    announcement.textContent = '海报生成失败，请重试。';
  }
}

async function sharePoster() {
  const data = poster && { files: [poster], title: '赛博掷筊', text: '我掷到了' + result.title + '。', url: publicLink };
  if (data && navigator.canShare?.({ files: data.files })) {
    try {
      await navigator.share(data);
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  await savePoster();
}

document.querySelectorAll('[data-question]').forEach(button => {
  button.addEventListener('click', () => {
    question.value = button.dataset.question;
    question.focus({ preventScroll: true });
  });
});
$('#help').addEventListener('click', () => $('#guide').showModal());
clickMode.addEventListener('click', () => useClick());
handMode.addEventListener('click', useCamera);
cast.addEventListener('click', () => {
  sound.unlock();
  toss();
});
$('#edit-question').addEventListener('click', () => {
  showView('setup');
  if (mode === 'click') hint.textContent = '想好问题，轻点下方按钮。';
  question.focus({ preventScroll: true });
});
$('#download').addEventListener('click', savePoster);
$('#share').addEventListener('click', sharePoster);
copyLink.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(publicLink);
    copyLink.textContent = '已复制';
    announcement.textContent = '网站链接已复制。';
  } catch {
    window.prompt('复制网站链接', publicLink);
  }
});
window.addEventListener('pagehide', () => useClick());
