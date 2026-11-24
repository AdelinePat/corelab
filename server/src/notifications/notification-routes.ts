import type { FastifyInstance } from 'fastify';
import {
    AUTH_TIMEOUT_MS,
    CLOSE_UNAUTHORIZED,
    readAuthToken,
    toNotificationUser,
    type NotificationUser,
    type VerifiedToken,
} from './notification-auth';
import { notificationHub } from './notification-hub';

function authenticateMessage(
    app: FastifyInstance,
    raw: string,
): NotificationUser | null {
    const token = readAuthToken(raw);
    if (token === null) return null;

    let verified: VerifiedToken;
    try {
        verified = app.jwt.verify<VerifiedToken>(token); // signature and expiry
    } catch {
        return null;
    }
    return toNotificationUser(verified);
}

// GET /api/ws/notifications (WebSocket)
// 1. the client connects, then sends { "type": "auth", "token": "..." }
// 2. the server answers { "type": "auth.ok" }, or closes with 4401
// 3. the server then pushes the notifications of that student
// 4. the socket is closed when the access token expires (15 minutes):
//    the client refreshes its token and connects again
function notificationsRoute(app: FastifyInstance) {
    app.get('/api/ws/notifications', { websocket: true }, (socket) => {
        let user: NotificationUser | null = null;
        let expiryTimer: NodeJS.Timeout | undefined;

        const authTimer = setTimeout(() => {
            socket.close(CLOSE_UNAUTHORIZED, 'Authentication timeout');
        }, AUTH_TIMEOUT_MS);

        // unknown: we only turn it into text, whatever form ws gives it in
        socket.on('message', (data: unknown) => {
            if (user !== null) return; // after the auth, the client has nothing to say
            clearTimeout(authTimer);

            user = authenticateMessage(app, String(data));
            if (user === null) {
                socket.close(CLOSE_UNAUTHORIZED, 'Unauthorized');
                return;
            }

            notificationHub.add(user.userId, socket);
            expiryTimer = setTimeout(
                () => socket.close(CLOSE_UNAUTHORIZED, 'Token expired'),
                Math.max(0, user.expiresAt - Date.now()),
            );
            socket.send(JSON.stringify({ type: 'auth.ok' }));
        });

        socket.on('close', () => {
            clearTimeout(authTimer);
            clearTimeout(expiryTimer);
            if (user !== null) notificationHub.remove(user.userId, socket);
        });
    });
}

export function registerNotificationRoutes(app: FastifyInstance) {
    notificationsRoute(app);
}