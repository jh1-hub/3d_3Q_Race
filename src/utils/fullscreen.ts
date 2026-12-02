import { useCallback, useEffect, useRef, useState } from 'react';

interface WebkitDocument extends Document {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitHTMLElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as WebkitDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function checkFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  const root = doc.documentElement as WebkitHTMLElement | null;
  if (!root) return false;
  if (doc.fullscreenEnabled === false && !doc.webkitFullscreenEnabled) {
    return false;
  }
  return Boolean(root.requestFullscreen || root.webkitRequestFullscreen);
}

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(getFullscreenElement()));
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    const handleChange = () => {
      setIsFullscreen(Boolean(getFullscreenElement()));
      window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
    };

    document.addEventListener('fullscreenchange', handleChange);
    document.addEventListener('webkitfullscreenchange', handleChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleChange);
      document.removeEventListener('webkitfullscreenchange', handleChange);
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as WebkitDocument;
    const root = document.documentElement as WebkitHTMLElement;

    if (getFullscreenElement()) {
      try {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } catch {
        // Ignore exit failures
      }
      return;
    }

    if (!checkFullscreenSupported()) {
      const isIOS =
        typeof navigator !== 'undefined' &&
        /iphone|ipad|ipod/i.test(navigator.userAgent);
      showNotice(
        isIOS
          ? 'Safariの共有メニュー「ホーム画面に追加」から全画面で遊べます'
          : 'この表示環境では全画面表示を利用できません'
      );
      return;
    }

    try {
      if (root.requestFullscreen) {
        try {
          await root.requestFullscreen({ navigationUI: 'hide' });
        } catch {
          await root.requestFullscreen();
        }
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
      }
    } catch {
      showNotice('全画面表示に切り替えられませんでした');
    }
  }, [showNotice]);

  return {
    isFullscreen,
    fullscreenNotice: notice,
    toggleFullscreen,
  };
}
