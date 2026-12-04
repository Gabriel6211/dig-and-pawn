/**
 * Every text in English, the source language (T1). Values can hold
 * {placeholders}; text that depends on a number is { one, other } and uses
 * {count}. Write whole sentences: other languages order words differently.
 * TypeScript fails the build until es.ts has the same keys.
 */
export const en = {
  'settings.title': 'SETTINGS',
  'settings.music': 'Music',
  'settings.effects': 'Effects',
  'settings.soundOn': 'Sound: on',
  'settings.soundMuted': 'Sound: muted',
  'settings.motionFull': 'Motion: full',
  'settings.motionReduced': 'Motion: reduced',
  'settings.fullscreenOn': 'Fullscreen: on',
  'settings.fullscreenOff': 'Fullscreen: off',
  'settings.purchasesAsk': 'Confirm buying: on',
  'settings.purchasesDontAsk': 'Confirm buying: off',
  'settings.language': 'Language: {language}',
  'settings.back': 'Back',
  'settings.controls': 'CONTROLS',
  'controls.move': 'Move',
  'controls.move.keys': 'WASD or arrows',
  'controls.dig': 'Dig',
  'controls.dig.keys': 'Space or click',
  'controls.bag': 'Bag',
  'controls.bag.keys': 'Tab or I',
  'controls.endRun': 'End run',
  'controls.endRun.keys': 'Esc',
  'controls.mute': 'Mute',
  'controls.mute.keys': 'M (on a run)',
  'controls.pause': 'Pause',
  'controls.pause.keys': 'P',
  'controls.menus': 'Menus',
  'controls.menus.keys': 'Arrows, Enter',
  'character.title': 'CHOOSE YOUR DETECTORIST',
  'character.female': 'Female',
  'character.male': 'Male',
  'character.back': 'Back',
  'character.backupFailed':
    "Couldn't back up your game, so nothing was changed.",
  'purchase.title': 'CONFIRM PURCHASE',
  'purchase.question': '{name} for ${cost}?',
  'purchase.buy': 'Buy',
  'purchase.unlock': 'Unlock',
  'purchase.cancel': 'Cancel',
  'purchase.dontAsk': "Don't ask again",
} as const;
