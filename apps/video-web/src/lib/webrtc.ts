/**
 * Обёртка над RTCPeerConnection для full-mesh P2P.
 * Один peer на каждого удалённого участника.
 */

const STUN_URLS = ['stun:stun.l.google.com:19302'];

export interface PeerCallbacks {
  onTrack: (userId: string, stream: MediaStream) => void;
  onIceCandidate: (userId: string, candidate: RTCIceCandidateInit) => void;
  onConnectionStateChange?: (userId: string, state: RTCPeerConnectionState) => void;
}

export class PeerConnection {
  private pc: RTCPeerConnection;
  private pendingCandidates: RTCIceCandidateInit[] = [];

  constructor(
    public readonly userId: string,
    private readonly localStream: MediaStream,
    private readonly callbacks: PeerCallbacks,
  ) {
    this.pc = new RTCPeerConnection({
      iceServers: [{ urls: STUN_URLS }],
    });

    this.localStream.getTracks().forEach((track) => {
      this.pc.addTrack(track, this.localStream);
    });

    this.pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.callbacks.onIceCandidate(
          this.userId,
          e.candidate.toJSON(),
        );
      }
    };

    this.pc.ontrack = (e) => {
      const [stream] = e.streams;
      if (stream) this.callbacks.onTrack(this.userId, stream);
    };

    this.pc.onconnectionstatechange = () => {
      this.callbacks.onConnectionStateChange?.(this.userId, this.pc.connectionState);
    };
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    return offer;
  }

  async handleOffer(offer: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit> {
    await this.pc.setRemoteDescription(new RTCSessionDescription(offer));
    await this.flushPendingCandidates();
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    return answer;
  }

  async handleAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    if (this.pc.signalingState === 'have-local-offer') {
      await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
      await this.flushPendingCandidates();
    }
  }

  async handleIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (this.pc.remoteDescription) {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } else {
      this.pendingCandidates.push(candidate);
    }
  }

  private async flushPendingCandidates(): Promise<void> {
    for (const c of this.pendingCandidates) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(c));
      } catch (e) {
        console.warn('addIceCandidate failed', e);
      }
    }
    this.pendingCandidates = [];
  }

  close(): void {
    this.pc.close();
  }
}