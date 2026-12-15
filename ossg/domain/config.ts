/** Where this platform lives and how it looks. A new address or brand is changed here. */
export const OSSG_CONFIG = {
  name: "OSSG",
  officeName: "Office of the State Surveyor-General",
  homePath: "/ossg",
  loginPath: "/ossg/login",
  resetPasswordPath: "/ossg/reset-password",
  apiPath: "/api/v1/ossg",
  /** Certificate of Deposit stays on the host's MDA screens. */
  certificateOfDepositPath: "/surfboard-mda/dashboard",
  logoPath: "/OSSG_Logo.png",
  colors: { green: "#0F6B4F", dark: "#0A3B2D", deep: "#06251C" },
  /** The boundary-layer state the Office works in. */
  homeState: "Lagos",
} as const;
