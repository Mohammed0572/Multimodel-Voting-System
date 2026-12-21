const VOICE_ASSISTANT_PREFERENCE = "voting-voice-assistant-enabled";

export function isVoiceAssistantSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function isVoiceAssistantEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(VOICE_ASSISTANT_PREFERENCE) === "true";
  } catch {
    return false;
  }
}

export function setVoiceAssistantEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VOICE_ASSISTANT_PREFERENCE, String(enabled));
  } catch {
    // Voice can still be used for this page if browser storage is unavailable.
  }
  if (!enabled && isVoiceAssistantSupported()) window.speechSynthesis.cancel();
}

export function announceVoiceMessage(message: string): void {
  if (!message || !isVoiceAssistantEnabled() || !isVoiceAssistantSupported()) return;

  const utterance = new SpeechSynthesisUtterance(message);
  utterance.volume = 1;
  utterance.rate = 0.96;
  utterance.pitch = 1;
  const language = document.documentElement.lang || "en";
  utterance.lang = `${language}-IN`;
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find(v => v.lang.toLowerCase() === utterance.lang.toLowerCase())
    ?? voices.find(v => v.lang.split(/[-_]/)[0] === language);
  if (voice) utterance.voice = voice;

  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}
