import type { Notification, NotificationSocket } from "./notification-types";

const SOCKET_OPEN = 1; // WebSocket.OPEN

// Who is connected right now, and how to reach them.
// One student can have several sockets (two tabs, phone + laptop):
// a notification goes to every one of them.
// Nothing is stored: a student who is not connected misses the message.
export class NotificationHub {
    private readonly socketsByUser = new Map<number, Set<NotificationSocket>>();

    add(userId: number, socket: NotificationSocket): void {
        const sockets = this.socketsByUser.get(userId) ?? new Set();
        sockets.add(socket);
        this.socketsByUser.set(userId, sockets);
    }

    remove(userId: number, socket: NotificationSocket): void {
        const sockets = this.socketsByUser.get(userId);
        if (!sockets) return;
        sockets.delete(socket);
        if (sockets.size === 0) this.socketsByUser.delete(userId); // no empty sets left behind
    }

    connectedCount(userId: number): number {
        return this.socketsByUser.get(userId)?.size ?? 0;
    }

    // returns how many sockets received the message
    sendToUser(userId: number, notification: Notification): number {
        const sockets = this.socketsByUser.get(userId);
        if (!sockets) return 0;

        const message = JSON.stringify(notification); // serialized once for every socket
        let sent = 0;
        for (const socket of sockets) {
            if (socket.readyState !== SOCKET_OPEN) continue;
            try {
                socket.send(message);
                sent++;
            } catch (error) {
                // a broken socket must not stop the others
                console.error("notification not sent", { userId, error });
            }
        }
        return sent;
    }
}

// the one hub of the server, shared by the WebSocket route and the senders
export const notificationHub = new NotificationHub();
