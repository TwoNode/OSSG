import { OSSG_CONFIG } from "@/ossg/domain/config";
import { Platform } from "@/ossg/host/platform";
import { LOGOUT_URL } from "@/ossg/host/web/auth";

export async function signOut() {
  try {
    await fetch(LOGOUT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform: Platform.OSSG }),
    });
  } finally {
    window.location.href = OSSG_CONFIG.loginPath;
  }
}
