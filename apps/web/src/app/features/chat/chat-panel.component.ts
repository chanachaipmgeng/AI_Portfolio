import { AudioSfxService } from '../../core/audio-sfx.service';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { ChatMessage, ChatSessionService, ChatSource } from '../../core/chat-session.service';
import { LocaleService } from '../../core/locale.service';
import { MarkdownPipe } from '../../core/markdown.pipe';
import { TranslatePipe } from '../../core/translate.pipe';
import { CHAT_ICONS } from '../../shared/icons';
import { AuraOrbComponent } from './aura-orb.component';
import { SpeakControllerService } from './speak-controller.service';
import { unlockSpeechPlayback } from './unlock-speech';
import { VoiceCaptureService, MAX_RECORD_SECONDS as VOICE_MAX_RECORD_SECONDS } from './voice-capture.service';

export { MAX_RECORD_SECONDS } from './voice-capture.service';

/** Transcript + composer shared by the shell Ask dock. */
@Component({
  selector: 'app-chat-panel',
  standalone: true,
  imports: [FormsModule, TranslatePipe, RouterLink, MarkdownPipe, AuraOrbComponent, ...CHAT_ICONS],
  providers: [VoiceCaptureService, SpeakControllerService],
  templateUrl: './chat-panel.component.html',
  styleUrl: './chat-panel.component.scss',
  host: { '[class.panel--dock]': 'variant() === "dock"' },
})
export class ChatPanelComponent implements OnDestroy {
  readonly variant = input<'page' | 'dock'>('page');

  readonly locale = inject(LocaleService);
  readonly session = inject(ChatSessionService);
  private readonly voice = inject(VoiceCaptureService);
  private readonly speak = inject(SpeakControllerService);
  private readonly sfx = inject(AudioSfxService);

  readonly question = this.session.question;
  readonly messages = this.session.messages;
  readonly streaming = this.session.streaming;
  readonly streamStage = this.session.streamStage;
  readonly error = this.session.error;
  readonly rateLimited = this.session.rateLimited;

  /** Source id currently shown in citation preview (hover / keyboard focus). */
  readonly previewSourceId = signal<string | null>(null);
  readonly micState = this.voice.micState;
  readonly sttEngine = this.voice.sttEngine;
  readonly autoSend = this.voice.autoSend;
  readonly ttsVoices = this.speak.ttsVoices;
  readonly ttsVoiceId = this.speak.ttsVoiceId;
  readonly ttsProviders = this.speak.ttsProviders;
  readonly gestureControl = this.speak.gestureControl;
  readonly recordSeconds = this.voice.recordSeconds;
  readonly reviewCountdown = this.voice.reviewCountdown;
  readonly voiceFlow = this.voice.voiceFlow;
  readonly voiceRetryAvailable = this.voice.voiceRetryAvailable;
  readonly speakingId = this.speak.speakingId;
  readonly speakingText = this.speak.speakingText;
  readonly speakingMessage = this.speak.speakingMessage;
  readonly copiedId = signal<string | null>(null);
  readonly showJump = signal(false);
  readonly ttsSupported = this.speak.ttsSupported;
  readonly maxRecordSeconds = VOICE_MAX_RECORD_SECONDS;

  private readonly transcript = viewChild<ElementRef<HTMLElement>>('transcript');
  private readonly questionBox = viewChild<ElementRef<HTMLTextAreaElement>>('questionBox');

  readonly micAriaLabel = computed(() => {
    const state = this.micState();
    this.locale.locale();
    if (state === 'listening') {
      return this.locale.t('chat.stopVoice');
    }
    if (state === 'transcribing') {
      return this.locale.t('chat.transcribing');
    }
    if (state === 'unsupported') {
      return this.locale.t('chat.voiceUnsupported');
    }
    if (state === 'denied') {
      return this.locale.t('chat.micDeniedAria');
    }
    return this.locale.t('chat.startVoice');
  });

  readonly recordClock = computed(() => {
    const s = this.recordSeconds();
    return `0:${String(s).padStart(2, '0')} / 0:${VOICE_MAX_RECORD_SECONDS}`;
  });

  /** 1 transcribe · 2 search · 3 answer — only while a voice question is in flight. */
  readonly voiceStep = computed<0 | 1 | 2 | 3>(() => {
    if (!this.voiceFlow()) {
      return 0;
    }
    if (this.micState() === 'transcribing') {
      return 1;
    }
    if (this.streaming()) {
      return this.streamStage() ? 2 : 3;
    }
    return 0;
  });

  readonly micLevel = this.voice.micLevel;
  readonly speakLevel = this.speak.speakLevel;
  readonly waveBars = this.voice.waveBars;

  readonly auraLevel = computed(() => {
    if (this.micState() === 'listening') {
      return this.micLevel();
    }
    if (this.speakingId()) {
      return this.speakLevel();
    }
    return 0;
  });

  readonly suggestedPrompts = computed(() => {
    this.locale.locale();
    return this.locale.list('chat.suggestedPrompts').slice(0, 3);
  });

  readonly contextPrompt = computed(() => {
    const context = this.session.pageContext();
    this.locale.locale();
    if (!context) {
      return null;
    }
    return this.locale.t('chat.contextPrompt', { title: context.title });
  });

