import { useEffect, useRef, useState } from "react";
import type { Lang } from "../types";

interface Recognition {
  lang: string;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start(): void;
  abort(): void;
}

const locale = (lang: Lang) => lang === "th" ? "th-TH" : "en-US";

export function useChatVoice(lang: Lang) {
  const browser = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Recognizer = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const synth = browser.speechSynthesis;
  const recognition = useRef<Recognition | null>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const mounted = useRef(false);
  const [listening, setListening] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const readAloudRef = useRef(false);
  const [voiceError, setVoiceError] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const active = recognition.current;
      recognition.current = null;
      active?.abort();
      if (utterance.current) {
        utterance.current = null;
        synth?.cancel();
      }
    };
  }, [synth]);

  function stopSpeaking() {
    if (!utterance.current) return;
    utterance.current = null;
    synth?.cancel();
    setSpeaking(false);
  }

  function stopListening() {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
    setListening(false);
    setMicActive(false);
  }

  function toggleMic(onMessage: (transcript: string) => void) {
    if (recognition.current) { stopListening(); return; }
    if (!Recognizer) return;
    stopSpeaking();
    setVoiceError(false);
    const active = new Recognizer();
    recognition.current = active;
    active.lang = locale(lang);
    active.onstart = () => { if (recognition.current === active) setListening(true); };
    const finish = () => {
      if (recognition.current !== active) return;
      recognition.current = null;
      setListening(false);
      setMicActive(false);
    };
    active.onend = finish;
    active.onerror = ({ error }) => {
      if (recognition.current === active && error !== "aborted") setVoiceError(true);
      finish();
    };
    active.onresult = ({ results }) => {
      if (recognition.current === active) {
        const transcript = results[0]?.[0]?.transcript.trim();
        if (transcript) onMessage(transcript.slice(0, 2000));
      }
    };
    try { active.start(); setMicActive(true); }
    catch { setVoiceError(true); finish(); }
  }

  function speak(message: string) {
    if (!mounted.current || !readAloudRef.current || !synth || !window.SpeechSynthesisUtterance || !message.trim()) return;
    stopSpeaking();
    const next = new SpeechSynthesisUtterance(message);
    utterance.current = next;
    next.lang = locale(lang);
    next.onstart = () => { if (utterance.current === next) setSpeaking(true); };
    next.onpause = () => { if (utterance.current === next) setSpeaking(false); };
    next.onresume = next.onstart;
    const finish = () => {
      if (utterance.current !== next) return;
      utterance.current = null;
      setSpeaking(false);
    };
    next.onend = finish;
    next.onerror = finish;
    synth.speak(next);
  }

  function toggleReadAloud() {
    const next = !readAloudRef.current;
    readAloudRef.current = next;
    setReadAloud(next);
    if (!next) stopSpeaking();
  }

  return { listening, micActive, speaking, readAloud, voiceError, canListen: Boolean(Recognizer), canSpeak: Boolean(synth && window.SpeechSynthesisUtterance), toggleMic, toggleReadAloud, stopListening, stopSpeaking, speak };
}
