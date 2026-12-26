/** Records a sensitive action. Pass the transaction client so it commits with the change. */
export const audit = (client, req, action, entity, entityId, detail) =>
  client.auditLog.create({
    data: {
      actorId: req.user?.id ?? null, actorName: req.user?.name ?? 'System', action, entity,
      entityId: entityId ? String(entityId) : null, detail: detail ?? undefined, ip: req.ip ?? null,
    },
  });
