/**
 * The game's audio (A8): sound effects and music, at the volumes saved in
 * GameState.settings. Scenes call playSfx('cashRegister') or
 * playMusic('beach') and never deal with volumes themselves.
 *
 * - Effects are rendered once by initAudio() (see synth.ts) into Phaser's
 *   audio cache, so they play like any loaded sound.
 * - Music crossfades: the old track fades out while the new one fades in.
 *   Volume changes (Settings, M) apply to the playing track at once.
 * - Browser autoplay rule: a page may not make sound until the player clicks
 *   or presses a key. Phaser "unlocks" audio on that first input. Until then
 *   effects are skipped (not queued, so they don't all burst out at once) and
 *   music waits, then starts on the first click.
 *
 * Without Web Audio (very old browsers) the game runs silently.
 */
import Phaser from 'phaser';
import { MUSIC, SOUNDS, type MusicKey, type SfxKey } from '../data/sounds';
import { channelVolume } from '../systems/audioSettings';
import { gameStore } from '../systems/gameStore';
import { renderSound, SAMPLE_RATE } from './synth';

/** How long music takes to fade in or out, in ms. */
const MUSIC_FADE_MS = 600;

interface PlayingTrack {
  key: MusicKey;
  sound: Phaser.Sound.WebAudioSound;
  /** 0–1: how far it has faded in. */
  fade: number;
  /** True while fading out to be thrown away. */
  leaving: boolean;
}

let manager: Phaser.Sound.WebAudioSoundManager | null = null;
let tracks: PlayingTrack[] = [];
/** The music's level on top of its volume: below 1 while a dig ducks it. */
let duck = 1;

/**
 * Call once, after the music has loaded (PreloadScene.create). Renders every
 * effect into Phaser's audio cache and starts the music fader.
 */
export function initAudio(game: Phaser.Game): void {
  if (manager || !(game.sound instanceof Phaser.Sound.WebAudioSoundManager)) {
    return;
  }
  const sound = game.sound;
  const started = performance.now();
  for (const [key, def] of Object.entries(SOUNDS)) {
    const samples = renderSound(def);
    const buffer = sound.context.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    game.cache.audio.add(key, buffer);
  }
  console.info(
    `[audio] ${Object.keys(SOUNDS).length} effects rendered in ${Math.round(performance.now() - started)} ms`,
  );
  manager = sound;
  game.events.on(Phaser.Core.Events.STEP, (_time: number, delta: number) =>
    updateMusic(delta),
  );
}

/** Plays a sound effect at the effects volume. `volume` scales it (0–1). */
export function playSfx(key: SfxKey, volume = 1): void {
  if (!manager || manager.locked) return;
  const level = channelVolume(gameStore.get().settings, 'sfx') * volume;
  if (level <= 0) return;
  manager.play(key, { volume: level });
}

/**
 * Switches the music to this track, crossfading from the current one. Calling
 * it again with the track already playing does nothing, so every scene can
 * just ask for the music it wants.
 */
export function playMusic(key: MusicKey): void {
  if (!manager) return;
  const current = tracks.find((track) => !track.leaving);
  if (current?.key === key) return;
  if (current) current.leaving = true;
  if (!manager.game.cache.audio.exists(key)) {
    console.warn(`[audio] music "${key}" didn't load`);
    return;
  }
  const sound = manager.add(key, { loop: true, volume: 0 });
  tracks.push({ key, sound, fade: 0, leaving: false });
}

/**
 * Turns the music down to `level` (0–1) of its volume, e.g. while a dig is
 * open (DIGTIER), and back up with 1. It glides there with the music fader.
 */
export function duckMusic(level: number): void {
  duck = Phaser.Math.Clamp(level, 0, 1);
}

/**
 * The detector beep's output: Phaser's audio context and the node its sounds
 * play into. Null without Web Audio.
 */
export function beepOutput(): {
  context: AudioContext;
  destination: AudioNode;
} | null {
  return manager
    ? { context: manager.context, destination: manager.destination }
    : null;
}

/** Runs every frame: starts music once audio is unlocked and moves the fades. */
function updateMusic(delta: number): void {
  if (!manager || manager.locked) return;
  const level = channelVolume(gameStore.get().settings, 'music');
  const step = delta / MUSIC_FADE_MS;
  for (const track of tracks) {
    if (!track.sound.isPlaying && !track.leaving) track.sound.play();
    track.fade = Phaser.Math.Clamp(
      track.fade + (track.leaving ? -step : step),
      0,
      1,
    );
    const volume = track.fade * level * duck * MUSIC[track.key].volume;
    if (Math.abs(track.sound.volume - volume) > 0.001) {
      track.sound.volume = volume;
    }
  }
  for (const track of tracks.filter((t) => t.leaving && t.fade <= 0)) {
    track.sound.destroy();
  }
  tracks = tracks.filter((t) => !(t.leaving && t.fade <= 0));
}
