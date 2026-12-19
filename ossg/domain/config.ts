/** Where this platform lives and how it looks. A new address or brand is changed here. */
export const OSSG_CONFIG = {
  name: "OSSG",
  officeName: "Office of the State Surveyor-General",
  homePath: "/ossg",
  loginPath: "/ossg/login",
  resetPasswordPath: "/ossg/reset-password",
  apiPath: "/api/v1/ossg",
  logoPath: "/OSSG_Logo.png",
  colors: {
    green: "#0F6B4F",
    dark: "#0A3B2D",
    deep: "#06251C",
    /** The caption under the name in the sidebar. */
    gold: "#E9C46A",
  },
  /** The boundary-layer state the Office works in. */
  homeState: "Lagos",
} as const;
