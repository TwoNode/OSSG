"use client";

/** The signed-in officer, provided by the shell to every screen inside it. */
import { createContext, useContext } from "react";
import type { Me } from "@/ossg/domain/officers";

export const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error("useMe is only for screens inside OssgShell");
  return me;
}
