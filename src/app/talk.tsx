import { AudioQuality, IOSOutputFormat, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import { useHush } from '@/ui/music';
import * as Speech from 'expo-speech';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { PhoneOff } from 'lucide-react-native';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeRedactor } from '@/agent/pii';
import { BUDGET_GOODBYE, newCall, type TurnResult } from '@/agent/turn';
import { callNow } from '@/help/send';
import { classify } from '@/safety/classify';
import type { Action } from '@/safety/router';
import { isLimit, ProxyError, proxyLlm, streamProxyLlm, takeModels } from '@/backend/llm';
import { Ring } from '../../modules/haalchaal-ring';
import { pairedProfile } from '@/backend/profile';
import { transcribe } from '@/backend/stt';
import { newConversation, converse, type Conversation } from '@/call/conversation';
import { callMedicineRows } from '@/call/medicines';
import { fluencyScore, localDate, recallScore, storyOutcome, wordsUsed } from '@/call/plan';
import { prepareCall } from '@/call/prepare';
import { addTurn, newRecord, type CallRecord } from '@/call/record';
import type { Lap, TurnStat } from '@/call/trace';
import { emptyBook } from '@/memory/memories';
import { rememberCall, rememberTurn } from '@/memory/store';
import { playNote, stopNote } from '@/notes/audio';
import type { OpeningStep } from '@/notes/check';
import { markDelivered } from '@/notes/notes';
import { raiseAlerts, saveCall, saveStoryOutcome, saveTrace } from '@/sync/device';
import { compileProfile, type AgentConfig } from '@/profile/compile';
import { CallOrb } from '@/ui/CallOrb';
import { Button } from '@/ui/components';
import { playSound } from '@/ui/sounds';
import { callStates, density, fonts, palette, radius, space } from '@/ui/tokens';
import { speakHindi } from '@/voice/hindi';
import { continuation, earlyStart } from '@/voice/stream';
import { turnDetector } from '@/voice/turnTaking';

// A conversation with Saathi like a phone call: she speaks, then listens on her own,
// and the parent's turn ends when they fall quiet, with no taps. Everything runs through
// the real engine (safety checks, the model through the server proxy, output checks,
// fallback). "Type instead" shows the written chat, where the web demo starts.

const DEMO_PROFILE = compileProfile({
  elder: { name: 'Kamla Devi', addressAs: 'Amma' },
  routines: [{ label: 'shaam ki walk', when: 'evening' }],
  interests: ['cricket', 'purane gaane', 'khana banana'],
  people: [{ name: 'Rohit', relation: 'beta' }, { name: 'Mrs Verma', relation: 'padosi' }],
});

// Speech only: mono 16 kHz (what the recogniser works at) and a low bitrate, so a turn uploads fast.
const VOICE_REC: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  isMeteringEnabled: true,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM },
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
};
const POLL_MS = 100;
const AFTER_SPEECH_MS = 300; // the last of Saathi's voice leaves the speaker before the mic opens

type Line = { who: 'parent' | 'saathi'; text: string; tag?: string };
/** waiting: the parent's move (nothing heard twice, an error, or no microphone). */
type Phase = 'speaking' | 'listening' | 'thinking' | 'waiting';

const greeting = (addressAs: string) => `नमस्ते ${addressAs}! आज दिन कैसा रहा?`;
const checkIn = (c: AgentConfig) =>
  `${c.addressAs}, ${c.gender === 'male' ? 'क्या आप मुझे सुन पा रहे हैं?' : c.gender === 'female' ? 'क्या आप मुझे सुन पा रही हैं?' : 'मेरी आवाज़ आ रही है?'} मैं सुन रही हूँ, आप बोलिए।`;
