"use client";

import { OSSG_CONFIG } from "@/ossg/domain/config";
import { Platform } from "@/ossg/host/platform";
import { AuthSplitLayout, NativeAuthCard } from "@/ossg/host/web/auth";

const { colors } = OSSG_CONFIG;

export default function LoginScreen() {
  return (
    <AuthSplitLayout
      accent={colors.green}
      accentDark={colors.dark}
      background={`linear-gradient(135deg, ${colors.deep} 0%, ${colors.green} 100%)`}
      logoSrc={OSSG_CONFIG.logoPath}
      logoAlt="Office of the Surveyor-General"
      eyebrow={OSSG_CONFIG.name}
      headline="Office of the State Surveyor-General."
      description="Sign in to receive, review and approve survey applications."
    >
      <NativeAuthCard
        platform={Platform.OSSG}
        logoSrc={OSSG_CONFIG.logoPath}
        logoAlt="Office of the Surveyor-General"
        title="Officer sign in"
        subtitle="For authorised officers only."
        accent={colors.green}
        accentDark={colors.dark}
        resolveRedirect={() => OSSG_CONFIG.homePath}
      />
    </AuthSplitLayout>
  );
}
