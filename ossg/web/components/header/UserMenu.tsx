"use client";

import { KeyRound, LogOut, Moon, Sun } from "lucide-react";
import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ossg/host/web/ui";
import { requestPasswordReset } from "@/ossg/host/web/auth";
import { useTheme } from "@/ossg/host/web/shell";
import { Platform } from "@/ossg/host/platform";
import { OSSG_ROLE_LABELS } from "@/ossg/domain/roles";
import { useMe } from "@/ossg/web/session";
import { signOut } from "@/ossg/web/signOut";

export function UserMenu({ roleLabel }: { roleLabel: string }) {
  const me = useMe();
  const { theme, toggleTheme } = useTheme();
  const [link, setLink] = useState<"" | "sending" | "sent" | "failed">("");
  const name = `${me.firstName} ${me.lastName}`.trim();
  const initials = `${me.firstName[0] ?? ""}${me.lastName[0] ?? ""}`;

  async function emailPasswordLink() {
    setLink("sending");
    try {
      const result = await requestPasswordReset({
        platform: Platform.OSSG,
        email: me.email,
      });
      setLink(result.success ? "sent" : "failed");
    } catch {
      setLink("failed");
    }
  }

  return (
    <DropdownMenu onOpenChange={(open) => open && setLink("")}>
      <DropdownMenuTrigger
        aria-label="Your account"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/15 text-xs font-bold uppercase text-white outline-none hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white/70"
      >
        {initials}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-72 max-w-[calc(100vw-1rem)]"
      >
        <DropdownMenuLabel className="font-normal">
          <span className="block font-semibold">{name}</span>
          <span className="block break-all text-xs text-muted-foreground">
            {me.email}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {roleLabel}
          </span>
        </DropdownMenuLabel>
        {me.areas.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="max-h-32 overflow-y-auto text-xs font-normal">
              <span className="block font-semibold">Your areas</span>
              {me.areas.map(({ role, area }) => (
                <span key={`${role}-${area.id}`} className="block">
                  {area.name}{" "}
                  <span className="text-muted-foreground">
                    · {OSSG_ROLE_LABELS[role]}
                  </span>
                </span>
              ))}
            </DropdownMenuLabel>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={link === "sending" || link === "sent"}
          onSelect={(event) => {
            // Stay open, so the result can be read.
            event.preventDefault();
            void emailPasswordLink();
          }}
        >
          <KeyRound className="mr-2 h-4 w-4" />
          {
            {
              "": "Email me a password link",
              sending: "Sending…",
              sent: "Link sent. Check your email.",
              failed: "Not sent. Try again.",
            }[link]
          }
        </DropdownMenuItem>
        {/* The header has its own switch from the sm width up. */}
        <DropdownMenuItem className="sm:hidden" onSelect={toggleTheme}>
          {theme === "dark" ? (
            <Sun className="mr-2 h-4 w-4" />
          ) : (
            <Moon className="mr-2 h-4 w-4" />
          )}
          {theme === "dark" ? "Light mode" : "Dark mode"}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut className="mr-2 h-4 w-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