const WAIT_LINE = 'कोई बात नहीं। जब मन हो, नीचे "बोलिए" बटन दबाइए।';
const NOT_HEARD = 'माफ़ कीजिए, सुनाई नहीं दिया। एक बार फिर बोलिए।';
const SORRY = 'माफ़ कीजिए, अभी मैं जुड़ नहीं पा रही हूँ। थोड़ी देर में फिर बात करते हैं।';
const partOfDay = (h: number) => (h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening');

const friendly = (e: unknown) =>
  e instanceof ProxyError && e.code === 'daily_limit' ? "Today's free limit is used up." : 'Saathi could not be reached. Check the internet and try again.';

const tagFor = (r: TurnResult) =>
  r.source === 'template' ? `safety script${r.detectedBy === 'model' ? ' (model flagged)' : ''}` : r.source === 'fallback' ? 'safe fallback' : undefined;

// A call answered on the lock screen has nothing to go back to.
const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

// The numbers a safety script offers (src/safety/router.ts), as big buttons that stay for the rest of the call.
const DIALS: Partial<Record<Action, { number: string; label: string; variant: 'alarm' | 'secondary' }>> = {
  offer_dial_112: { number: '112', label: '112 पर फ़ोन करें', variant: 'alarm' },
  offer_dial_14416: { number: '14416', label: 'टेली-मानस 14416', variant: 'secondary' },
  offer_dial_14567: { number: '14567', label: 'एल्डरलाइन 14567', variant: 'secondary' },
  offer_dial_1930: { number: '1930', label: 'साइबर हेल्पलाइन 1930', variant: 'secondary' },
};
const offers = (actions: Action[]) => actions.filter((a) => DIALS[a]);

const secs = (ms: number) => (ms / 1000).toFixed(1);

export default function Talk() {
  // Opened by answering the daily call or from home; the summary carries the ring's slot.
  const { from, slot } = useLocalSearchParams<{ from?: string; slot?: string }>();
  const [call] = useState(newCall);
  const cfg = useRef<AgentConfig>(DEMO_PROFILE); // a ref: the conversation's callbacks outlive the render that made them
  const [lines, setLines] = useState<Line[]>([{ who: 'saathi', text: greeting(DEMO_PROFILE.addressAs) }]);
  const record = useRef<CallRecord | null>(null);
  const conv = useRef<Conversation | null>(null); // memories, doses, notes and the word game for this call
  const opening = useRef<OpeningStep[]>([]);
  const [draft, setDraft] = useState('');
  const [speak, setSpeak] = useState(Platform.OS !== 'web');
  // The web demo opens on the written chat: no microphone prompt on page load.
  const [typing, setTyping] = useState(Platform.OS === 'web');
  const [phase, setPhase] = useState<Phase>('speaking');
  const [caption, setCaption] = useState({ saathi: greeting(DEMO_PROFILE.addressAs), heard: '' });
  const [tapToStop, setTapToStop] = useState(false); // no level readings here: the parent taps when done
  const [laps, setLaps] = useState<Lap[]>([]);
  const [debug, setDebug] = useState(false);
  const [dials, setDials] = useState<Action[]>([]);
  const askedToDial = useRef<string | null>(null); // the number Saathi just offered to dial, if she asked

  // The phone's screen timeout would stop the microphone mid-call: the screen stays on while Saathi talks.
  useKeepAwake();
  useHush(); // no music under a conversation
  const recorder = useAudioRecorder(VOICE_REC);
  const level = useSharedValue(0);
  const onScreen = useRef(true);
  const gen = useRef(0); // bumped by every new step; a callback from an older step does nothing
  const poll = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const noMeter = useRef(false);
  const misses = useRef(0); // listens in a row that heard nothing
  const startedAt = useRef(0);
  const lap = useRef<{ end: number; text: number; reply?: number; first?: number } | null>(null);
  const timed = useRef<Lap[]>([]); // every spoken turn's timings, for the call's trace
  const turnStats = useRef<TurnStat[]>([]); // who answered each turn
  const earlyEnd = useRef<Promise<void> | null>(null); // the streamed first sentence, still being spoken
  const list = useRef<ScrollViewInstance>(null);

  const stopMic = async () => {
    clearInterval(poll.current);
    poll.current = undefined;
    level.set(withTiming(0, { duration: 200 }));
    if (recorder.isRecording) await recorder.stop().catch(() => {});
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  };

  // Leaving the screen silences Saathi and turns the microphone off.
  useFocusEffect(
    useCallback(() => {
      onScreen.current = true;
      return () => {
        onScreen.current = false;
        gen.current += 1;
        clearInterval(poll.current);
        Speech.stop();
        stopNote();
        // The conversation is over: save the day's summary for the family, and what Saathi remembers on this phone.
        const c = conv.current;
        if (record.current) {
          void rememberCall(record.current, c ? wordsUsed(c.plan) : [], localDate(new Date()));
          void saveCall(record.current, slot, cfg.current.privateNames, c ? callMedicineRows(cfg.current.medicines, c.doses, record.current.medicines) : []);
          void saveTrace({ startedAt: startedAt.current || record.current.startedAt, turns: turnStats.current, laps: timed.current, models: takeModels() });
        }
        turnStats.current = [];
        timed.current = [];
        // The family's question, if Saathi asked it: their answer in their own words, or "not this time".
        const story = c ? storyOutcome(c.plan) : null;
        if (story) void saveStoryOutcome(story, String(startedAt.current));
        if (from === 'call') Ring?.releaseLockScreen(); // a call answered on the lock screen ends there
        record.current = null;
        if (recorder.isRecording) recorder.stop().catch(() => {});
        setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      };
    }, [recorder, slot, from]),
  );

  /** Saathi says a line, then `next` runs (by default: wait for the parent's tap). Empty text: wait for the early sentence. */
  const say = (text: string, next: () => void = () => setPhase('waiting'), caption = text) => {
    const my = ++gen.current;
    setPhase('speaking');
    setCaption((c) => ({ ...c, saathi: caption }));
    let finished = false;
    let watch: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      clearTimeout(watch);
      if (finished) return;
      finished = true;
      setTimeout(() => my === gen.current && onScreen.current && next(), AFTER_SPEECH_MS);
    };
    const started = () => {
      const l = lap.current;
      lap.current = null;
      if (l?.reply) {
        const { end, text: heard, reply } = l;
        const now = Date.now();
        const timing: Lap = { stt: heard - end, reply: reply - heard, voice: now - reply, first: (l.first ?? now) - end };
        timed.current.push(timing);
        setLaps((all) => [...all.slice(-4), timing]);
      }
    };
    if (text) {
      speakHindi(text, { rate: cfg.current.speech.rate, onStart: started, onDone: done, onError: done });
    } else {
      started();
      void (earlyEnd.current ?? Promise.resolve()).then(done);
    }
    // shortcut: some speech engines never report the end; past a generous guess, go on once the phone is quiet.
    const check = () => void Speech.isSpeakingAsync().then((busy) => (busy ? (watch = setTimeout(check, 1000)) : done()));
    watch = setTimeout(check, 3000 + text.length * 120);
  };

  /** Opens the microphone until the parent's turn ends, or nothing is heard. */
  const listen = async () => {
    const my = ++gen.current;
    Speech.stop(); // never record Saathi's own voice
    stopNote();
    const perm = await requestRecordingPermissionsAsync().catch(() => null);
    if (my !== gen.current) return;
    if (!perm?.granted) {
      setLines((l) => [...l, { who: 'saathi', text: 'Please allow the microphone so Saathi can hear you.', tag: 'error' }]);
      setCaption((c) => ({ ...c, saathi: 'माइक की अनुमति दीजिए, तभी मैं सुन पाऊँगी।' }));
      return setPhase('waiting');
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      await stopMic();
      return setPhase('waiting');
    }
    if (my !== gen.current || !onScreen.current) return stopMic(); // left, or another step began meanwhile
    setPhase('listening');
    setCaption((c) => ({ ...c, heard: '' }));
    if (noMeter.current) return;
    const turn = turnDetector();
    const t0 = Date.now();
    poll.current = setInterval(() => {
      const at = Date.now() - t0;
      const db = recorder.getStatus().metering;
      if (db === undefined) {
        if (at < 1500) return;
        // No level readings on this phone or browser: the parent taps when done, as before.
        clearInterval(poll.current);
        noMeter.current = true;
        return setTapToStop(true);
      }
      const event = turn.feed(db, at);
      level.set(withTiming(Math.min(1, Math.max(0, (db - (turn.floor() ?? db) - 6) / 30)), { duration: POLL_MS }));
      if (event === 'silence') void heardNothing(my);
      else if (event === 'end' || event === 'max') void hear(my);
    }, POLL_MS);
  };

  /** The parent's turn is over: transcribe it and answer. */
  const hear = async (my: number) => {
    if (my !== gen.current) return;
    const end = Date.now();
    await stopMic();
    const uri = recorder.uri;
    if (my !== gen.current || !onScreen.current || !uri) return;
    playSound('chime', 0.3); // a soft "got it"
    setPhase('thinking');
    let text: string;
    try {
      text = await transcribe(uri);
    } catch (e) {
      if (my === gen.current && onScreen.current) trouble(e);
      return;
    }
    if (my !== gen.current || !onScreen.current) return;
    if (!text) return heardNothing(my, NOT_HEARD);
    misses.current = 0;
    lap.current = { end, text: Date.now() };
    return reply(text, true);
  };

  /** Nothing heard: ask once whether they can hear Saathi, then wait for the button. */
  const heardNothing = async (my: number, line?: string) => {
    if (my !== gen.current) return;
    await stopMic();
    if (my !== gen.current || !onScreen.current) return;
    misses.current += 1;
    if (misses.current === 1) say(line ?? checkIn(cfg.current), listen);
    else say(WAIT_LINE);
  };

  const trouble = (e: unknown) => {
    if (e instanceof ProxyError && e.code === 'ai_budget') return say(BUDGET_GOODBYE, leave); // a warm goodbye, not an error
    setLines((l) => [...l, { who: 'saathi', text: friendly(e), tag: 'error' }]);
    say(SORRY);
  };

  const reply = async (text: string, voice: boolean) => {
    const my = gen.current;
    setPhase('thinking');
    setLines((l) => [...l, { who: 'parent', text }]);
    setCaption((c) => ({ ...c, heard: text }));
    // Saathi starts to wrap up as the family's chosen call length runs out.
    const minutesLeft = Math.max(0, Math.round(cfg.current.callMinutes - (Date.now() - startedAt.current) / 60_000));
    // Spoken turns stream: a plainly safe first sentence is said while the rest arrives.
    const c = cfg.current;
    const cv = (conv.current ??= newConversation({ config: c, book: emptyBook(), log: [], notes: [], now: new Date() }));
    earlyEnd.current = null;
    const early = voice
      ? earlyStart({
          stream: streamProxyLlm,
          fallback: proxyLlm,
          final: isLimit,
          restore: makeRedactor(c.privateNames).restore,
          output: { allowedHealthTerms: c.allowedHealthTerms, parentTerms: call.parentTerms, profileDoses: c.medicines.map((m) => m.dose ?? '').filter(Boolean), knownMemoryIds: new Set(cv.memories.map((m) => m.id)) },
          onEarly: (sentence) => {
            if (my !== gen.current || !onScreen.current) return;
            setPhase('speaking');
            setCaption((x) => ({ ...x, saathi: sentence }));
            earlyEnd.current = new Promise<void>((resolve) => {
              const first = () => {
                if (lap.current) lap.current.first ??= Date.now();
              };
              const done = () => resolve();
              speakHindi(sentence, { rate: c.speech.rate, onStart: first, onDone: done, onError: done, onStopped: done });
            });
          },
        })
      : null;
    try {
      // A yes to "shall I dial it?" dials the number Saathi offered.
      const said = classify(text);
      const dialNow = askedToDial.current && said.has('affirm') && !said.has('deny') ? askedToDial.current : null;
      askedToDial.current = null;
      if (dialNow) callNow(dialNow);
      const r = await converse(cv, call, text, c, { partOfDay: partOfDay(new Date().getHours()), minutesLeft, llm: early?.llm ?? proxyLlm });
      turnStats.current.push({ source: r.source, modelCalls: r.modelCalls, promptVersion: r.promptVersion });
      const offered = offers(r.actions);
      if (offered.length) {
        setDials((d) => [...new Set([...d, ...offered])]);
        if (/लगा दूँ\?/.test(r.reply)) askedToDial.current = DIALS[offered[0]]!.number;
      }
      setLines((l) => [...l, { who: 'saathi', text: r.reply, tag: tagFor(r) }]);
      const turn = addTurn(record.current ?? newRecord(Date.now()), r, text);
      record.current = { ...turn.record, recall: recallScore(cv.plan), fluency: fluencyScore(cv.plan) };
      void rememberTurn(r, localDate(new Date()));
      if (turn.newAlerts.length) void raiseAlerts(turn.newAlerts); // safety alerts go up straight away
      if (!onScreen.current || my !== gen.current) return; // a late reply stays silent
      if (voice) {
        if (lap.current) lap.current.reply = Date.now();
        say(continuation(early?.early() ?? null, r.reply), r.endCall ? leave : listen, r.reply); // after the goodbye, the call ends
      } else {
        setPhase('waiting');
        setCaption((c) => ({ ...c, saathi: r.reply }));
        if (speak) speakHindi(r.reply, { rate: cfg.current.speech.rate });
      }
    } catch (e) {
      if (my !== gen.current || !onScreen.current) return;
      if (voice) return trouble(e);
      setLines((l) => [...l, { who: 'saathi', text: friendly(e), tag: 'error' }]);
      setPhase('waiting');
    }
  };

  /** The call's opening, one step at a time: the greeting, the family's notes, then Saathi listens. */
  const open = () => {
    const step = opening.current.shift();
    if (!step) return void listen();
    if (step.kind === 'say') {
      return say(step.text, () => {
        if (step.deliver) void markDelivered(step.deliver);
        open();
      });
    }
    const my = ++gen.current;
    setPhase('speaking');
    void playNote(step.path).then((ok) => {
      if (my !== gen.current || !onScreen.current) return; // interrupted: the note waits for the next call
      if (ok) void markDelivered(step.deliver);
      open();
    });
  };

  // On a paired phone, Saathi uses the profile the family wrote (the sample profile otherwise), and opens the call.
  const begin = useEffectEvent((c: AgentConfig, prep: Awaited<ReturnType<typeof prepareCall>>) => {
    if (!onScreen.current) return; // they left before the call was ready: no greeting on another screen
    startedAt.current = Date.now();
    takeModels(); // a model the last call's summary used is not this call's
    conv.current = prep.conv;
    if (typing) prep.conv.notes = []; // shortcut: notes play only in the voice call; written chat leaves them for the next one
    const hello = typing || prep.opening[0]?.kind !== 'say' ? greeting(c.addressAs) : prep.opening[0].text;
    setLines((l) => (l.length === 1 ? [{ who: 'saathi', text: hello }] : l));
    if (!typing) {
      opening.current = prep.opening;
      return open();
    }
    setPhase('waiting');
    setCaption((x) => ({ ...x, saathi: hello }));
    if (from === 'call') speakHindi(hello, { rate: c.speech.rate });
  });
  useEffect(() => {
    pairedProfile().then(async (real) => {
      cfg.current = real ?? DEMO_PROFILE;
      begin(cfg.current, await prepareCall(cfg.current, new Date()));
    });
  }, []);

  /** The orb and the big button: interrupt Saathi, finish speaking, or start again. */
  const tap = () => {
    if (phase === 'thinking') return;
    misses.current = 0;
    if (phase === 'listening') void hear(gen.current);
    else void listen();
  };

  const toggleTyping = async () => {
    if (typing) {
      setTyping(false);
      misses.current = 0;
      return listen();
    }
    setTyping(true);
    gen.current += 1; // the voice loop stops here; Saathi may finish her sentence
    await stopMic();
    setPhase('waiting');
  };

  const send = () => {
    const text = draft.trim();
    if (!text || phase === 'thinking') return;
    setDraft('');
    gen.current += 1;
    reply(text, false);
  };

  const state = phase === 'waiting' ? null : callStates[phase];
  const stateColor = phase === 'listening' ? palette.peacock : phase === 'speaking' ? palette.terracotta : palette.inkSoft; // marigold is never text
  const orbLabel = {
    speaking: 'साथी को रोककर बोलिए · Interrupt Saathi and speak',
    listening: 'बोल लिया · Done speaking',
    thinking: 'साथी सोच रही है · Saathi is thinking',
    waiting: 'बोलिए · Speak',
  }[phase];
  const debugLine = laps.map((l) => `first audio ${secs(l.first)}s · ${secs(l.stt + l.reply + l.voice)}s = stt ${secs(l.stt)} + reply ${secs(l.reply)} + voice ${secs(l.voice)}`).join('\n');

  return (
    <SafeAreaView style={styles.safe}>
      {/* Android draws under the keyboard (edge to edge), so padding is needed there too. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <View style={styles.header}>
          {/* Long-press shows how long the last turns took: times only, never words. */}
          <Text accessibilityRole="header" style={styles.title} onLongPress={() => setDebug((x) => !x)}>
            साथी
          </Text>
          {typing ? (
            <View style={styles.speakRow}>
              <Text style={styles.small}>आवाज़ में सुनें</Text>
              <Switch value={speak} onValueChange={setSpeak} accessibilityLabel="Read Saathi's replies aloud" />
            </View>
          ) : null}
        </View>
        {debug ? <Text style={[styles.small, { paddingHorizontal: space.md }]}>{debugLine || 'No timed turns yet'}</Text> : null}

        {typing ? (
          <>
            <ScrollView
              ref={list}
              contentContainerStyle={styles.list}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
              onLayout={() => list.current?.scrollToEnd({ animated: false })} // the keyboard opening keeps the latest line in view
            >
              {lines.map((l, i) => (
                <View key={i} style={[styles.bubble, l.who === 'parent' ? styles.parent : styles.saathi]}>
                  <Text style={styles.text}>{l.text}</Text>
                  {l.tag ? <Text style={styles.tag}>{l.tag}</Text> : null}
                </View>
              ))}
              {phase === 'thinking' ? <Text style={styles.small}>साथी सोच रही है…</Text> : null}
            </ScrollView>
            <View style={styles.composer}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={send}
                placeholder="यहाँ लिखिए"
                placeholderTextColor={palette.inkSoft}
                accessibilityLabel="Your message to Saathi"
                style={styles.input}
                returnKeyType="send"
              />
              <Button label="भेजें" hint="Send" onPress={send} />
            </View>
          </>
        ) : (
          <>
            <CallOrb state={phase} level={level} label={orbLabel} onPress={phase === 'thinking' ? undefined : tap} />
            <Text accessibilityLiveRegion="polite" accessibilityLabel={state ? `${state.hi} · ${state.en}` : 'आपकी बारी · Your turn'} style={[styles.state, { color: stateColor }]}>
              {state ? state.hi : 'आपकी बारी'}
            </Text>
            <ScrollView contentContainerStyle={styles.captions}>
              <Text accessibilityLiveRegion="polite" style={styles.caption}>
                {caption.saathi}
              </Text>
              {caption.heard ? <Text style={styles.heard}>{`आपने कहा: ${caption.heard}`}</Text> : null}
            </ScrollView>
            {phase === 'waiting' || (phase === 'listening' && tapToStop) ? (
              <Button
                mode="parent"
                variant={phase === 'listening' ? 'secondary' : 'answer'}
                label={phase === 'listening' ? 'बस, हो गया' : 'बोलिए'}
                hint={phase === 'listening' ? 'Sends what you said' : 'Saathi starts listening'}
                onPress={tap}
                style={{ marginHorizontal: space.md, marginBottom: space.sm }}
              />
            ) : null}
          </>
        )}
        {dials.length ? (
          <View style={styles.dials}>
            {dials.map((a) => (
              <Button key={a} mode="parent" variant={DIALS[a]!.variant} label={DIALS[a]!.label} hint={`Calls ${DIALS[a]!.number}`} onPress={() => callNow(DIALS[a]!.number)} />
            ))}
          </View>
        ) : null}
        {/* Red to hang up, as on every phone they have used. */}
        <Pressable accessibilityRole="button" accessibilityLabel="फ़ोन रखें" accessibilityHint="Ends the conversation" onPress={leave} style={styles.hangup}>
          {({ pressed }) => (
            <>
              <View style={[styles.hangupDot, pressed && { transform: [{ scale: 0.94 }] }]}>
                <PhoneOff color={palette.white} size={36} />
              </View>
              <Text style={styles.hangupText}>फ़ोन रखें</Text>
            </>
          )}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityHint={typing ? 'Speak instead' : 'Type instead'} onPress={toggleTyping} style={styles.switchMode}>
          <Text style={styles.switchText}>{typing ? 'बोलकर बात करें' : 'लिखकर बात करें'}</Text>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const p = density.parent;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.paper },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.md },
  title: { fontFamily: fonts.bold, fontSize: p.body, color: palette.inkSoft },
  dials: { gap: space.sm, paddingHorizontal: space.md },
  hangup: { alignSelf: 'center', alignItems: 'center', gap: space.xs, marginTop: space.sm },
  hangupDot: { width: 88, height: 88, borderRadius: 44, backgroundColor: palette.danger, alignItems: 'center', justifyContent: 'center' },
  hangupText: { fontFamily: fonts.bold, fontSize: p.body, color: palette.ink },
  switchMode: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: space.md, marginBottom: space.sm },
  switchText: { fontFamily: fonts.semibold, fontSize: 17, color: palette.peacock, textDecorationLine: 'underline' },
  speakRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  list: { padding: space.md, gap: space.sm },
  bubble: { maxWidth: '85%', borderRadius: radius.md, padding: space.md, gap: 4 },
  parent: { alignSelf: 'flex-end', backgroundColor: palette.peacockSoft },
  saathi: { alignSelf: 'flex-start', backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.sandDeep },
  text: { fontFamily: fonts.regular, fontSize: p.body - 2, lineHeight: (p.body - 2) * 1.4, color: palette.ink },
  tag: { fontFamily: fonts.semibold, fontSize: 13, color: palette.terracotta },
  small: { fontFamily: fonts.medium, fontSize: 14, color: palette.inkSoft },
  state: { fontFamily: fonts.bold, fontSize: p.lead, textAlign: 'center' },
  captions: { padding: space.lg, gap: space.md },
  caption: { fontFamily: fonts.semibold, fontSize: p.lead, lineHeight: p.lead * p.lineHeight, color: palette.ink, textAlign: 'center' },
  heard: { fontFamily: fonts.regular, fontSize: p.body, lineHeight: p.body * p.lineHeight, color: palette.inkSoft, textAlign: 'center' },
  composer: { flexDirection: 'row', gap: space.sm, padding: space.md, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: 52,
    borderWidth: 2,
    borderColor: palette.control,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    backgroundColor: palette.surface,
    fontFamily: fonts.regular,
    fontSize: 17,
    color: palette.ink,
  },
});
