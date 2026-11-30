import { exportSave, importSave } from '../systems/save';
import { gameStore } from '../systems/gameStore';

/**
 * A hidden developer panel, toggled with F9. It's plain HTML on top of the
 * canvas (not Phaser), because HTML gives us a text box for free.
 *
 * - Add money, to test buying things.
 * - Export the save as a base64 string (to keep a save, or attach to a bug).
 * - Import a string from Export.
 * - Reset to a new game.
 *
 * It ships in every build (just hidden), so it also works on Vercel previews.
 */
export function installDebugPanel(): void {
  const panel = document.createElement('div');
  panel.hidden = true;
  Object.assign(panel.style, {
    position: 'fixed',
    top: '8px',
    right: '8px',
    zIndex: '10',
    width: '280px',
    padding: '10px',
    background: 'rgba(20, 24, 28, 0.95)',
    color: '#e8e4d8',
    border: '1px solid #e8b23a',
    font: '12px/1.4 monospace',
    flexDirection: 'column',
    gap: '6px',
  } satisfies Partial<CSSStyleDeclaration>);

  const heading = document.createElement('strong');
  heading.textContent = 'Debug panel (F9 to close)';
  const money = document.createElement('div');
  const status = document.createElement('div');
  status.style.color = '#9aa59c';
  const textBox = document.createElement('textarea');
  textBox.rows = 4;
  textBox.placeholder = 'Export fills this. Paste a save here to import.';
  textBox.style.font = 'inherit';

  const say = (message: string) => {
    status.textContent = message;
  };

  const addMoney = (amount: number) => () => {
    gameStore.update((state) => {
      state.money += amount;
    });
    gameStore.save();
    say(`Added $${amount}.`);
  };

  // Reset needs a second click instead of confirm(): browser dialogs freeze
  // the page, and one mis-click shouldn't wipe a save.
  let resetArmed = false;
  const resetButton = button('Reset game', () => {
    if (!resetArmed) {
      resetArmed = true;
      resetButton.textContent = 'Click again to reset';
      return;
    }
    disarmReset();
    gameStore.reset();
    say('New game started.');
  });
  const disarmReset = () => {
    resetArmed = false;
    resetButton.textContent = 'Reset game';
  };

  const exportButton = button('Export', () => {
    textBox.value = exportSave(gameStore.get());
    textBox.select();
    say('Save exported. Copy it from the box.');
    navigator.clipboard
      ?.writeText(textBox.value)
      .then(() => say('Save exported and copied to the clipboard.'))
      .catch(() => {}); // clipboard blocked: the text is still in the box
  });

  const importButton = button('Import', () => {
    const state = importSave(textBox.value);
    if (!state) {
      say('That is not a valid save. Nothing changed.');
      return;
    }
    gameStore.replace(state);
    gameStore.save();
    say('Save imported.');
  });

  panel.append(
    heading,
    money,
    row(button('+$100', addMoney(100)), button('+$1000', addMoney(1000))),
    row(exportButton, importButton, resetButton),
    textBox,
    status,
  );
  document.body.append(panel);

  const showMoney = () => {
    const { money: amount, day } = gameStore.get();
    money.textContent = `Money: $${amount}   Day: ${day}`;
  };
  gameStore.subscribe(showMoney);
  showMoney();

  const toggle = () => {
    panel.hidden = !panel.hidden;
    // `hidden` only works while no display value is set, so set it here.
    panel.style.display = panel.hidden ? 'none' : 'flex';
    disarmReset();
    say('');
  };

  window.addEventListener('keydown', (event) => {
    if (event.key !== 'F9') return;
    event.preventDefault();
    toggle();
  });

  // Keys typed in the panel must not reach the game: Phaser listens on the
  // window, so a Space in the text box would also press a game button. F9
  // still closes the panel because it's handled here first.
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'F9') {
      event.preventDefault();
      toggle();
    }
    event.stopPropagation();
  });
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.style.font = 'inherit';
  element.addEventListener('click', onClick);
  return element;
}

function row(...children: HTMLElement[]): HTMLDivElement {
  const div = document.createElement('div');
  Object.assign(div.style, { display: 'flex', gap: '6px' });
  div.append(...children);
  return div;
}
