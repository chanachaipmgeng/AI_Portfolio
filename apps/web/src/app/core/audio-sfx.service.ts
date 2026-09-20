import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AudioSfxService {
  private audioCtx: AudioContext | null = null;
  readonly enabled = signal<boolean>(this.loadPref());

  constructor() {
    // Attempt to initialize context on first user interaction if enabled
    if (typeof window !== 'undefined') {
      window.addEventListener('click', () => this.initContext(), { once: true });
    }
  }

  toggle(): void {
    const next = !this.enabled();
    this.enabled.set(next);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('ai-portfolio-sfx', next ? '1' : '0');
    }
    if (next) this.playTick();
  }

  private loadPref(): boolean {
    if (typeof localStorage === 'undefined') return true;
    const val = localStorage.getItem('ai-portfolio-sfx');
    return val !== '0';
  }

  private initContext(): void {
    if (!this.audioCtx && typeof window !== 'undefined' && (window as any).AudioContext) {
      this.audioCtx = new (window as any).AudioContext();
    }
  }

  /** Subtle tick for hover or focus */
  playTick(): void {
    if (!this.enabled() || !this.audioCtx) return;
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, this.audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, this.audioCtx.currentTime + 0.05);
    
    gain.gain.setValueAtTime(0, this.audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.05, this.audioCtx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.05);
    
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    
    osc.start();
    osc.stop(this.audioCtx.currentTime + 0.05);
  }

  /** Cyber beep for actions (e.g. clicking a HUD button, starting vision) */
  playBeep(): void {
    if (!this.enabled() || !this.audioCtx) return;
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    
    osc.type = 'square';
    osc.frequency.setValueAtTime(1200, this.audioCtx.currentTime);
    osc.frequency.setValueAtTime(1800, this.audioCtx.currentTime + 0.05);
    
    gain.gain.setValueAtTime(0, this.audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.03, this.audioCtx.currentTime + 0.02);
    gain.gain.linearRampToValueAtTime(0, this.audioCtx.currentTime + 0.1);
    
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    
    osc.start();
    osc.stop(this.audioCtx.currentTime + 0.1);
  }

  /** Start or enter sound */
  playStartup(): void {
    if (!this.enabled() || !this.audioCtx) return;
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
    
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, this.audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(800, this.audioCtx.currentTime + 0.3);
    
    gain.gain.setValueAtTime(0, this.audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(0.02, this.audioCtx.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + 0.3);
    
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    
    osc.start();
    osc.stop(this.audioCtx.currentTime + 0.3);
  }
}
