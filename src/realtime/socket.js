/**
 * Realtime is intentionally DISABLED in the Kamdhenu Aviation build.
 *
 * The Kamdhenu ERP has no live-updating surface — every screen loads its data
 * on mount and refetches after a write — so the app opens no websocket at all.
 * This module is a no-op shim rather than a deletion because the Task Pro
 * screens this project was forked from still import these helpers; keeping the
 * exports lets those files compile while guaranteeing nothing connects, and
 * drops `socket.io-client` from the bundle entirely.
 *
 * If realtime is ever wanted here, restore the implementation from the
 * TaskProReact project rather than reinventing it.
 */
const noop = () => {};

export const connectSocket = noop;
export const getSocket = () => null;
export const disconnectSocket = noop;
export const joinOrgRoom = noop;
export const joinGroupRoom = noop;
export const leaveGroupRoom = noop;
export const sendTypingStart = noop;
export const sendTypingStop = noop;
