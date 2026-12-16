/**
 * OSSG has one sign-in "platform": its officers. The name stays an enum because
 * the sign-in screens, cookies and token rows carry it (access_token_ossg,
 * refresh_token_ossg, RefreshToken.platform = "ossg").
 */
export enum Platform {
  OSSG = "ossg",
}

/**
 * The role carried in an OSSG session. What an officer may do in a service is
 * read from the database on every request (ossg/server/withOssg.ts).
 */
export enum OssgSessionRole {
  OFFICER = "OFFICER",
  SUPERADMIN = "SUPERADMIN",
}
