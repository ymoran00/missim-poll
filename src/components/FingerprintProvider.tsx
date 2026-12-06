"use client";

import type { ReactNode } from "react";
import { FingerprintProvider as Provider } from "@fingerprint/react";

export function FingerprintProvider({ children }: { children: ReactNode }) {
  return (
    <Provider apiKey="zSLPenhirREu7pRmziyH" region="eu">
      {children}
    </Provider>
  );
}
