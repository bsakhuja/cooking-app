import { useEffect, useRef } from 'react';
import { showCaptcha, siteKey } from './turnstile';

export function Captcha({ onToken, onFail }: { onToken: (token: string) => void; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (siteKey) return showCaptcha(box.current!, onToken, onFail);
  }, [onToken, onFail]);
  return siteKey ? <div ref={box} /> : null;
}