  private playbackContext: AudioContext | null = null;
  private stickToBottom = true;
  private programmaticScroll = false;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.sfx.playStartup();
    effect(() => {
      this.messages();
      this.streaming();
      this.streamStage();
      untracked(() => queueMicrotask(() => this.scrollTranscript()));
    });
    effect(() => {
      const req = this.voice.focusComposerRequest();
      if (req <= 0) {
        return;
      }
      untracked(() => queueMicrotask(() => this.questionBox()?.nativeElement.focus()));
    });
    effect(() => {
      const loc = this.locale.locale();
      untracked(() => {
        const current = this.question().trim();
        const enDefault = this.locale.tIn('en', 'chat.defaultQuestion');
        const thDefault = this.locale.tIn('th', 'chat.defaultQuestion');
        if (!current || current === enDefault || current === thDefault) {
          this.question.set(this.locale.tIn(loc, 'chat.defaultQuestion'));
        }
      });
    });
  }

  ngOnDestroy(): void {
    this.voice.destroy();
    this.speak.destroy();
    if (this.copyTimer) {
      clearTimeout(this.copyTimer);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onGlobalKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.speakingId()) {
      event.preventDefault();
      event.stopPropagation();
      this.stopSpeaking();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      this.toggleVoice();
    }
  }

  onStageKey(event: KeyboardEvent): void {
    if (event.key !== 'Escape') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.stopSpeaking();
  }

  onTranscriptScroll(): void {
    if (this.programmaticScroll) {
      return;
    }
    const el = this.transcript()?.nativeElement;
    if (!el) {
      return;
    }
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    this.stickToBottom = distance < 80;
    this.showJump.set(!this.stickToBottom && this.messages().length > 0);
  }

  jumpToLatest(): void {
    this.stickToBottom = true;
    this.scrollTranscript(true);
  }

  onQuestionInput(value: string): void {
    this.question.set(value);
    this.voice.onQuestionTyped();
  }

  onQuestionKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void this.ask();
    }
  }

  async copyAnswer(message: ChatMessage): Promise<void> {
    if (!message.text.trim()) {
      return;
    }
    try {
      await navigator.clipboard.writeText(message.text);
      this.copiedId.set(message.id);
      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
      }
      this.copyTimer = setTimeout(() => {
        if (this.copiedId() === message.id) {
          this.copiedId.set(null);
        }
      }, 1600);
    } catch {
      this.copiedId.set(null);
    }
  }

  toggleVoice(): void {
    this.sfx.playTick();
    this.voice.toggleVoice();
  }

  toggleAutoSend(): void {
    this.voice.toggleAutoSend();
  }

  onTtsVoiceChange(event: Event): void {
    this.speak.onTtsVoiceChange(event);
  }

  toggleGestureControl(): void {
    this.speak.toggleGestureControl();
  }

  cancelReview(): void {
    this.voice.cancelReview();
  }

  retryVoice(): void {
    this.voice.retryVoice();
  }

  useSuggestedPrompt(prompt: string): void {
    if (this.streaming() || this.micState() === 'listening' || this.micState() === 'transcribing') {
      return;
    }
    this.cancelReview();
    this.question.set(prompt);
    this.error.set(null);
    void this.ask();
  }

  stopStreaming(): void {
    this.session.stopStreaming();
  }

  async ask(): Promise<void> {
    this.sfx.playTick();
    this.voice.prepareForManualAsk();
    this.stopSpeaking();
    this.previewSourceId.set(null);
    this.playbackContext = unlockSpeechPlayback(this.playbackContext) ?? this.playbackContext;
    await this.session.ask();
  }

  toggleSpeak(message: ChatMessage): void {
    this.speak.toggleSpeak(message);
  }

  stopSpeaking(): void {
    this.speak.stopSpeaking();
  }

  sendFeedback(message: ChatMessage, rating: 'up' | 'down'): void {
    void this.session.sendFeedback(message, rating);
  }

  showSourcePreview(sourceId: string): void {
    this.previewSourceId.set(sourceId);
  }

  hideSourcePreview(sourceId: string): void {
    if (this.previewSourceId() === sourceId) {
      this.previewSourceId.set(null);
    }
  }

  sourcePreview(source: ChatSource): string {
    if (source.snippet?.trim()) {
      return source.snippet.trim();
    }
    const bits = [source.kind, source.channel, source.score != null ? `score ${source.score}` : null]
      .filter(Boolean)
      .join(' · ');
    return bits || source.label;
  }

  caseStudyHref(source: ChatSource): string | null {
    if (source.kind !== 'Project' || !source.slug?.trim()) {
      return null;
    }
    return `/work/${source.slug.trim()}`;
  }

  sourceCited(message: ChatMessage, source: ChatSource): boolean {
    const text = message.text.toLowerCase();
    const label = source.label.trim().toLowerCase();
    if (!label) {
      return false;
    }
    return text.includes(label) || text.includes(`(${source.kind.toLowerCase()}: ${label})`);
  }

  isLast(message: ChatMessage): boolean {
    return this.session.isLastMessage(message.id);
  }

  onCiteHover(event: Event): void {
    const mark = (event.target as HTMLElement | null)?.closest?.('.cite') as HTMLElement | null;
    const id = mark?.dataset['source'];
    if (id) {
      this.previewSourceId.set(id);
    }
  }

  onCiteLeave(event: Event): void {
    const mark = (event.target as HTMLElement | null)?.closest?.('.cite');
    if (mark) {
      this.previewSourceId.set(null);
    }
  }

  onCiteClick(event: Event): void {
    const mark = (event.target as HTMLElement | null)?.closest?.('.cite') as HTMLElement | null;
    const id = mark?.dataset['source'];
    if (!id) {
      return;
    }
    document.getElementById(`cite-chip-${id}`)?.focus();
  }

  private scrollTranscript(force = false): void {
    const el = this.transcript()?.nativeElement;
    if (!el || (!force && !this.stickToBottom)) {
      return;
    }
    this.programmaticScroll = true;
    el.scrollTop = el.scrollHeight;
    this.stickToBottom = true;
    this.showJump.set(false);
    requestAnimationFrame(() => {
      this.programmaticScroll = false;
    });
  }
}
