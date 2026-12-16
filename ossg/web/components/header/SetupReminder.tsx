"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ListTodo } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ossg/host/web/ui";
import { ossgFetch } from "@/ossg/web/apiClient";

/** What the Super Admin still has to set before real applications. Hidden when nothing is left. */
export function SetupReminder() {
  const pathname = usePathname();
  const [problems, setProblems] = useState<string[]>([]);

  // Looked at again on each page, so it drops items as they are done.
  useEffect(() => {
    ossgFetch<string[]>("/readiness")
      .then(setProblems)
      .catch(() => {});
  }, [pathname]);

  if (problems.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Setup still to do: ${problems.length}`}
        className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-white outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/70"
      >
        <ListTodo className="h-4 w-4" />
        <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-amber-950">
          {problems.length}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-80 max-w-[calc(100vw-1rem)]"
      >
        <DropdownMenuLabel>Before real applications</DropdownMenuLabel>
        {problems.map((problem) => (
          <DropdownMenuLabel key={problem} className="text-sm font-normal">
            {problem}
          </DropdownMenuLabel>
        ))}
        <DropdownMenuSeparator />
        {[
          ["Open Settings", "/ossg/admin/settings"],
          ["Open Areas", "/ossg/admin/areas"],
          ["Open Officers", "/ossg/admin/officers"],
        ].map(([label, url]) => (
          <DropdownMenuItem key={url} asChild>
            <Link href={url}>{label}</Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
