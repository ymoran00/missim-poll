"use client";

import type { ReactNode } from "react";
import { FingerprintProvider as Provider } from "@fingerprint/react";
import { FINGERPRINT_PROXY_PATH } from "@/config/site";

export function FingerprintProvider({ children, proxied }: { children: ReactNode; proxied: boolean }) {
  // Identification through the proxy fails without FPJS_PROXY_SECRET, so only use it once configured.
  const endpoints =
    proxied && typeof window !== "undefined" ? `${window.location.origin}${FINGERPRINT_PROXY_PATH}` : undefined;
  return (
    <Provider apiKey="zSLPenhirREu7pRmziyH" region="eu" endpoints={endpoints}>
      {children}
    </Provider>
  );
}
