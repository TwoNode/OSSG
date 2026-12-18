/**
 * What an officer is told, and in which words. Pure: the server decides who
 * receives a message, these decide what it says.
 */
import { SERVICE_PATHS, type CaseService } from "./cases";
import { OSSG_ROLE_LABELS, type OssgRoleName } from "./roles";

export type NotificationMessage = {
  title: string;
  body: string;
  /** A page of the platform to open. */
  link?: string;
};

export type NotificationView = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationPage = {
  rows: NotificationView[];
  total: number;
  unread: number;
  page: number;
  pageSize: number;
};

export type OfficerAccess = {
  isSuperAdmin: boolean;
  directRoute: boolean;
  roles: OssgRoleName[];
};

const NAMES_SHOWN = 10;

/** "Ikeja, Surulere and 3 more" for a long list. */
function listed(names: string[]) {
  const shown = names.slice(0, NAMES_SHOWN).join(", ");
  const rest = names.length - NAMES_SHOWN;
  return rest > 0 ? `${shown} and ${rest} more` : shown;
}

/** One message for each way an officer's access changed; none if it did not. */
export function accessMessages(
  before: OfficerAccess,
  after: OfficerAccess,
  by: string
): NotificationMessage[] {
  const messages: NotificationMessage[] = [];
  const labels = (roles: OssgRoleName[]) =>
    listed(roles.map((role) => OSSG_ROLE_LABELS[role]));
  const given = after.roles.filter((role) => !before.roles.includes(role));
  const taken = before.roles.filter((role) => !after.roles.includes(role));

  if (given.length) {
    messages.push({
      title: given.length === 1 ? "New role" : "New roles",
      body: `${by} gave you: ${labels(given)}.`,
    });
  }
  if (taken.length) {
    messages.push({
      title: taken.length === 1 ? "Role removed" : "Roles removed",
      body: `${by} removed: ${labels(taken)}.`,
    });
  }
  if (after.isSuperAdmin !== before.isSuperAdmin) {
    messages.push(
      after.isSuperAdmin
        ? {
            title: "You are now a Super Admin",
            body: `${by} gave you Super Admin access.`,
            link: "/ossg/admin/officers",
          }
        : {
            title: "Super Admin access removed",
            body: `${by} removed your Super Admin access.`,
          }
    );
  }
  if (after.directRoute !== before.directRoute) {
    messages.push(
      after.directRoute
        ? {
            title: "Direct route allowed",
            body: `${by} allowed you to start a Clearance directly and approve it without charting.`,
          }
        : {
            title: "Direct route removed",
            body: `${by} removed your direct route for Clearances.`,
          }
    );
  }
  return messages;
}

type NamedArea = { id: string; name: string };

/** Areas given to and taken from an officer in one role. */
export function areaMessages(
  role: OssgRoleName,
  before: NamedArea[],
  after: NamedArea[],
  by: string
): NotificationMessage[] {
  const missingFrom = (areas: NamedArea[], others: NamedArea[]) =>
    areas
      .filter((area) => !others.some((other) => other.id === area.id))
      .map((area) => area.name);
  const given = missingFrom(after, before);
  const taken = missingFrom(before, after);
  const label = OSSG_ROLE_LABELS[role];

  const messages: NotificationMessage[] = [];
  if (given.length) {
    messages.push({
      title: given.length === 1 ? "New area" : "New areas",
      body: `${by} gave you ${listed(given)} as ${label}.`,
    });
  }
  if (taken.length) {
    messages.push({
      title: taken.length === 1 ? "Area removed" : "Areas removed",
      body: `${by} removed ${listed(taken)} from your ${label} areas.`,
    });
  }
  return messages;
}

/** What the other Super Admins are told when an officer is added. */
export function officerAddedMessage(
  officer: {
    firstName: string;
    lastName: string;
    email: string;
    isSuperAdmin: boolean;
    roles: OssgRoleName[];
  },
  by: string
): NotificationMessage {
  const access = [
    ...(officer.isSuperAdmin ? ["Super Admin"] : []),
    ...officer.roles.map((role) => OSSG_ROLE_LABELS[role]),
  ];
  const name = `${officer.firstName} ${officer.lastName}`.trim();
  return {
    title: "Officer added",
    body: `${by} added ${name} (${officer.email})${
      access.length ? ` as ${listed(access)}` : " with no role yet"
    }.`,
    link: "/ossg/admin/officers",
  };
}

export function settingMessage(label: string, by: string): NotificationMessage {
  return {
    title: "Setting changed",
    body: `${by} changed \u201c${label}\u201d.`,
    link: "/ossg/admin/settings",
  };
}

const planLink = (caseId: string, service: CaseService) =>
  `${SERVICE_PATHS[service]}/${caseId}`;

export function planWaitingMessage(
  caseId: string,
  plan: string,
  by: string,
  service: CaseService = "REGULARIZATION"
): NotificationMessage {
  return {
    title: "A plan is waiting for you",
    body: `${by} sent you ${plan}.`,
    link: planLink(caseId, service),
  };
}

export function planReturnedMessage(
  caseId: string,
  plan: string,
  by: string,
  comment: string,
  service: CaseService = "REGULARIZATION"
): NotificationMessage {
  const short =
    comment.length > 200 ? `${comment.slice(0, 199)}\u2026` : comment;
  return {
    title: "A plan was returned to you",
    body: `${by} returned ${plan}: ${short}`,
    link: planLink(caseId, service),
  };
}

/** For the Super Admins, when a stage has nobody to act. */
export function nobodyAssignedMessage(
  caseId: string,
  plan: string,
  role: string,
  area: string | null,
  service: CaseService = "REGULARIZATION"
): NotificationMessage {
  return {
    title: `No ${role}`,
    body: area
      ? `${plan} is waiting, and nobody is assigned to ${area} as ${role}.`
      : `${plan} is waiting, and nobody has the ${role} role.`,
    link: planLink(caseId, service),
  };
}

export function planSignedMessage(
  caseId: string,
  plan: string,
  by: string,
  service: CaseService = "REGULARIZATION"
): NotificationMessage {
  return {
    title: "A plan was signed",
    body: `${by} signed ${plan}.`,
    link: planLink(caseId, service),
  };
}
