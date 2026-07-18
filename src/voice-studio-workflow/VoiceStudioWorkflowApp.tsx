import { useState, useCallback, useEffect, useRef } from "react";
import {
  FileText,
  Sliders,
  Zap,
  Download,
  Upload,
  CheckCircle,
  Circle,
  ChevronRight,
  Play,
  Pause,
  Music,
  Volume2,
  AlertCircle,
  Sparkles,
  Clock,
  Hash,
  AlignLeft,
  Headphones,
  Radio,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { getJobAudioPreviewUrl, getJobDownloadUrl, type TextToSpeechJob, type VoiceProfile } from "../voice-studio-api/aiVoiceStudioApiClient";
import { useBackendHealth, useGenerateSpeech, useRegisterVoice, useTranscribeVoiceSample, useVoices } from "../voice-studio-server-state/useAiVoiceStudioServerState";

const STEPS = [
  { id: "script", label: "Text", icon: FileText, sublabel: "Write your content" },
  { id: "language", label: "Language", icon: Radio, sublabel: "Choose output language" },
  { id: "settings", label: "Voice Settings", icon: Sliders, sublabel: "Emotion & pacing" },
  { id: "generate", label: "Generate", icon: Zap, sublabel: "Synthesize audio" },
  { id: "export", label: "Export", icon: Download, sublabel: "Download file" },
];

const EMOTIONS = [
  { id: "neutral", label: "Neutral" },
  { id: "warm", label: "Warm" },
  { id: "excited", label: "Excited" },
  { id: "serious", label: "Serious" },
  { id: "calm", label: "Calm" },
  { id: "confident", label: "Confident" },
];

const STYLE_OPTIONS = [
  { id: "neutral", label: "Neutral" },
  { id: "happy", label: "Happy" },
  { id: "calm", label: "Calm" },
  { id: "podcast", label: "Podcast" },
  { id: "news", label: "News" },
  { id: "storytelling", label: "Storytelling" },
];

const STYLE_REFERENCE_MAP: Record<string, string> = {
  neutral: "references/neutral.wav",
  happy: "references/happy.wav",
  calm: "references/calm.wav",
  podcast: "references/podcast.wav",
  news: "references/news.wav",
  storytelling: "references/storytelling.wav",
  warm: "references/warm.wav",
  excited: "references/excited.wav",
  serious: "references/serious.wav",
  confident: "references/confident.wav",
};

const SUPPORTED_VOICE_LANGUAGES = [
  { code: "en", label: "English", engine: "F5-TTS" },
  { code: "as", label: "Assamese", engine: "IndicF5" },
  { code: "bn", label: "Bengali", engine: "IndicF5" },
  { code: "gu", label: "Gujarati", engine: "IndicF5" },
  { code: "hi", label: "Hindi", engine: "IndicF5" },
  { code: "kn", label: "Kannada", engine: "IndicF5" },
  { code: "ml", label: "Malayalam", engine: "IndicF5" },
  { code: "mr", label: "Marathi", engine: "IndicF5" },
  { code: "or", label: "Odia", engine: "IndicF5" },
  { code: "pa", label: "Punjabi", engine: "IndicF5" },
  { code: "ta", label: "Tamil", engine: "IndicF5" },
  { code: "te", label: "Telugu", engine: "IndicF5" },
];

const SAMPLE_SCRIPT = `Welcome to the future of audio production. Today, we're going to explore how artificial intelligence is transforming the way creators build compelling voice content.

Every great piece of audio starts with a vision. Whether you're producing a podcast, an audiobook, a corporate training video, or a marketing campaign — the voice carries the message. It sets the tone, builds trust, and keeps listeners engaged.

Our AI-powered voice studio gives you full control over how your content sounds. You can fine-tune emotion, pacing, and pronunciation with precision that was previously only possible in a professional recording studio.

The result? Studio-quality audio, on demand, at a fraction of the time and cost. Let's get started.`;

const WaveformBars = ({ active }: { active: boolean }) => {
  const bars = Array.from({ length: 36 }, (_, i) => i);
  return (
    <div className="flex items-center gap-px h-10">
      {bars.map((i) => (
        <motion.div
          key={i}
          className="w-1 rounded-full"
          style={{ backgroundColor: active ? "#111111" : "#e5e5e5" }}
          animate={
            active
              ? {
                  height: [
                    `${10 + Math.sin(i * 0.4) * 6}px`,
                    `${18 + Math.cos(i * 0.3 + 1) * 12}px`,
                    `${8 + Math.sin(i * 0.5 + 2) * 8}px`,
                  ],
                }
              : { height: "3px" }
          }
          transition={
            active
              ? { duration: 0.8 + (i % 5) * 0.1, repeat: Infinity, ease: "easeInOut", delay: i * 0.02 }
              : { duration: 0.3 }
          }
        />
      ))}
    </div>
  );
};

const QualityMeter = ({ label, value }: { label: string; value: number }) => {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground font-mono">{label}</span>
        <span className="font-mono text-foreground">{value}%</span>
      </div>
      <div className="h-1 bg-muted rounded-full overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-foreground"
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
      </div>
    </div>
  );
};

