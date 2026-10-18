export interface VideoJoinPayload {
  roomId: string;
}

export interface VideoOfferPayload {
  roomId: string;
  targetUserId: string;
  sdp: unknown;
}

export interface VideoAnswerPayload {
  roomId: string;
  targetUserId: string;
  sdp: unknown;
}

export interface VideoIcePayload {
  roomId: string;
  targetUserId: string;
  candidate: unknown;
}

export interface VideoParticipantEvent {
  roomId: string;
  userId: string;
  email?: string;
  displayName?: string;
}