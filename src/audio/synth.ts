/**
 * Turns the sound data in src/data/sounds.ts into raw audio samples, using
 * jsfxr (the JavaScript version of sfxr, the classic retro sound maker).
 *
 * Digital audio is just a long list of numbers between -1 and 1 ("samples"),
 * 44,100 of them per second: the speaker cone's position over time. jsfxr
 * computes that list from a few settings (wave shape, pitch, envelope...).
 * We render every effect once at load time and keep the samples, so no audio
 * files are needed and playing a sound costs nothing.
 *
 * Pure (no Phaser, no browser), so tests can check every sound renders.
 */
import jsfxr, { type SfxrParams } from 'jsfxr';
import type { SoundDef, SoundLayer, Wave } from '../types/sounds';

export const SAMPLE_RATE = 44_100;
/** Every effect is scaled so its loudest sample is this, times its volume. */
const PEAK = 0.9;

const WAVES: Record<Wave, number> = {
  square: jsfxr.waveforms.SQUARE,
  saw: jsfxr.waveforms.SAWTOOTH,
  sine: jsfxr.waveforms.SINE,
  noise: jsfxr.waveforms.NOISE,
};

/** jsfxr's 0–1 pitch setting for a frequency in Hz (inverse of its formula). */
export function sfxrFrequency(hz: number): number {
  return Math.sqrt(Math.max(0, hz / ((8 * SAMPLE_RATE) / 100) - 0.001));
}

/** jsfxr's 0–1 envelope setting for a length in seconds. */
export function sfxrTime(seconds: number): number {
  return Math.sqrt((Math.max(0, seconds) * SAMPLE_RATE) / 100_000);
}

/** One layer as jsfxr settings. Anything not set keeps jsfxr's default. */
export function toSfxrParams(layer: SoundLayer): SfxrParams {
  const params = new jsfxr.Params();
  params.wave_type = WAVES[layer.wave];
  params.p_base_freq = sfxrFrequency(layer.hz);
  params.p_env_attack = sfxrTime(layer.attack ?? 0);
  params.p_env_sustain = sfxrTime(layer.sustain);
  params.p_env_decay = sfxrTime(layer.decay);
  params.p_env_punch = layer.punch ?? 0;
  params.p_freq_ramp = layer.slide ?? 0;
  params.p_vib_strength = layer.vibrato?.depth ?? 0;
  params.p_vib_speed = layer.vibrato?.speed ?? 0;
  params.p_duty = layer.duty ?? 0;
  params.p_lpf_freq = layer.lowPass ?? 1;
  params.p_hpf_freq = layer.highPass ?? 0;
  params.sound_vol = 0.5;
  params.sample_rate = SAMPLE_RATE;
  params.sample_size = 16;
  return params;
}

/**
 * Renders a sound: each layer is made by jsfxr and added in at its start
 * time, then the whole thing is scaled so its peak is PEAK × volume.
 */
export function renderSound(def: SoundDef): Float32Array<ArrayBuffer> {
  const parts = def.layers.map((layer) => ({
    start: Math.round((layer.at ?? 0) * SAMPLE_RATE),
    gain: layer.volume ?? 1,
    samples: new jsfxr.SoundEffect(toSfxrParams(layer)).getRawBuffer()
      .normalized,
  }));
  const length = Math.max(1, ...parts.map((p) => p.start + p.samples.length));
  const out = new Float32Array(length);
  for (const { start, gain, samples } of parts) {
    for (let i = 0; i < samples.length; i++) {
      out[start + i] += samples[i] * gain;
    }
  }
  let peak = 0;
  for (const sample of out) peak = Math.max(peak, Math.abs(sample));
  if (peak > 0) {
    const scale = (PEAK * def.volume) / peak;
    for (let i = 0; i < out.length; i++) out[i] *= scale;
  }
  return out;
}
