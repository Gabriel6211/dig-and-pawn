/**
 * The device's own number keyboard, for typing a price by touch (M3). A
 * canvas can't bring up a phone's keyboard, so this focuses a hidden number
 * field; what's typed in it is passed on as digits.
 *
 * Call it from a touch's pointerup (a finger lifting): phones only open the
 * keyboard for a field focused during a tap.
 *
 * The number pad has no Enter on most phones, so closing the keyboard (its
 * Done, or a tap anywhere else) is `onDone`. Returns a function that closes
 * it without `onDone`, for a screen that shuts.
 */
export function openNumberPad(options: {
  maxDigits: number;
  onInput: (digits: string) => void;
  onDone: () => void;
}): () => void {
  const field = document.createElement('input');
  field.type = 'text';
  field.inputMode = 'numeric';
  field.enterKeyHint = 'done';
  field.autocomplete = 'off';
  field.setAttribute('aria-label', 'Price');
  // Invisible, but on screen: some browsers scroll to a field off screen.
  // 16 px text, or iOS zooms in on it.
  Object.assign(field.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: '1px',
    height: '1px',
    opacity: '0',
    fontSize: '16px',
    border: '0',
    padding: '0',
  });

  let open = true;
  const close = (done: boolean) => {
    if (!open) return;
    open = false;
    window.removeEventListener('pointerdown', onPointerDown, true);
    field.remove();
    if (done) options.onDone();
  };
  // The game's canvas stops a tap from taking the focus away, so a tap
  // anywhere else closes it by hand, before the game sees the tap.
  const onPointerDown = (event: PointerEvent) => {
    if (event.target !== field) field.blur();
  };

  field.addEventListener('input', () => {
    const digits = field.value
      .replace(/\D/g, '')
      .replace(/^0+/, '')
      .slice(0, options.maxDigits);
    field.value = digits;
    options.onInput(digits);
  });
  // Keys typed here are for the field, not the game's own key handlers.
  field.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Enter') field.blur();
    else if (event.key === 'Escape') close(false);
  });
  field.addEventListener('blur', () => close(true));
  window.addEventListener('pointerdown', onPointerDown, true);

  document.body.append(field);
  field.focus();
  return () => close(false);
}
