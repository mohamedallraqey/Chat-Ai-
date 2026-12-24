import { AudioMood, VideoProject } from '../types/video';

interface AmbientNodes {
  oscillators: OscillatorNode[];
  lfo: OscillatorNode;
  masterGain: GainNode;
}

/**
 * Web Audio mixer supporting:
 * - Synthesized ambient soundtrack pads matched to the selected mood
 * - Decoded WAV voiceover buffers from Gemini TTS
 * - Dual routing: live speaker playback + MediaStreamDestination for video export
 */
export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private activeAmbient: AmbientNodes | null = null;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeVoiceSceneId: string | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private volume = 0.85;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public getExportStream(): MediaStream {
    const ctx = this.ensureContext();
    if (!this.streamDest) {
      this.streamDest = ctx.createMediaStreamDestination();
      this.masterGain?.connect(this.streamDest);
    }
    return this.streamDest.stream;
  }

  public disconnectExportStream() {
    if (this.streamDest && this.masterGain) {
      try {
        this.masterGain.disconnect(this.streamDest);
      } catch {
        // Ignore if already disconnected
      }
      this.streamDest = null;
    }
  }

  public async decodeAudioDataUrl(dataUrl: string): Promise<AudioBuffer> {
    const cached = this.bufferCache.get(dataUrl);
    if (cached) return cached;

    const ctx = this.ensureContext();
    const res = await fetch(dataUrl);
    const arr = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    this.bufferCache.set(dataUrl, decoded);
    return decoded;
  }

  public async preloadProjectAudio(project: VideoProject): Promise<void> {
    await Promise.all(
      project.scenes
        .filter((s) => s.audioDataUrl)
        .map(async (s) => {
          try {
            await this.decodeAudioDataUrl(s.audioDataUrl!);
          } catch {
            // Skip invalid buffers gracefully
          }
        })
    );
  }

  public startAmbient(mood: AudioMood, level = 0.22) {
    this.stopAmbient();
    if (mood === 'none') return;

    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    // Warm chord voicings per mood (Hz)
    const chords: Record<Exclude<AudioMood, 'none'>, number[]> = {
      cinematic: [110, 164.81, 196, 261.63], // Am7 warm low register
      calm: [130.81, 196, 246.94, 329.63], // Cmaj7 soft airy
      uplifting: [146.83, 220, 277.18, 369.99], // Dmaj7 bright
      minimal: [110, 164.81, 220], // Clean fifth drone
    };

    const freqs = chords[mood];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = mood === 'uplifting' ? 680 : mood === 'calm' ? 520 : 420;
    filter.Q.value = 1.2;

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    padGain.gain.exponentialRampToValueAtTime(level, ctx.currentTime + 1.2);

    // Subtle slow filter breathing LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const oscillators: OscillatorNode[] = freqs.map((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.detune.value = (idx - 1.5) * 6;
      const g = ctx.createGain();
      g.gain.value = 0.22 / freqs.length;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      return osc;
    });

    filter.connect(padGain);
    padGain.connect(this.masterGain);

    this.activeAmbient = { oscillators, lfo, masterGain: padGain };
  }

  public stopAmbient() {
    if (!this.activeAmbient) return;
    const { oscillators, lfo, masterGain } = this.activeAmbient;
    const now = this.ctx?.currentTime ?? 0;
    try {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.0001, now, 0.18);
      setTimeout(() => {
        oscillators.forEach((o) => {
          try {
            o.stop();
          } catch {
            // noop
          }
        });
        try {
          lfo.stop();
        } catch {
          // noop
        }
      }, 450);
    } catch {
      // noop
    }
    this.activeAmbient = null;
  }

  public playSceneVoice(sceneId: string, dataUrl: string | undefined, offsetSec = 0) {
    if (this.activeVoiceSceneId === sceneId && this.activeVoiceSource) {
      return;
    }
    this.stopVoice();
    if (!dataUrl) return;

    this.activeVoiceSceneId = sceneId;
    const cached = this.bufferCache.get(dataUrl);
    if (cached) {
      this.startVoiceBuffer(sceneId, cached, offsetSec);
      return;
    }

    this.decodeAudioDataUrl(dataUrl)
      .then((buf) => {
        if (this.activeVoiceSceneId === sceneId) {
          this.startVoiceBuffer(sceneId, buf, offsetSec);
        }
      })
      .catch(() => {
        if (this.activeVoiceSceneId === sceneId) {
          this.activeVoiceSceneId = null;
        }
      });
  }

  private startVoiceBuffer(sceneId: string, buffer: AudioBuffer, offsetSec: number) {
    if (!this.ctx || !this.masterGain) return;
    if (offsetSec >= buffer.duration - 0.05) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const voiceGain = this.ctx.createGain();
    voiceGain.gain.value = 1.05;
    src.connect(voiceGain);
    voiceGain.connect(this.masterGain);
    src.onended = () => {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
      }
    };
    this.activeVoiceSource = src;
    this.activeVoiceSceneId = sceneId;
    src.start(0, Math.max(0, offsetSec));
  }

  public stopVoice() {
    this.activeVoiceSceneId = null;
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // noop
      }
      this.activeVoiceSource = null;
    }
  }

  public stopAll() {
    this.stopVoice();
    this.stopAmbient();
  }

  public dispose() {
    this.stopAll();
    this.disconnectExportStream();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
