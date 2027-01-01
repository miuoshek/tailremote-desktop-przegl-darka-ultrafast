import test from 'node:test';
import assert from 'node:assert/strict';
import { installSoftKeyboard } from '../web/input-soft-keyboard.js';

function makeSoftKeyboard() {
  const handlers = {};
  return {
    value: '\u200b',
    selectionStart: 1,
    selectionEnd: 1,
    inputMode: '',
    addEventListener(type, fn) { handlers[type] = fn; },
    setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; },
    setAttribute() {},
    focus() {},
    blur() {},
    dispatch(type, event) { handlers[type](event); },
  };
}

function setup() {
  const softKeyboard = makeSoftKeyboard();
  const taps = [];
  const sent = [];
  installSoftKeyboard({
    stage: { addEventListener() {} },
    touchViewer: false,
    softKeyboard,
    latched: new Set(),
    modifiers: () => 0,
    send: (msg) => sent.push(msg),
    transmit: () => {},
    emitKey: null,
    enqueue: (fn) => fn(),
    paste: () => {},
    keyTap: (code) => taps.push(code),
    clearLatched: () => {},
    consumeLatched: () => [],
    releaseLatchedCodes: () => {},
    onBeforePaste: null,
    onRemoteClipboardAction: null,
    onHardwareKey: null,
    onProxyBlur: () => {},
    isCapturingPaste: () => false,
  });
  return { softKeyboard, taps, sent };
}

function typeText(softKeyboard, text) {
  softKeyboard.value = '\u200b' + text;
  softKeyboard.setSelectionRange(softKeyboard.value.length, softKeyboard.value.length);
  softKeyboard.dispatch('input', { isComposing: false, inputType: 'insertText' });
}

function beforeDelete(softKeyboard, inputType, ranges) {
  softKeyboard.dispatch('beforeinput', {
    isComposing: false,
    inputType,
    cancelable: true,
    preventDefault() {},
    ...(ranges ? { getTargetRanges: () => ranges } : {}),
  });
}

test('suggestion replacing a selected word deletes every letter, not one (#475)', () => {
  const { softKeyboard, taps, sent } = setup();
  typeText(softKeyboard, 'nimstak');
  assert.deepEqual(sent.map((m) => m.text), ['nimstak']);

  // Gboard selects the whole word (offsets 1..8, past the spacer) and
  // deletes the selection before inserting the suggestion.
  softKeyboard.setSelectionRange(1, 8);
  beforeDelete(softKeyboard, 'deleteContentBackward', [{ startOffset: 1, endOffset: 8 }]);
  assert.deepEqual(taps, Array(7).fill('Backspace'));

  typeText(softKeyboard, 'mistakes');
  assert.deepEqual(sent.map((m) => m.text), ['nimstak', 'mistakes']);
});

test('plain backspace without target ranges deletes one char via the input diff', () => {
  const { softKeyboard, taps } = setup();
  typeText(softKeyboard, 'ab');
  // Caret at end: beforeinput is left to the browser, which removes one
  // char from the field; the input event diff then taps Backspace once.
  beforeDelete(softKeyboard, 'deleteContentBackward', null);
  assert.deepEqual(taps, []);
  softKeyboard.value = '\u200ba';
  softKeyboard.dispatch('input', { isComposing: false, inputType: 'deleteContentBackward' });
  assert.deepEqual(taps, ['Backspace']);
});

test('forward delete over a 3 grapheme range taps Delete 3 times', () => {
  const { softKeyboard, taps } = setup();
  typeText(softKeyboard, 'abcd');
  softKeyboard.setSelectionRange(1, 4);
  beforeDelete(softKeyboard, 'deleteContentForward', [{ startOffset: 1, endOffset: 4 }]);
  assert.deepEqual(taps, ['Delete', 'Delete', 'Delete']);
});
