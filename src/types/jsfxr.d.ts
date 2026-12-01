/**
 * Types for the parts of jsfxr (https://github.com/chr15m/jsfxr, public
 * domain) the game uses. The package ships plain JavaScript without types.
 * Every p_* value is 0–1, or -1–1 for the "signed" ones (slides, sweeps).
 */
declare module 'jsfxr' {
  export interface SfxrParams {
    wave_type: number;
    p_env_attack: number;
    p_env_sustain: number;
    p_env_punch: number;
    p_env_decay: number;
    p_base_freq: number;
    p_freq_limit: number;
    p_freq_ramp: number;
    p_freq_dramp: number;
    p_vib_strength: number;
    p_vib_speed: number;
    p_arp_mod: number;
    p_arp_speed: number;
    p_duty: number;
    p_duty_ramp: number;
    p_repeat_speed: number;
    p_pha_offset: number;
    p_pha_ramp: number;
    p_lpf_freq: number;
    p_lpf_ramp: number;
    p_lpf_resonance: number;
    p_hpf_freq: number;
    p_hpf_ramp: number;
    sound_vol: number;
    sample_rate: number;
    sample_size: number;
  }

  interface SoundEffect {
    sampleRate: number;
    /** `normalized`: the samples as floats in about -1..1. */
    getRawBuffer(): { normalized: number[]; clipped: number };
  }

  const jsfxr: {
    Params: new () => SfxrParams;
    SoundEffect: new (params: SfxrParams) => SoundEffect;
    waveforms: {
      SQUARE: number;
      SAWTOOTH: number;
      SINE: number;
      NOISE: number;
    };
  };
  export default jsfxr;
}
