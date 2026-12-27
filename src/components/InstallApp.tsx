"use client";
import { useEffect, useState } from "react";

export default function InstallApp() {
  const [deferred, setDeferred] = useState<any>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  }

  if (installed) return <p className="muted">The app is installed on this device.</p>;
  if (deferred)
    return (
      <button onClick={install} className="btn-primary">
        Install app on this phone
      </button>
    );
  if (ios)
    return (
      <p className="card text-sm">
        To install on iPhone: open this site in Safari, tap the Share button, then tap{" "}
        <b>Add to Home Screen</b>.
      </p>
    );
  return (
    <p className="card text-sm">
      To install on Android: open this site in Chrome, tap the menu, then tap <b>Install app</b> or{" "}
      <b>Add to Home screen</b>.
    </p>
  );
}