const StepLanguageSelect = ({
  language,
  setLanguage,
  selectedVoiceId,
  setSelectedVoiceId,
  setGeneratedJob,
  setScript,
  setVoiceTranscriptPending,
  voices,
}: {
  language: string;
  setLanguage: (language: string) => void;
  selectedVoiceId: string | null;
  setSelectedVoiceId: (id: string | null) => void;
  setGeneratedJob: (job: TextToSpeechJob | null) => void;
  setScript: (script: string) => void;
  setVoiceTranscriptPending: (pending: boolean) => void;
  voices?: VoiceProfile[];
}) => {
  const availableVoices = voices ?? [];
  const voiceOptions = availableVoices.filter((voice) => voice.language === language);
  const selectedVoice = voiceOptions.find((voice) => voice.id === selectedVoiceId) ?? voiceOptions[0];
  const selectedLanguageLabel = SUPPORTED_VOICE_LANGUAGES.find((item) => item.code === language)?.label || language;
  const registerVoice = useRegisterVoice();
  const transcribeVoiceSample = useTranscribeVoiceSample();
  const uploadErrorMessage = registerVoice.error instanceof Error
    ? registerVoice.error.message
    : "Backend upload failed.";
  const transcriptionErrorMessage = transcribeVoiceSample.error instanceof Error
    ? transcribeVoiceSample.error.message
    : "You can still type the script manually.";

  useEffect(() => {
    if (selectedVoice?.id && selectedVoice.id !== selectedVoiceId) {
      setSelectedVoiceId(selectedVoice.id);
      return;
    }
    if (!selectedVoice && selectedVoiceId) {
      setSelectedVoiceId(null);
    }
  }, [language, selectedVoice, selectedVoiceId, setSelectedVoiceId]);

  const handleVoiceFile = useCallback((file: File) => {
    setGeneratedJob(null);
    setVoiceTranscriptPending(true);
    registerVoice.mutate(
      {
        sample: file,
        name: file.name.replace(/\.[^.]+$/, "") || "Untitled Voice",
        language,
      },
      {
        onSuccess: (voice) => {
          setSelectedVoiceId(voice.id);
          transcribeVoiceSample.mutate(voice.id, {
            onSuccess: (transcription) => {
              setScript(transcription.text);
            },
            onSettled: () => {
              setVoiceTranscriptPending(false);
            },
          });
        },
        onError: () => {
          setVoiceTranscriptPending(false);
        },
      }
    );
  }, [language, registerVoice, setGeneratedJob, setScript, setSelectedVoiceId, setVoiceTranscriptPending, transcribeVoiceSample]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Output Language</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Choose your desired language and voice for the generated audio.
        </p>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-4">
        <div>
          <label htmlFor="language-select" className="text-sm font-medium">Language</label>
          <select
            id="language-select"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
            className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none"
          >
            {SUPPORTED_VOICE_LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p className="text-sm font-medium">Voice</p>
          {voiceOptions.length > 0 ? (
            <div className="space-y-2">
              <select
                id="voice-select"
                value={selectedVoice?.id ?? ""}
                onChange={(event) => setSelectedVoiceId(event.target.value)}
                className="mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none"
              >
                {voiceOptions.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.name} - {voice.id.slice(0, 8)}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                {selectedVoice?.description
                  ? "Transcript ready for this voice."
                  : "Transcript missing. It will be created on upload or generated automatically before IndicF5 runs."}
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
              No voice profiles found for {selectedLanguageLabel}. Upload a voice in this language before generating.
            </div>
          )}
        </div>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-3">
        <div>
          <p className="text-sm font-medium">Upload Voice For {selectedLanguageLabel}</p>
          <p className="text-xs text-muted-foreground mt-1">
            This registers a voice profile, selects it, and transcribes the upload into the script box.
          </p>
        </div>
        <input
          id="voice-upload-input"
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              handleVoiceFile(file);
            }
            event.currentTarget.value = "";
          }}
        />
        <label
          htmlFor="voice-upload-input"
          className="flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-3 text-sm font-medium cursor-pointer hover:bg-muted transition-colors"
        >
          <Upload size={15} />
          {registerVoice.isPending ? "Uploading voice..." : `Upload ${selectedLanguageLabel} voice`}
        </label>
        {transcribeVoiceSample.isPending && (
          <p className="text-xs text-muted-foreground">Transcribing uploaded audio into the script box...</p>
        )}
        {transcribeVoiceSample.isSuccess && (
          <p className="text-xs text-muted-foreground">Voice selected and transcript added to Script Editor.</p>
        )}
        {registerVoice.isError && (
          <p className="text-xs text-muted-foreground">Upload failed. {uploadErrorMessage}</p>
        )}
        {transcribeVoiceSample.isError && (
          <p className="text-xs text-muted-foreground">Transcription failed. {transcriptionErrorMessage}</p>
        )}
      </div>

      <div className="border border-border rounded-xl p-4 bg-muted text-sm">
        <div className="flex items-center gap-2 mb-2">
          <Sparkles size={14} className="text-muted-foreground" />
          <span className="font-medium">Voice availability</span>
        </div>
        <p className="text-muted-foreground">{availableVoices.length > 0 ? `${availableVoices.length} voice profile${availableVoices.length === 1 ? "" : "s"} available in the backend.` : "No voice profiles available yet."}</p>
      </div>
    </div>
  );
};

