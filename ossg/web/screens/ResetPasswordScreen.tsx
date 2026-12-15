"use client";

import { Suspense } from "react";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { Platform } from "@/ossg/host/platform";
import { AuthSplitLayout, ResetPasswordCard } from "@/ossg/host/web/auth";

const { colors } = OSSG_CONFIG;

export default function ResetPasswordScreen() {
  return (
    <AuthSplitLayout
      accent={colors.green}
      accentDark={colors.dark}
      background={`linear-gradient(135deg, ${colors.deep} 0%, ${colors.green} 100%)`}
      logoSrc={OSSG_CONFIG.logoPath}
      logoAlt="Office of the Surveyor-General"
      eyebrow={OSSG_CONFIG.name}
      headline="Office of the State Surveyor-General."
      description="Set your password, then sign in."
    >
      <Suspense>
        <ResetPasswordCard
          platform={Platform.OSSG}
          logoSrc={OSSG_CONFIG.logoPath}
          logoAlt="Office of the Surveyor-General"
          accent={colors.green}
          accentDark={colors.dark}
          loginHref={OSSG_CONFIG.loginPath}
        />
      </Suspense>
    </AuthSplitLayout>
  );
}
