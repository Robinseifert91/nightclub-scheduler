import { Response } from 'express';

// userId → Set of active SSE response streams
const clients = new Map<string, Set<Response>>();

export function addSSEClient(userId: string, res: Response): void {
  if (!clients.has(userId)) clients.set(userId, new Set());
  clients.get(userId)!.add(res);
}

export function removeSSEClient(userId: string, res: Response): void {
  const set = clients.get(userId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) clients.delete(userId);
}

export function sendSSEToUser(userId: string, payload: object): void {
  const userClients = clients.get(userId);
  if (!userClients || userClients.size === 0) return;
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  const dead: Response[] = [];
  for (const res of userClients) {
    try {
      res.write(data);
    } catch {
      dead.push(res);
    }
  }
  dead.forEach(res => userClients.delete(res));
}

export function sendSSEToUsers(userIds: string[], payload: object): void {
  for (const id of userIds) sendSSEToUser(id, payload);
}
