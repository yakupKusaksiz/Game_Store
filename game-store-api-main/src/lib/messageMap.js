// src/lib/messageMap.js
export function mapMessageDto(dto, me) {
  const ts =
    typeof dto.ts === "number"
      ? dto.ts
      : Date.parse(dto.createdAt ?? dto.timestamp ?? dto.sentAt ?? "") || Date.now();

  const from =
    dto.fromUsername ?? dto.senderUsername ?? dto.from ?? dto.sender?.username ?? "";

  const to =
    dto.toUsername ?? dto.receiverUsername ?? dto.to ?? dto.receiver?.username ?? "";

  const text = dto.text ?? dto.message ?? dto.content ?? "";

  return {
    id: dto.id ?? crypto.randomUUID(),
    text,
    ts,
    from,
    to,
  };
}
