import { DAILY_EVENTS } from '../data/dailyEvents';
import { todaysEvent } from '../systems/dailyEvents';
import { ITEMS } from '../data/items';
import { LOCATIONS } from '../data/locations';
import { createItemInstance } from '../systems/bag';
import { recordFinds } from '../systems/collection';
import { gameStore } from '../systems/gameStore';
import { rollTarget } from '../systems/loot';
import { createRng } from '../systems/rng';
import { exportSave, importSave } from '../systems/save';
import { RARITIES, type ItemDef, type Rarity } from '../types/items';
import type { LocationDef } from '../types/locations';
import { rarityCss } from '../ui/colors';
import { debugFlags } from './debugFlags';

/**
 * A hidden developer panel, toggled with F9, or ` (backtick) on a Mac
 * keyboard, where F9 needs fn. It's plain HTML on top of the canvas (not
 * Phaser), because HTML gives us a text box for free.
 *
 * - Add money, to test buying things.
 * - Add items to storage, to test the shop without a run: random finds from
 *   the location picked in the panel, or one of each rarity (the rare ones
 *   have hidden values).
 * - Export the save as a base64 string (to keep a save, or attach to a bug).
 * - Import a string from Export.
 * - Reset to a new game.
 * - Roll 1000 targets of the picked location at a few depths and count each
 *   rarity (C3).
 * - Show targets: draw the run's hidden targets and their depth (C2).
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
  heading.textContent = 'Debug panel (F9 or ` to close)';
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

  // The location '+5 items' and 'Roll 1000' use (P4: not just the Beach).
  const locationPicker = document.createElement('select');
  locationPicker.style.font = 'inherit';
  for (const location of LOCATIONS) {
    locationPicker.add(new Option(location.name, location.id));
  }
  const pickedLocation = (): LocationDef =>
    LOCATIONS.find((l) => l.id === locationPicker.value) ?? LOCATIONS[0];

  const addMoney = (amount: number) => () => {
    gameStore.update((state) => {
      state.money += amount;
    });
    gameStore.save();
    say(`Added $${amount}.`);
  };

  /**
   * Puts items in storage (the backroom), in random condition (60–100),
   * found at the picked location.
   */
  const addItems = (pick: (location: LocationDef) => ItemDef[]) => () => {
    const rng = createRng(Date.now() >>> 0);
    const location = pickedLocation();
    let count = 0;
    gameStore.update((state) => {
      for (const def of pick(location)) {
        const uid = `debug-${Date.now()}-${count++}`;
        const condition = rng.int(60, 100);
        const item = createItemInstance(
          def,
          condition,
          location.id,
          state.day,
          uid,
        );
        state.backroom.push(item);
        recordFinds(state.discovered, [item]);
      }
    });
    gameStore.save();
    say(`Added ${count} items to storage.`);
  };
  // Five random finds at random depths, like a run there would dig up.
  const randomFinds = (location: LocationDef) => {
    const rng = createRng(Date.now() >>> 0);
    return Array.from({ length: 5 }, () =>
      rollTarget(location, rng.int(5, 55), {}, rng),
    );
  };
  // One non-junk item of every rarity that has one.
  const oneOfEach = () =>
    RARITIES.flatMap((rarity) => {
      const pool = ITEMS.filter((d) => d.rarity === rarity && !d.junk);
      return pool.length > 0
        ? [pool[Math.floor(Math.random() * pool.length)]]
        : [];
    });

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

  const lootTable = document.createElement('div');
  const rollButton = button('Roll 1000', () => {
    const seed = Date.now() >>> 0;
    const location = pickedLocation();
    showLootCounts(lootTable, location, seed);
    say(`Rolled 1000 ${location.name} targets per depth (seed ${seed}).`);
  });

  const targetsLabel = () =>
    `Show targets: ${debugFlags.showTargets ? 'on' : 'off'}`;
  const targetsButton = button(targetsLabel(), () => {
    debugFlags.showTargets = !debugFlags.showTargets;
    targetsButton.textContent = targetsLabel();
  });

  // P8: step through the daily events, to try each one.
  const eventButton = button('Next event', () => {
    gameStore.update((state) => {
      const i = DAILY_EVENTS.findIndex((e) => e.id === state.dailyEventId);
      state.dailyEventId = DAILY_EVENTS[i + 1]?.id ?? null;
    });
    gameStore.save();
    say(`Today: ${todaysEvent(gameStore.get())?.name ?? 'a plain day'}.`);
  });

  panel.append(
    heading,
    money,
    row(button('+$100', addMoney(100)), button('+$1000', addMoney(1000))),
    row(document.createTextNode('Location:'), locationPicker),
    row(
      button('+5 items', addItems(randomFinds)),
      button('+1 each rarity', addItems(oneOfEach)),
    ),
    row(exportButton, importButton, resetButton),
    textBox,
    rollButton,
    lootTable,
    row(targetsButton, eventButton),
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
    if (!isToggleKey(event)) return;
    event.preventDefault();
    toggle();
  });

  // Keys typed in the panel must not reach the game: Phaser listens on the
  // window, so a Space in the text box would also press a game button. F9
  // still closes the panel because it's handled here first. The backtick
  // doesn't while typing in the text box, so it can still be typed there.
  panel.addEventListener('keydown', (event) => {
    const typing = event.target === textBox && event.key !== 'F9';
    if (isToggleKey(event) && !typing) {
      event.preventDefault();
      toggle();
    }
    event.stopPropagation();
  });
}

const ROLL_DEPTHS_CM = [10, 30, 55];

/**
 * F9, or the backtick key (` on a US keyboard; event.code stays 'Backquote'
 * on layouts that print another character there, like º on a Spanish Mac).
 */
function isToggleKey(event: KeyboardEvent): boolean {
  return event.key === 'F9' || event.key === '`' || event.code === 'Backquote';
}

/**
 * Rolls 1000 targets of `location` at each of ROLL_DEPTHS_CM and fills
 * `container` with a table of counts: one row per rarity (in its colour)
 * plus junk. Deeper columns should show fewer commons and more rares.
 */
function showLootCounts(
  container: HTMLElement,
  location: LocationDef,
  seed: number,
): void {
  const rng = createRng(seed);
  const columns = ROLL_DEPTHS_CM.map((depth) => {
    const counts = new Map<Rarity | 'junk', number>();
    for (let i = 0; i < 1000; i++) {
      const item = rollTarget(location, depth, {}, rng);
      const key = item.junk ? 'junk' : item.rarity;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  });

  const table = document.createElement('table');
  table.style.borderSpacing = '8px 0';
  const addRow = (label: string, cells: string[], color: string) => {
    const tr = table.insertRow();
    tr.style.color = color;
    for (const text of [label, ...cells]) {
      tr.insertCell().textContent = text;
    }
  };
  addRow(
    'depth',
    ROLL_DEPTHS_CM.map((depth) => `${depth}cm`),
    '#9aa59c',
  );
  for (const key of ['junk', ...RARITIES] as const) {
    addRow(
      key,
      columns.map((counts) => String(counts.get(key) ?? 0)),
      key === 'junk' ? '#9aa59c' : rarityCss(key),
    );
  }
  container.replaceChildren(table);
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.style.font = 'inherit';
  element.addEventListener('click', onClick);
  return element;
}

function row(...children: Node[]): HTMLDivElement {
  const div = document.createElement('div');
  Object.assign(div.style, { display: 'flex', gap: '6px' });
  div.append(...children);
  return div;
}