const StepScriptEditor = ({ script, setScript }: { script: string; setScript: (s: string) => void }) => {
  const sentences = script.split(/[.!?]+/).filter((s) => s.trim().length > 5).length;
  const paragraphs = script.split(/\n\n+/).filter((p) => p.trim().length > 0).length;
  const words = script.trim() ? script.trim().split(/\s+/).length : 0;
  const dur = Math.ceil((words / 140) * 60);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Script Editor</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Write or paste your script. The AI will analyze structure, pacing, and pronunciation.
        </p>
      </div>

      <div className="grid grid-cols-4 gap-3">
        {[
          { icon: AlignLeft, label: "Words", value: words.toLocaleString() },
          { icon: Hash, label: "Sentences", value: sentences },
          { icon: AlignLeft, label: "Paragraphs", value: paragraphs },
          { icon: Clock, label: "Duration", value: `${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, "0")}` },
        ].map((stat) => (
          <div key={stat.label} className="border border-border rounded-lg p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <stat.icon size={11} className="text-muted-foreground" />
              <span className="text-xs text-muted-foreground">{stat.label}</span>
            </div>
            <p className="font-mono font-semibold text-base">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="border border-border rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-muted/40">
          <span className="text-xs font-mono text-muted-foreground">SCRIPT.TXT</span>
          <div className="flex gap-1">
            <button onClick={() => setScript(SAMPLE_SCRIPT)} className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded hover:bg-muted transition-colors">
              Load sample
            </button>
            <button onClick={() => setScript("")} className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded hover:bg-muted transition-colors">
              Clear
            </button>
          </div>
        </div>
        <textarea
          value={script}
          onChange={(e) => setScript(e.target.value)}
          placeholder="Start typing your script here…"
          className="w-full bg-transparent p-4 text-sm leading-relaxed resize-none focus:outline-none placeholder:text-muted-foreground/40 min-h-[260px]"
          style={{ fontFamily: "'DM Sans', sans-serif" }}
        />
      </div>

      {words > 10 && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles size={13} className="text-muted-foreground" />
            <span className="text-sm font-medium">AI Analysis</span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs font-mono text-muted-foreground mb-1">DETECTED TONE</p>
              <p className="text-sm">Professional · Informative</p>
            </div>
            <div>
              <p className="text-xs font-mono text-muted-foreground mb-1">READING LEVEL</p>
              <p className="text-sm">Grade 11 · Clear</p>
            </div>
          </div>
          {words > 20 && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-muted text-xs">
              <AlertCircle size={12} className="mt-0.5 shrink-0 text-muted-foreground" />
              <span className="text-muted-foreground">
                Detected <strong className="text-foreground">2 abbreviations</strong> (AI, WAV) — phonetic rules applied automatically.
              </span>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
};

const StepVoiceSettings = ({ emotion, setEmotion, voiceStyle, setVoiceStyle, speed, setSpeed, pauseLength, setPauseLength }: {
  emotion: string; setEmotion: (e: string) => void;
  voiceStyle: string; setVoiceStyle: (style: string) => void;
  speed: number; setSpeed: (n: number) => void;
  pauseLength: number; setPauseLength: (n: number) => void;
}) => {
  const logVoiceSettingChange = useCallback((settingName: string, previousValue: string | number, nextValue: string | number) => {
    console.log("[Voice Settings] parameter changed", {
      setting: settingName,
      previousValue,
      nextValue,
      changedAt: new Date().toISOString(),
    });
  }, []);

  const handleEmotionChange = useCallback((nextEmotion: string) => {
    logVoiceSettingChange("emotion", emotion, nextEmotion);
    setEmotion(nextEmotion);
  }, [emotion, logVoiceSettingChange, setEmotion]);

  const handleSpeedChange = useCallback((nextSpeed: number) => {
    logVoiceSettingChange("speakingSpeed", speed.toFixed(1), nextSpeed.toFixed(1));
    setSpeed(nextSpeed);
  }, [logVoiceSettingChange, setSpeed, speed]);

  const handleStyleChange = useCallback((nextStyle: string) => {
    logVoiceSettingChange("style", voiceStyle, nextStyle);
    setVoiceStyle(nextStyle);
  }, [logVoiceSettingChange, voiceStyle, setVoiceStyle]);

  const handlePauseLengthChange = useCallback((nextPauseLength: number) => {
    logVoiceSettingChange("paragraphPause", (pauseLength / 10).toFixed(1), (nextPauseLength / 10).toFixed(1));
    setPauseLength(nextPauseLength);
  }, [logVoiceSettingChange, pauseLength, setPauseLength]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Voice Settings</h2>
        <p className="text-muted-foreground mt-1 text-sm">Shape the emotional tone, pacing, and delivery of your output.</p>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-3">
        <p className="text-sm font-medium">Emotion</p>
        <div className="grid grid-cols-3 gap-2">
          {EMOTIONS.map((e) => (
            <button
              key={e.id}
              onClick={() => handleEmotionChange(e.id)}
              className="flex items-center justify-between px-3 py-2.5 rounded-lg border text-sm transition-all"
              style={{
                borderColor: emotion === e.id ? "#111111" : "#e5e5e5",
                backgroundColor: emotion === e.id ? "#f5f5f5" : "transparent",
                fontWeight: emotion === e.id ? 500 : 400,
              }}
            >
              {e.label}
              {emotion === e.id && <CheckCircle size={13} />}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-5">
        <p className="text-sm font-medium">Pacing</p>
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Speaking Speed</span>
            <span className="font-mono">{speed.toFixed(1)}x</span>
          </div>
          <input type="range" min={70} max={150} value={speed * 100} onChange={(e) => handleSpeedChange(Number(e.target.value) / 100)} className="w-full accent-foreground" />
          <div className="flex justify-between text-xs font-mono text-muted-foreground">
            <span>0.7x</span><span>1.0x</span><span>1.5x</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Paragraph Pause</span>
            <span className="font-mono">{(pauseLength / 10).toFixed(1)}s</span>
          </div>
          <input type="range" min={3} max={20} value={pauseLength} onChange={(e) => handlePauseLengthChange(Number(e.target.value))} className="w-full accent-foreground" />
          <div className="flex justify-between text-xs font-mono text-muted-foreground">
            <span>0.3s</span><span>1.0s</span><span>2.0s</span>
          </div>
        </div>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-3">
        <p className="text-sm font-medium">Speaking Style</p>
        <div className="grid grid-cols-3 gap-2">
          {STYLE_OPTIONS.map((option) => (
            <button
              key={option.id}
              onClick={() => handleStyleChange(option.id)}
              className="flex items-center justify-between px-3 py-2.5 rounded-lg border text-sm transition-all"
              style={{
                borderColor: voiceStyle === option.id ? "#111111" : "#e5e5e5",
                backgroundColor: voiceStyle === option.id ? "#f5f5f5" : "transparent",
                fontWeight: voiceStyle === option.id ? 500 : 400,
              }}
            >
              {option.label}
              {voiceStyle === option.id && <CheckCircle size={13} />}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-3">
        <p className="text-sm font-medium">Pronunciation Corrections</p>
        <div className="space-y-1">
          {[
            { original: "AI", pronunciation: "ay-eye", auto: true },
            { original: "XTTS", pronunciation: "ex-tee-tee-ess", auto: true },
            { original: "LUFS", pronunciation: "loofs", auto: false },
          ].map((item) => (
            <div key={item.original} className="flex items-center gap-3 py-2 border-b border-border last:border-0">
              <code className="text-xs font-mono bg-muted px-2 py-0.5 rounded">{item.original}</code>
              <ChevronRight size={12} className="text-muted-foreground shrink-0" />
              <span className="text-sm text-muted-foreground italic flex-1">"{item.pronunciation}"</span>
              <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                {item.auto ? "AUTO" : "MANUAL"}
              </span>
            </div>
          ))}
        </div>
        <button className="text-xs text-muted-foreground hover:text-foreground transition-colors">+ Add custom rule</button>
      </div>
    </div>
  );
};

const StepGenerate = ({
  selectedVoiceId,
  script,
  emotion,
  voiceStyle,
  speed,
  pauseLength,
  outputFormat,
  language,
  voiceTranscriptPending,
  setGeneratedJob,
}: {
  selectedVoiceId: string | null;
  script: string;
  emotion: string;
  voiceStyle: string;
  speed: number;
  pauseLength: number;
  outputFormat: "wav" | "mp3";
  language: string;
  voiceTranscriptPending: boolean;
  setGeneratedJob: (job: TextToSpeechJob | null) => void;
}) => {
  const [generating, setGenerating] = useState(false);
  const [done, setDone] = useState(false);
  const [progress, setProgress] = useState<number[]>([]);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [bgMusic, setBgMusic] = useState(false);
  const [sfx, setSfx] = useState(false);
  const generateSpeech = useGenerateSpeech();
  const generationErrorMessage = generateSpeech.error instanceof Error
    ? generateSpeech.error.message
    : "Check that the FastAPI backend is running.";

  const displayParagraphs = script.split(/\n\n+/).filter((p) => p.trim().length > 0);
  const canGenerate = Boolean(selectedVoiceId) && script.trim().length > 0 && !voiceTranscriptPending;

  const handleGenerate = () => {
    if (!canGenerate || !selectedVoiceId) return;
    setGenerating(true);
    setDone(false);
    setProgress([]);
    setGeneratedJob(null);
    let current = 0;
    const tick = () => {
      if (current >= displayParagraphs.length) {
        generateSpeech.mutate(
          {
            voiceId: selectedVoiceId,
            text: script,
            emotion,
            speed,
            pauseSeconds: pauseLength / 10,
            qualityMode: "balanced",
            outputFormat,
            language,
          },
          {
            onSuccess: (job) => {
              setGeneratedJob(job);
              setGenerating(false);
              setDone(true);
            },
            onError: () => {
              setGenerating(false);
            },
          }
        );
        return;
      }
      setProgress((prev) => [...prev, current]);
      current++;
      setTimeout(tick, 700 + Math.random() * 500);
    };
    tick();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Generate Audio</h2>
        <p className="text-muted-foreground mt-1 text-sm">Voice cloning via XTTS · Each paragraph synthesized independently and stitched.</p>
      </div>

      {!selectedVoiceId && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-muted text-sm">
          <AlertCircle size={14} className="shrink-0 text-muted-foreground" />
          <span className="text-muted-foreground">No voice selected. Choose a language and voice in the previous step.</span>
        </div>
      )}

      {voiceTranscriptPending && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-muted text-sm">
          <AlertCircle size={14} className="shrink-0 text-muted-foreground" />
          <span className="text-muted-foreground">Voice transcription is still running. Generation will unlock when it finishes.</span>
        </div>
      )}

      {generateSpeech.isError && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-muted text-sm">
          <AlertCircle size={14} className="shrink-0 text-muted-foreground" />
          <span className="text-muted-foreground">Generation failed. {generationErrorMessage}</span>
        </div>
      )}

      <div className="border border-border rounded-xl p-5 space-y-3">
        <p className="text-sm font-medium">Enhancement Options</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: "Audio Quality Enhancement", desc: "De-noise, de-reverb", active: true, locked: true },
            { label: "Loudness Normalization", desc: "Target: −16 LUFS", active: true, locked: true },
            { label: "Background Music", desc: "Ambient underscore", active: bgMusic, locked: false, toggle: () => setBgMusic(!bgMusic) },
            { label: "Sound Effects", desc: "Auto scene matching", active: sfx, locked: false, toggle: () => setSfx(!sfx) },
          ].map((opt) => (
            <div
              key={opt.label}
              onClick={opt.locked ? undefined : opt.toggle}
              className={`border rounded-lg p-3 transition-all ${!opt.locked ? "cursor-pointer" : ""}`}
              style={{ borderColor: opt.active ? "#111111" : "#e5e5e5", backgroundColor: opt.active ? "#f5f5f5" : "transparent" }}
            >
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-sm font-medium">{opt.label}</span>
                <div className="w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0"
                  style={{ borderColor: opt.active ? "#111111" : "#d4d4d4", backgroundColor: opt.active ? "#111111" : "transparent" }}>
                  {opt.active && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{opt.desc}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">{displayParagraphs.length} Segments</p>
          {done && <span className="text-xs font-mono text-muted-foreground">COMPLETE</span>}
        </div>
        <div className="space-y-1.5 max-h-52 overflow-y-auto">
          {displayParagraphs.map((para, i) => {
            const isComplete = progress.includes(i);
            const isCurrent = generating && progress.length === i;
            return (
              <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg transition-colors" style={{ backgroundColor: isComplete ? "#f5f5f5" : "transparent" }}>
                <div className="shrink-0 w-5">
                  {isComplete ? (
                    <CheckCircle size={15} />
                  ) : isCurrent ? (
                    <motion.div className="w-3.5 h-3.5 rounded-full border-2 border-foreground border-t-transparent"
                      animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }} />
                  ) : (
                    <Circle size={15} className="text-muted-foreground/30" />
                  )}
                </div>
                <p className="text-xs text-muted-foreground flex-1 truncate">{para.slice(0, 80)}</p>
                {isComplete && (
                  <button onClick={() => setPlayingIndex(playingIndex === i ? null : i)}
                    className="shrink-0 w-6 h-6 rounded-full border border-border flex items-center justify-center hover:bg-muted transition-colors">
                    {playingIndex === i ? <Pause size={9} /> : <Play size={9} />}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {playingIndex !== null && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border border-border rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-foreground flex items-center justify-center">
              <Headphones size={13} className="text-background" />
            </div>
            <div className="flex-1">
              <p className="text-xs font-mono text-muted-foreground mb-1">PARAGRAPH {playingIndex + 1} PREVIEW</p>
              <WaveformBars active />
            </div>
          </div>
        </motion.div>
      )}

      <button
        onClick={handleGenerate}
      disabled={!canGenerate || generating}
        className="w-full py-3 rounded-xl font-medium text-sm bg-foreground text-background transition-opacity flex items-center justify-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-80"
      >
        {generating ? (
          <><motion.div className="w-4 h-4 rounded-full border-2 border-background border-t-transparent"
            animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }} />Generating…</>
        ) : done ? (
          <><CheckCircle size={15} />Regenerate</>
        ) : (
          <><Zap size={15} />Generate Voice</>
        )}
      </button>
    </div>
  );
};

const StepExport = ({
  generatedJob,
  setGeneratedJob,
  selectedVoiceId,
  script,
  emotion,
  voiceStyle,
  speed,
  pauseLength,
  outputFormat,
  language,
  voiceTranscriptPending,
  setOutputFormat,
}: {
  generatedJob: TextToSpeechJob | null;
  setGeneratedJob: (job: TextToSpeechJob | null) => void;
  selectedVoiceId: string | null;
  script: string;
  emotion: string;
  voiceStyle: string;
  speed: number;
  pauseLength: number;
  outputFormat: "wav" | "mp3";
  language: string;
  voiceTranscriptPending: boolean;
  setOutputFormat: (format: "wav" | "mp3") => void;
}) => {
  const [quality, setQuality] = useState<"standard" | "high" | "lossless">("high");
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [lastExportSignature, setLastExportSignature] = useState<string | null>(null);
  const exportPreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const generateSpeech = useGenerateSpeech();

  const generatedJobMatchesFormat = generatedJob?.output_path?.toLowerCase().endsWith(`.${outputFormat}`) ?? false;
  const previewAudioUrl = generatedJob ? getJobAudioPreviewUrl(generatedJob.id) : undefined;
  const paragraphCount = Math.max(1, script.split(/\n\n+/).filter((paragraph) => paragraph.trim().length > 0).length);
  const qualityModeByExportQuality = {
    standard: "fast",
    high: "balanced",
    lossless: "high",
  } as const;
  const canExport = Boolean(selectedVoiceId) && script.trim().length > 0 && !voiceTranscriptPending;
  const currentExportSignature = JSON.stringify({
    outputFormat,
    quality,
    pauseSeconds: pauseLength / 10,
    speed,
    emotion,
    voiceStyle,
    language,
    script,
    voiceId: selectedVoiceId,
  });

  useEffect(() => {
    setExported(false);
    setPreviewing(false);
    exportPreviewAudioRef.current?.pause();
  }, [outputFormat]);

  const togglePreviewAudio = useCallback(() => {
    if (!exportPreviewAudioRef.current) return;
    if (previewing) {
      exportPreviewAudioRef.current.pause();
      setPreviewing(false);
      return;
    }
    exportPreviewAudioRef.current.play();
    setPreviewing(true);
  }, [previewing]);

  const handleExport = () => {
    if (generatedJob && generatedJobMatchesFormat && lastExportSignature === currentExportSignature) {
      window.open(getJobDownloadUrl(generatedJob.id), "_blank", "noopener,noreferrer");
      setExported(true);
      return;
    }
    if (!canExport || !selectedVoiceId) return;
    setExporting(true);
    generateSpeech.mutate(
      {
        voiceId: selectedVoiceId,
        text: script,
        emotion,
        speed,
        pauseSeconds: pauseLength / 10,
        qualityMode: qualityModeByExportQuality[quality],
        outputFormat,
        language,
      },
      {
        onSuccess: (job) => {
          setGeneratedJob(job);
          setLastExportSignature(currentExportSignature);
          setExporting(false);
          setExported(true);
          window.open(getJobDownloadUrl(job.id), "_blank", "noopener,noreferrer");
        },
        onError: () => {
          setExporting(false);
        },
      }
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Export</h2>
        <p className="text-muted-foreground mt-1 text-sm">Choose your format and download the final audio.</p>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-3">
        <p className="text-sm font-medium">Output Summary</p>
        <div className="grid grid-cols-2 gap-y-3 text-sm">
          {[
            { label: "Total Duration", value: "4:32" },
            { label: "Segments", value: paragraphCount.toString() },
            { label: "Loudness", value: "−16 LUFS" },
            { label: "Job", value: generatedJob ? generatedJob.id.slice(0, 8) : "Not generated" },
          ].map((item) => (
            <div key={item.label}>
              <p className="text-xs font-mono text-muted-foreground mb-0.5">{item.label}</p>
              <p className="font-medium">{item.value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-4">
        <div>
          <p className="text-sm font-medium mb-2">Format</p>
          <div className="grid grid-cols-2 gap-2">
            {(["wav", "mp3"] as const).map((f) => (
              <button key={f} onClick={() => setOutputFormat(f)}
                className="py-2.5 rounded-lg border text-sm font-mono uppercase tracking-widest transition-all"
                style={{ borderColor: outputFormat === f ? "#111111" : "#e5e5e5", backgroundColor: outputFormat === f ? "#f5f5f5" : "transparent", fontWeight: outputFormat === f ? 600 : 400 }}>
                .{f}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-sm font-medium mb-2">Quality</p>
          <div className="space-y-1.5">
            {([
              { id: "standard", label: "Fast", desc: "16 steps - quicker draft" },
              { id: "high", label: "Balanced", desc: "24 steps - default" },
              { id: "lossless", label: "High", desc: "32 steps - slower" },
            ] as const).map((q) => (
              <button key={q.id} onClick={() => setQuality(q.id)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg border text-sm transition-all"
                style={{ borderColor: quality === q.id ? "#111111" : "#e5e5e5", backgroundColor: quality === q.id ? "#f5f5f5" : "transparent" }}>
                <div className="flex items-center gap-2">
                  <div className="w-3.5 h-3.5 rounded-full border flex items-center justify-center"
                    style={{ borderColor: quality === q.id ? "#111111" : "#d4d4d4" }}>
                    {quality === q.id && <div className="w-1.5 h-1.5 rounded-full bg-foreground" />}
                  </div>
                  <span style={{ fontWeight: quality === q.id ? 500 : 400 }}>{q.label}</span>
                </div>
                <span className="font-mono text-xs text-muted-foreground">{q.desc}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Preview Before Download</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {generatedJob ? "Plays the generated audio job." : "Preview will be available after generating audio."}
            </p>
          </div>
          <button
            onClick={togglePreviewAudio}
            disabled={!previewAudioUrl}
            className="w-9 h-9 rounded-full bg-foreground flex items-center justify-center transition-opacity hover:opacity-80 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {previewing ? <Pause size={13} className="text-background" /> : <Play size={13} className="text-background ml-px" />}
          </button>
        </div>
        {previewAudioUrl && (
          <audio
            ref={exportPreviewAudioRef}
            src={previewAudioUrl}
            onEnded={() => setPreviewing(false)}
            className="hidden"
          />
        )}
        <div className="flex items-center gap-3">
          <WaveformBars active={previewing} />
          <span className="text-xs font-mono text-muted-foreground">{previewing ? "ON" : "OFF"}</span>
        </div>
      </div>

      <button
        onClick={handleExport}
        disabled={exporting || generateSpeech.isPending || !canExport}
        className="w-full py-3 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-40"
        style={{ backgroundColor: exported ? "#f5f5f5" : "#111111", color: exported ? "#111111" : "#ffffff", border: exported ? "1px solid #e5e5e5" : "none" }}
      >
        {exporting || generateSpeech.isPending ? (
          <><motion.div className="w-4 h-4 rounded-full border-2 border-white border-t-transparent"
            animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }} />Exporting…</>
        ) : exported ? (
          <><CheckCircle size={15} />Download Again</>
        ) : (
          <><Download size={15} />Download .{outputFormat.toUpperCase()}</>
        )}
      </button>

      {exported && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center p-4 rounded-xl bg-muted">
          <p className="text-sm font-medium">voice_output_2026-07-16.{outputFormat}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Export complete</p>
        </motion.div>
      )}
    </div>
  );
};

const VoiceStudioWorkflowApp = () => {
  const [activeStep, setActiveStep] = useState(0);
  const [script, setScript] = useState("");
  const [emotion, setEmotion] = useState("warm");
  const [voiceStyle, setVoiceStyle] = useState("podcast");
  const [speed, setSpeed] = useState(1.0);
  const [pauseLength, setPauseLength] = useState(8);
  const [generatedJob, setGeneratedJob] = useState<TextToSpeechJob | null>(null);
  const [outputFormat, setOutputFormat] = useState<"wav" | "mp3">("wav");
  const [language, setLanguage] = useState("en");
  const [selectedVoiceId, setSelectedVoiceId] = useState<string | null>(null);
  const [voiceTranscriptPending, setVoiceTranscriptPending] = useState(false);
  const backendHealth = useBackendHealth();
  const voices = useVoices();

  const stepComponents = [
    <StepScriptEditor key="script" script={script} setScript={setScript} />,
    <StepLanguageSelect key="language" language={language} setLanguage={setLanguage} selectedVoiceId={selectedVoiceId} setSelectedVoiceId={setSelectedVoiceId} setGeneratedJob={setGeneratedJob} setScript={setScript} setVoiceTranscriptPending={setVoiceTranscriptPending} voices={voices.data} />,
    <StepVoiceSettings key="settings" emotion={emotion} setEmotion={setEmotion} voiceStyle={voiceStyle} setVoiceStyle={setVoiceStyle} speed={speed} setSpeed={setSpeed} pauseLength={pauseLength} setPauseLength={setPauseLength} />,
    <StepGenerate key="generate" selectedVoiceId={selectedVoiceId} script={script} emotion={emotion} voiceStyle={voiceStyle} speed={speed} pauseLength={pauseLength} outputFormat={outputFormat} language={language} voiceTranscriptPending={voiceTranscriptPending} setGeneratedJob={setGeneratedJob} />,
    <StepExport key="export" generatedJob={generatedJob} setGeneratedJob={setGeneratedJob} selectedVoiceId={selectedVoiceId} script={script} emotion={emotion} voiceStyle={voiceStyle} speed={speed} pauseLength={pauseLength} outputFormat={outputFormat} language={language} voiceTranscriptPending={voiceTranscriptPending} setOutputFormat={setOutputFormat} />,
  ];

  const stepStatus = (i: number) => {
    if (i === 0) return script.trim().length > 0 ? "done" : i === activeStep ? "active" : "pending";
    if (i === 1) return Boolean(selectedVoiceId) ? "done" : i === activeStep ? "active" : "pending";
    if (i < activeStep) return "done";
    if (i === activeStep) return "active";
    return "pending";
  };

  return (
    <div className="min-h-screen flex flex-col bg-background" style={{ fontFamily: "'DM Sans', sans-serif" }}>
      {/* Header */}
      <header className="border-b border-border px-6 py-4 flex items-center justify-between sticky top-0 bg-background z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-foreground flex items-center justify-center">
            <Radio size={14} className="text-background" />
          </div>
          <span className="font-semibold tracking-tight">VoiceStudio</span>
        </div>
        <div className="flex items-center gap-3">          <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-1 rounded">
            API {backendHealth.isSuccess ? "ONLINE" : backendHealth.isLoading ? "CHECKING" : "OFFLINE"}
          </span>
          <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-1 rounded">
            VOICES {voices.data?.length ?? 0}
          </span>
          <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-1 rounded">XTTS-v2 · F5-TTS</span>
          <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-xs font-medium">S</div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden" style={{ minHeight: "calc(100vh - 57px)" }}>
        {/* Sidebar */}
        <nav className="w-56 shrink-0 border-r border-border p-3 space-y-0.5 overflow-y-auto bg-sidebar">
          <p className="text-xs font-mono text-muted-foreground px-3 pb-2 pt-1">PIPELINE</p>
          {STEPS.map((step, i) => {
            const status = stepStatus(i);
            const isActive = activeStep === i;
            return (
              <button
                key={step.id}
                onClick={() => setActiveStep(i)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors"
                style={{ backgroundColor: isActive ? "#f0f0f0" : "transparent" }}
              >
                <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                  style={{ backgroundColor: isActive ? "#111111" : status === "done" ? "#f0f0f0" : "#f0f0f0" }}>
                  {status === "done" && !isActive ? (
                    <CheckCircle size={13} className="text-foreground" />
                  ) : (
                    <step.icon size={13} style={{ color: isActive ? "#ffffff" : "#888888" }} />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm truncate" style={{ fontWeight: isActive ? 500 : 400, color: isActive ? "#111111" : "#888888" }}>
                    {step.label}
                  </p>
                </div>
              </button>
            );
          })}

          <div className="pt-4 mt-3 border-t border-border space-y-0.5">
            <p className="text-xs font-mono text-muted-foreground px-3 pb-2">POST-PROCESS</p>
            {[
              { icon: Volume2, label: "Loudness", value: "−16 LUFS" },
              { icon: Music, label: "Background", value: "Off" },
              { icon: Headphones, label: "Preview", value: "Ready" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2.5 px-3 py-2">
                <item.icon size={12} className="text-muted-foreground" />
                <span className="text-xs text-muted-foreground flex-1">{item.label}</span>
                <span className="text-xs font-mono text-muted-foreground">{item.value}</span>
              </div>
            ))}
          </div>
        </nav>

        {/* Main */}
        <main className="flex-1 overflow-y-auto p-8 max-w-xl mx-auto w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeStep}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
            >
              {stepComponents[activeStep]}
            </motion.div>
          </AnimatePresence>

          <div className="flex items-center justify-between mt-10 pt-6 border-t border-border">
            <button
              onClick={() => setActiveStep(Math.max(0, activeStep - 1))}
              disabled={activeStep === 0}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronRight size={14} className="rotate-180" />
              Previous
            </button>
            <div className="flex items-center gap-1.5">
              {STEPS.map((_, i) => (
                <button key={i} onClick={() => setActiveStep(i)} className="rounded-full transition-all"
                  style={{ width: i === activeStep ? "18px" : "6px", height: "6px", backgroundColor: i === activeStep ? "#111111" : i < activeStep ? "#cccccc" : "#e5e5e5" }} />
              ))}
            </div>
            <button
              onClick={() => setActiveStep(Math.min(STEPS.length - 1, activeStep + 1))}
              disabled={activeStep === STEPS.length - 1}
              className="flex items-center gap-1.5 text-sm font-medium hover:opacity-60 transition-opacity disabled:opacity-30 disabled:cursor-not-allowed"
            >
              Next
              <ChevronRight size={14} />
            </button>
          </div>
        </main>
      </div>
    </div>
  );
};

export default VoiceStudioWorkflowApp;
