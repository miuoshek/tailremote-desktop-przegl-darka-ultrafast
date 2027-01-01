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

function composeTo(softKeyboard, text) {
  softKeyboard.value = '\u200b' + text;
  softKeyboard.setSelectionRange(softKeyboard.value.length, softKeyboard.value.length);
  softKeyboard.dispatch('input', { isComposing: true, inputType: 'insertCompositionText' });
}

test('composing text is sent live before compositionend (#477)', () => {
  const { softKeyboard, sent } = setup();
  softKeyboard.dispatch('compositionstart', {});
  composeTo(softKeyboard, '한');
  assert.deepEqual(sent.map((m) => m.text), ['한']);
  composeTo(softKeyboard, '한글');
  assert.deepEqual(sent.map((m) => m.text), ['한', '글']);
});

test('composing revision diffs into Backspace plus replacement (#477)', () => {
  const { softKeyboard, taps, sent } = setup();
  softKeyboard.dispatch('compositionstart', {});
  composeTo(softKeyboard, '한');
  composeTo(softKeyboard, '학');
  assert.deepEqual(taps, ['Backspace']);
  assert.deepEqual(sent.map((m) => m.text), ['한', '학']);
});

test('blur flushes an in-progress composition instead of discarding it (#477)', () => {
  const { softKeyboard, sent } = setup();
  softKeyboard.dispatch('compositionstart', {});
  composeTo(softKeyboard, 'hello');
  assert.deepEqual(sent.map((m) => m.text), ['hello']);
  sent.length = 0;
  // The IME updates the field but the keyboard is dismissed before any
  // further input/compositionend event: blur must flush, not wipe.
  softKeyboard.value = '\u200bhello wor';
  softKeyboard.dispatch('blur', {});
  assert.deepEqual(sent.map((m) => m.text), [' wor']);
});
