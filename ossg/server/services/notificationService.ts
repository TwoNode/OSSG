import { prisma, type Prisma } from "@/ossg/host/db";
import { NotFoundError } from "@/ossg/host/http";
import type { NotificationMessage } from "@/ossg/domain/notifications";

export const NOTIFICATION_PAGE_SIZE = 20;

/**
 * Tells officers about a change. Call it inside the transaction that makes the
 * change, so a message never reports something that did not happen. Whoever made
 * the change is not told about it.
 */
export async function notify(
  tx: Prisma.TransactionClient,
  actor: { id: string },
  officerIds: string[],
  messages: NotificationMessage[]
): Promise<void> {
  const data = officerIds
    .filter((officerId) => officerId !== actor.id)
    .flatMap((officerId) =>
      messages.map((message) => ({ officerId, ...message }))
    );
  if (data.length > 0) await tx.ossgNotification.createMany({ data });
}

/** Tells the other active Super Admins. */
export async function notifySuperAdmins(
  tx: Prisma.TransactionClient,
  actor: { id: string },
  messages: NotificationMessage[]
): Promise<void> {
  const admins = await tx.ossgOfficer.findMany({
    where: { isSuperAdmin: true, isActive: true },
    select: { id: true },
  });
  await notify(
    tx,
    actor,
    admins.map((admin) => admin.id),
    messages
  );
}

/** An officer's own messages, newest first. */
export async function listNotifications(officerId: string, page: number) {
  const [rows, total, unread] = await Promise.all([
    prisma.ossgNotification.findMany({
      where: { officerId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * NOTIFICATION_PAGE_SIZE,
      take: NOTIFICATION_PAGE_SIZE,
      select: {
        id: true,
        title: true,
        body: true,
        link: true,
        readAt: true,
        createdAt: true,
      },
    }),
    prisma.ossgNotification.count({ where: { officerId } }),
    prisma.ossgNotification.count({ where: { officerId, readAt: null } }),
  ]);
  return { rows, total, unread, page, pageSize: NOTIFICATION_PAGE_SIZE };
}

/** Another officer's message counts as not found. */
export async function markRead(officerId: string, id: string): Promise<void> {
  const own = await prisma.ossgNotification.findFirst({
    where: { id, officerId },
    select: { readAt: true },
  });
  if (!own) throw new NotFoundError("Notification");
  if (!own.readAt) {
    await prisma.ossgNotification.update({
      where: { id },
      data: { readAt: new Date() },
    });
  }
}

export async function markAllRead(officerId: string): Promise<void> {
  await prisma.ossgNotification.updateMany({
    where: { officerId, readAt: null },
    data: { readAt: new Date() },
  });
}
