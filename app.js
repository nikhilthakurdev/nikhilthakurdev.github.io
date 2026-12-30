// @ts-check
'use strict';

/* ------------------------------------------------------------------
   Card limit rules. Pure functions, so the Review tab can test the
   same code that the Live tab uses.
------------------------------------------------------------------- */

const CHECK_ABOVE = 5000;
const STEP = 100;

/** @typedef {'ok' | 'needs-check' | 'below-spent'} LimitStatus */
/** @typedef {{ status: LimitStatus, leftToday: number }} LimitCheck */

/**
 * @param {number} requested
 * @param {number} spentToday
 * @returns {LimitCheck}
 */
function checkLimit(requested, spentToday) {
  const leftToday = Math.max(0, requested - spentToday);
  if (requested < spentToday) return { status: 'below-spent', leftToday };
  if (requested > CHECK_ABOVE) return { status: 'needs-check', leftToday };
  return { status: 'ok', leftToday };
}

/**
 * The limit that applies after a save attempt.
 * @param {number} current
 * @param {number} requested
 * @param {boolean} saved
 */
function limitAfterSave(current, requested, saved) {
  return saved ? requested : current;
}

/** @param {number} amount */
const euro = (amount) => '€' + amount.toLocaleString('en-GB');

/** @param {string} id */
const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/* ------------------------------------------------------------------
   Live tab
------------------------------------------------------------------- */

function setUpLimitForm() {
  const form = byId('limit-form');
  const range = /** @type {HTMLInputElement} */ (byId('limit-range'));
  const failNext = /** @type {HTMLInputElement} */ (byId('limit-fail'));
  const save = /** @type {HTMLButtonElement} */ (byId('limit-save'));
  const back = byId('limit-back');
  const edit = byId('limit-edit');
  const confirm = byId('limit-confirm');
  const ask = byId('limit-ask');
  const message = byId('limit-message');

  const spentToday = 640;
  let current = 3000;
  let confirming = false;
  let saving = false;

  const requested = () => Number(range.value);

  /** @param {string} text @param {'info' | 'warn' | 'error' | 'done'} [tone] */
  function say(text, tone = 'info') {
    message.textContent = text;
    message.dataset.tone = tone;
  }

  function showEdit() {
    confirming = false;
    edit.hidden = false;
    confirm.hidden = true;
    back.hidden = true;
  }

  function describe() {
    const { status, leftToday } = checkLimit(requested(), spentToday);
    byId('limit-value').textContent = euro(requested());
    range.setAttribute('aria-valuetext', euro(requested()));
    range.style.setProperty('--at', `${(requested() / Number(range.max)) * 100}%`);
    save.setAttribute('aria-disabled', String(status === 'below-spent'));
    save.textContent = status === 'needs-check' ? 'Continue' : 'Save limit';

    if (status === 'below-spent') {
      const lowest = Math.ceil(spentToday / STEP) * STEP;
      say(`You have already spent ${euro(spentToday)} today. Choose ${euro(lowest)} or more.`, 'error');
    } else if (status === 'needs-check') {
      say(`Leaves ${euro(leftToday)} for today. Limits above ${euro(CHECK_ABOVE)} need a second check.`, 'warn');
    } else {
      say(`You have spent ${euro(spentToday)} today. This leaves ${euro(leftToday)}.`);
    }
  }

  function askToConfirm() {
    confirming = true;
    edit.hidden = true;
    confirm.hidden = false;
    back.hidden = false;
    ask.textContent = `Set your daily limit to ${euro(requested())}?`;
    save.textContent = 'Set limit';
    say('');
    ask.focus();
  }

  function submit() {
    saving = true;
    range.disabled = true;
    save.setAttribute('aria-disabled', 'true');
    save.textContent = 'Saving';
    back.hidden = true;

    // Stands in for a request to a server.
    window.setTimeout(() => {
      const saved = !failNext.checked;
      current = limitAfterSave(current, requested(), saved);
      failNext.checked = false;
      saving = false;
      range.disabled = false;
      showEdit();
      save.setAttribute('aria-disabled', 'false');
      save.textContent = saved ? 'Save limit' : 'Try again';
      byId('limit-current').textContent = euro(current);
      say(
        saved
          ? `Saved. Your daily limit is now ${euro(current)}.`
          : `We couldn’t save your new limit. It is still ${euro(current)}.`,
        saved ? 'done' : 'error',
      );
    }, 900);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (saving) return;
    const { status } = checkLimit(requested(), spentToday);
    if (status === 'below-spent') return range.focus();
    if (status === 'needs-check' && !confirming) return askToConfirm();
    submit();
  });

  range.addEventListener('input', describe);
  back.addEventListener('click', () => {
    showEdit();
    describe();
    range.focus();
  });

  describe();
}

/* ------------------------------------------------------------------
   Review tab: real checks, run in the visitor's browser
------------------------------------------------------------------- */

/** @type {{ name: string, passes: () => boolean }[]} */
const checks = [
  { name: '€4,200 is allowed and leaves €3,560', passes: () => {
    const result = checkLimit(4200, 640);
    return result.status === 'ok' && result.leftToday === 3560;
  } },
  { name: '€500 is refused when €640 is spent', passes: () => checkLimit(500, 640).status === 'below-spent' },
  { name: 'Exactly €5,000 needs no second check', passes: () => checkLimit(5000, 640).status === 'ok' },
  { name: '€5,100 needs a second check', passes: () => checkLimit(5100, 640).status === 'needs-check' },
  { name: 'A failed save keeps the old limit', passes: () => limitAfterSave(3000, 4200, false) === 3000 },
  { name: 'The slider has a label', passes: () => {
    const range = /** @type {HTMLInputElement} */ (byId('limit-range'));
    return Boolean(range.labels && range.labels.length);
  } },
];

function setUpChecks() {
  const list = byId('check-list');
  const items = checks.map(({ name }) => {
    const item = document.createElement('li');
    item.textContent = name;
    list.append(item);
    return item;
  });

  byId('run-checks').addEventListener('click', () => {
    const results = checks.map((check) => check.passes());
    results.forEach((passed, i) => { items[i].dataset.result = passed ? 'pass' : 'fail'; });
    const passed = results.filter(Boolean).length;
    byId('check-result').textContent = `${passed} of ${checks.length} passed, just now in your browser.`;
  });
}

/* ------------------------------------------------------------------
   Stage tabs
------------------------------------------------------------------- */

function setUpStages() {
  const tabs = /** @type {HTMLButtonElement[]} */ (Array.from(document.querySelectorAll('.stages [role="tab"]')));
  const next = byId('demo-next');
  let active = tabs.length - 1;

  /** @param {number} index */
  function select(index) {
    active = index;
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      byId(String(tab.getAttribute('aria-controls'))).hidden = !on;
    });
    const last = index === tabs.length - 1;
    next.textContent = last ? 'Start from the requirement' : `Next: ${String(tabs[index + 1].textContent).toLowerCase()}`;
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', (event) => {
      /** @type {Record<string, number>} */
      const moves = {
        ArrowRight: (i + 1) % tabs.length,
        ArrowLeft: (i + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!(event.key in moves)) return;
      event.preventDefault();
      select(moves[event.key]);
      tabs[moves[event.key]].focus();
    });
  });

  next.addEventListener('click', () => select((active + 1) % tabs.length));
}

setUpLimitForm();
setUpChecks();
setUpStages();
