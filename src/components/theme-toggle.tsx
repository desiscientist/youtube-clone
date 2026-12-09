"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ThemeToggleProps = {
  /** "icon" for the header button, "menu" for a labelled menu row. */
  variant?: "icon" | "menu";
  className?: string;
};

export function ThemeToggle({ variant = "icon", className }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const isDark = resolvedTheme === "dark";

  useEffect(() => setMounted(true), []);

  const label = mounted
    ? `Switch to ${isDark ? "light" : "dark"} mode`
    : "Toggle color theme";
  const toggle = () => setTheme(isDark ? "light" : "dark");
  const icon = mounted ? (
    isDark ? (
      <Sun size={variant === "menu" ? 17 : 20} />
    ) : (
      <Moon size={variant === "menu" ? 17 : 20} />
    )
  ) : (
    <span aria-hidden="true" className="size-5" />
  );

  if (variant === "menu") {
    return (
      <button
        className={cn("menu-item w-full", className)}
        onClick={toggle}
        type="button"
      >
        {icon} {mounted ? (isDark ? "Light mode" : "Dark mode") : "Theme"}
      </button>
    );
  }

  return (
    <Button
      aria-label={label}
      className={cn("text-muted hover:text-foreground", className)}
      onClick={toggle}
      size="icon"
      variant="ghost"
    >
      {icon}
    </Button>
  );
}
