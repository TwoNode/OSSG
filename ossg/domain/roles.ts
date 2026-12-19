/** OSSG officer roles: names, labels and which ones are tied to an area. Safe to import in the browser. */
export const OSSG_ROLES = [
  "CLEARANCE_CHARTING",
  "CLEARANCE_OFFICER",
  "ZONAL_OFFICER",
  "ZONAL_SURVEY_OFFICER",
  "EXAMINATION_OFFICER",
  "REVOCATION_OFFICER_1",
  "REVOCATION_OFFICER_2",
  "DIRECTOR_CADASTRAL",
  "SURVEYOR_GENERAL",
] as const;

export type OssgRoleName = (typeof OSSG_ROLES)[number];

export const OSSG_ROLE_LABELS: Record<OssgRoleName, string> = {
  CLEARANCE_CHARTING: "Clearance Charting Officer",
  CLEARANCE_OFFICER: "Clearance Officer",
  ZONAL_OFFICER: "Zonal Officer",
  ZONAL_SURVEY_OFFICER: "Zonal Survey Officer (ZSO)",
  EXAMINATION_OFFICER: "Examination Officer",
  REVOCATION_OFFICER_1: "Revocation Officer 1",
  REVOCATION_OFFICER_2: "Revocation Officer 2",
  DIRECTOR_CADASTRAL: "Director Cadastral",
  SURVEYOR_GENERAL: "Surveyor General",
};

/** Roles whose officers work only inside the areas assigned to them. */
export const AREA_ROLES: readonly OssgRoleName[] = [
  "ZONAL_OFFICER",
  "ZONAL_SURVEY_OFFICER",
  "EXAMINATION_OFFICER",
  "REVOCATION_OFFICER_1",
  "REVOCATION_OFFICER_2",
];

export const OSSG_SERVICES = [
  {
    id: "clearance",
    title: "Clearance of Pillars & Plan Number",
    roles: ["CLEARANCE_CHARTING", "CLEARANCE_OFFICER"],
  },
  {
    id: "certificate-of-deposit",
    title: "Certificate of Deposit",
    // Opens the existing MDA screens, which keep their own sign-in (ossg/docs/platform.md).
    roles: OSSG_ROLES,
  },
  {
    id: "regularization",
    title: "Regularization",
    roles: [
      "ZONAL_OFFICER",
      "ZONAL_SURVEY_OFFICER",
      "EXAMINATION_OFFICER",
      "SURVEYOR_GENERAL",
    ],
  },
  {
    id: "revocation",
    title: "Revocation",
    roles: [
      "REVOCATION_OFFICER_1",
      "REVOCATION_OFFICER_2",
      "DIRECTOR_CADASTRAL",
      "SURVEYOR_GENERAL",
    ],
  },
] as const;
