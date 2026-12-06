import { useEffect, useState } from "react";

/** The browser's install prompt event (Chrome, Edge, Android). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

/** Registers the service worker and starts listening for the install prompt. Call once at startup. */
export function initPwa() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
}

/** True when the browser can show its "Install app" dialog right now. */
export function useCanInstall() {
  const [can, setCan] = useState(() => deferredPrompt !== null);
  useEffect(() => {
    const update = () => setCan(deferredPrompt !== null);
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return can;
}

/** Opens the browser's install dialog. */
export async function promptInstall() {
  if (!deferredPrompt) return;
  const event = deferredPrompt;
  deferredPrompt = null;
  notify();
  await event.prompt();
  await event.userChoice;
}
