"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { SessionProvider } from "next-auth/react";
import { MiniPlayerProvider } from "@/components/mini-player";
import { PlaybackCoordinator } from "@/components/playback-coordinator";
import { ActivePartyCard } from "@/components/watch-party/active-party";

export function Providers({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <SessionProvider>
        <QueryClientProvider client={queryClient}>
          <MiniPlayerProvider>
            {children}
            <ActivePartyCard />
            <PlaybackCoordinator />
          </MiniPlayerProvider>
        </QueryClientProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
