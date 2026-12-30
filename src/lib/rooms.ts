import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { sanitizeIdSegment } from '../utils/music';
import type {
  DirectoryUser,
  PlaylistTrackItem,
  RoomDoc,
  RoomQueueItem,
  Track,
} from '../types/obsidian';

export async function hashEmailForIndex(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(normalized));
  const bytes = Array.from(new Uint8Array(digest));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function syncUserDirectoryProfile(user: {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
}): Promise<void> {
  const cleanName = user.displayName.trim().slice(0, 64) || 'Listener';
  const dirPath = `userDirectory/${user.uid}`;
  try {
    await setDoc(doc(db, 'userDirectory', user.uid), {
      uid: user.uid,
      displayName: cleanName,
      displayNameLower: cleanName.toLowerCase(),
      photoURL: user.photoURL.trim().slice(0, 512),
      updatedAt: serverTimestamp(),
    });

    if (user.email && user.email.includes('@')) {
      const emailHash = await hashEmailForIndex(user.email);
      await setDoc(doc(db, 'userEmailIndex', emailHash), {
        uid: user.uid,
        displayName: cleanName,
        photoURL: user.photoURL.trim().slice(0, 512),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, dirPath);
  }
}

/**
 * Checks the app's database to verify a user exists by exact email
 * (via SHA-256 email index — zero email enumeration) or display name.
 */
export async function lookupObsidianUser(input: string): Promise<DirectoryUser[]> {
  const trimmed = input.trim();
  if (!trimmed) return [];

  if (trimmed.includes('@')) {
    const emailHash = await hashEmailForIndex(trimmed);
    const path = `userEmailIndex/${emailHash}`;
    try {
      const snap = await getDoc(doc(db, 'userEmailIndex', emailHash));
      if (!snap.exists()) return [];
      const data = snap.data() as { uid: string; displayName: string; photoURL?: string };
      return [
        {
          uid: data.uid,
          displayName: data.displayName || 'Obsidian Listener',
          displayNameLower: (data.displayName || '').toLowerCase(),
          photoURL: data.photoURL || '',
        },
      ];
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  const lower = trimmed.toLowerCase();
  const path = 'userDirectory';
  try {
    const q = query(
      collection(db, 'userDirectory'),
      where('displayNameLower', '>=', lower),
      where('displayNameLower', '<=', `${lower}\uf8ff`),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as DirectoryUser;
      return {
        uid: data.uid,
        displayName: data.displayName,
        displayNameLower: data.displayNameLower,
        photoURL: data.photoURL || '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createListeningRoom(params: {
  name: string;
  description: string;
  isPublic: boolean;
  hostUid: string;
  hostName: string;
  initialTrack?: Track | null;
}): Promise<string> {
  const path = 'rooms';
  try {
    const currentTrack: PlaylistTrackItem | null = params.initialTrack
      ? {
          id: params.initialTrack.id.slice(0, 64),
          source: params.initialTrack.source,
          title: params.initialTrack.title.slice(0, 180),
          artistId: params.initialTrack.artistId.slice(0, 80),
          artistName: params.initialTrack.artistName.slice(0, 120),
          artistAvatar: (params.initialTrack.artistAvatar ?? '').slice(0, 512),
          albumName: (params.initialTrack.albumName ?? 'Single').slice(0, 160),
          coverUrl: (params.initialTrack.coverUrl ?? '').slice(0, 512),
          duration: Math.max(0, Math.round(params.initialTrack.duration || 0)),
          genre: (params.initialTrack.genre ?? 'Electronic').slice(0, 60),
          bpm: params.initialTrack.bpm ?? null,
          releaseDate: (params.initialTrack.releaseDate ?? '').slice(0, 40),
        }
      : null;

    const docRef = await addDoc(collection(db, 'rooms'), {
      name: params.name.trim().slice(0, 80) || 'Obsidian Room',
      description: params.description.trim().slice(0, 200),
      hostUid: params.hostUid,
      hostName: params.hostName.trim().slice(0, 64) || 'Host',
      memberUids: [params.hostUid],
      invitedUids: [],
      isPublic: Boolean(params.isPublic),
      currentTrack,
      playbackState: 'paused',
      positionSec: 0,
      lastSyncedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinListeningRoom(roomId: string, uid: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      memberUids: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveListeningRoom(roomId: string, uid: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      memberUids: arrayRemove(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteListeningRoom(roomId: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Adds verified user to room.invitedUids and writes a room_invite notification
 * directly into their in-app Obsidian inbox.
 */
export async function sendRoomInviteNotification(params: {
  room: RoomDoc;
  inviterUid: string;
  inviterName: string;
  invitee: DirectoryUser;
}): Promise<void> {
  const roomPath = `rooms/${params.room.id}`;
  const notifId = sanitizeIdSegment(`invite_${params.room.id}_${params.inviterUid}`);
  const notifPath = `users/${params.invitee.uid}/notifications/${notifId}`;
  try {
    if (!params.room.invitedUids.includes(params.invitee.uid)) {
      await updateDoc(doc(db, 'rooms', params.room.id), {
        invitedUids: arrayUnion(params.invitee.uid),
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'users', params.invitee.uid, 'notifications', notifId), {
      type: 'room_invite',
      source: 'audius',
      artistId: params.inviterUid,
      artistName: params.inviterName.trim().slice(0, 120) || 'Obsidian Listener',
      trackId: params.room.currentTrack?.id ?? 'room',
      trackTitle: `Invited you to ${params.room.name}`.slice(0, 180),
      coverUrl: (params.room.currentTrack?.coverUrl ?? params.invitee.photoURL ?? '').slice(0, 512),
      read: false,
      createdAt: serverTimestamp(),
      roomId: params.room.id,
      roomName: params.room.name.slice(0, 80),
      inviterUid: params.inviterUid,
      inviterName: params.inviterName.trim().slice(0, 64) || 'Host',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${roomPath} -> ${notifPath}`);
  }
}

export async function addTrackToRoomQueue(params: {
  roomId: string;
  track: Track;
  addedByUid: string;
  addedByName: string;
}): Promise<void> {
  const path = `rooms/${params.roomId}/queue`;
  try {
    await addDoc(collection(db, 'rooms', params.roomId, 'queue'), {
      id: params.track.id.slice(0, 64),
      source: params.track.source,
      title: params.track.title.slice(0, 180),
      artistId: params.track.artistId.slice(0, 80),
      artistName: params.track.artistName.slice(0, 120),
      artistAvatar: (params.track.artistAvatar ?? '').slice(0, 512),
      albumName: (params.track.albumName ?? 'Single').slice(0, 160),
      coverUrl: (params.track.coverUrl ?? '').slice(0, 512),
      duration: Math.max(0, Math.round(params.track.duration || 0)),
      genre: (params.track.genre ?? 'Electronic').slice(0, 60),
      bpm: params.track.bpm ?? null,
      releaseDate: (params.track.releaseDate ?? '').slice(0, 40),
      addedByUid: params.addedByUid,
      addedByName: params.addedByName.trim().slice(0, 64) || 'Listener',
      voterUids: [params.addedByUid],
      voteCount: 1,
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleRoomQueueVote(params: {
  roomId: string;
  item: RoomQueueItem;
  uid: string;
}): Promise<void> {
  const path = `rooms/${params.roomId}/queue/${params.item.queueItemId}`;
  const hasVoted = params.item.voterUids.includes(params.uid);
  const nextVoters = hasVoted
    ? params.item.voterUids.filter((id) => id !== params.uid)
    : [...params.item.voterUids, params.uid].slice(0, 50);
  try {
    await updateDoc(doc(db, 'rooms', params.roomId, 'queue', params.item.queueItemId), {
      voterUids: nextVoters,
      voteCount: nextVoters.length,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeRoomQueueItem(roomId: string, queueItemId: string): Promise<void> {
  const path = `rooms/${roomId}/queue/${queueItemId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'queue', queueItemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncRoomPlaybackState(params: {
  roomId: string;
  currentTrack: PlaylistTrackItem | null;
  playbackState: 'playing' | 'paused';
  positionSec: number;
}): Promise<void> {
  const path = `rooms/${params.roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', params.roomId), {
      currentTrack: params.currentTrack,
      playbackState: params.playbackState,
      positionSec: Math.max(0, Math.round(params.positionSec * 10) / 10),
      lastSyncedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function sortRoomQueue(items: RoomQueueItem[]): RoomQueueItem[] {
  return [...items].sort((a, b) => {
    if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
    const at = (a.addedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
    const bt = (b.addedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
    return at - bt;
  });
}
