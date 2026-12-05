import { useEffect, useState, useRef } from "react";
import {
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  deleteDoc,
  doc,
  limit,
  getDocs,
  writeBatch,
  updateDoc,
  arrayUnion,
  setDoc,
} from "firebase/firestore";
import { db } from "../firebase";

export function useChat(collectionName: string, nickname?: string) {
  const [msgs, setMsgs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const isClearingRef  = useRef(false);

  const hydrateCodeMessages = async (messages: any[]) => {
    return Promise.all(messages.map(async (msg) => {
      if (msg.type !== "code" || msg.codeStorage !== "firestore_chunks" || msg.codeStatus !== "ready") {
        return msg;
      }

      try {
        const chunkSnapshot = await getDocs(collection(db, collectionName, msg.id, "codeChunks"));
        const chunks = chunkSnapshot.docs
          .map((chunk) => ({ index: chunk.data().index as number, content: chunk.data().content as string }))
          .sort((a, b) => a.index - b.index)
          .map((chunk) => chunk.content)
          .join("");
        return { ...msg, text: chunks };
      } catch (error) {
        console.error("Error loading code message:", error);
        return { ...msg, codeStatus: "error" };
      }
    }));
  };

  // ── Subscribe ─────────────────────────────────────────────────────────────
  const subscribe = () => {
    if (isClearingRef.current) return;
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }

    const q = query(
      collection(db, collectionName),
      orderBy("ts", "desc"),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        if (isClearingRef.current) return;

        const allMsgs = snap.docs
          .map((d) => ({
            id: d.id,
            ...d.data(),
            ts: d.data().ts || serverTimestamp(),
          }))
          // Header dustbin = per-user delete (deletedFor field)
          // Only filter out messages deleted by this user via header dustbin
          .filter((msg: any) => {
            if (!msg.deletedFor) return true;
            return !msg.deletedFor.includes(nickname);
          });

        void hydrateCodeMessages([...allMsgs].reverse()).then((hydratedMessages) => {
          if (!isClearingRef.current) {
            setMsgs(hydratedMessages);
            setLoading(false);
          }
        });
      },
      (error) => {
        console.error("Chat listener error:", error);
        // Do NOT clear existing messages on network error — Firestore automatically
        // retries the listener when connectivity restores, so keep what's visible.
        if (!isClearingRef.current) {
          setLoading(false);
        }
      }
    );

    unsubscribeRef.current = unsubscribe;
  };

  useEffect(() => {
    if (!nickname) { setLoading(false); return; }
    subscribe();
    return () => {
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
        unsubscribeRef.current = null;
      }
    };
  }, [collectionName, nickname]);

  // ── Send ──────────────────────────────────────────────────────────────────
  const send = async (
    text: string,
    type: string = "text",
    imageUrl?: string,
    fileName?: string,
    _moodMetadata?: any,
    replyTo?: { id: string; text: string; by: string } | null,
    videoUrl?: string,
    fileUrl?: string,
    mimeType?: string,
    language?: string
  ) => {
    try {
      const messageData: any = {
        by:              type === "system" ? "System" : (nickname || "Anonymous"),
        type,
        ts:              serverTimestamp(),
        to:              "all",
        replyTo:         replyTo || null,
        seenBy:          [],
        clientTimestamp: new Date().toISOString(),
        deletedFor:      [], // used only by header dustbin (per-user delete)
      };

      if (type === "image") {
        messageData.imageUrl = imageUrl;
        messageData.fileName = fileName;
        messageData.text     = "";
      } else if (type === "video") {
        messageData.videoUrl = videoUrl;
        messageData.fileName = fileName;
        messageData.text     = "";
      } else if (type === "file") {
        messageData.fileUrl  = fileUrl;
        messageData.fileName = fileName;
        messageData.mimeType = mimeType;
        messageData.text     = "";
      } else if (type === "code") {
        const codeBytes = new TextEncoder().encode(text).byteLength;
        const lineCount = text.split("\n").length;
        const shouldChunk = codeBytes > 700000;
        messageData.language = language || "auto";
        messageData.codeLineCount = lineCount;
        messageData.codeByteLength = codeBytes;
        messageData.codeStorage = shouldChunk ? "firestore_chunks" : "inline";
        messageData.codeStatus = shouldChunk ? "uploading" : "ready";
        messageData.text = shouldChunk ? "" : text;
      } else if (type === "system") {
        messageData.text         = text;
        messageData.by           = "System";
        messageData.replyTo      = null;
      } else {
        messageData.text = text;
      }

      const docRef = await addDoc(collection(db, collectionName), messageData);

      if (type === "code" && messageData.codeStorage === "firestore_chunks") {
        try {
          const chunkSize = 450000;
          const chunkCount = Math.ceil(text.length / chunkSize);

          for (let start = 0, index = 0; start < text.length; start += chunkSize, index += 1) {
            const batch = writeBatch(db);
            const chunkRef = doc(
              collection(db, collectionName, docRef.id, "codeChunks"),
              String(index).padStart(6, "0")
            );
            batch.set(chunkRef, {
              index,
              content: text.slice(start, start + chunkSize),
            });
            await batch.commit();
          }

          await updateDoc(docRef, {
            codeChunkCount: chunkCount,
            codeStatus: "ready",
          });
        } catch (error) {
          await updateDoc(docRef, { codeStatus: "error" });
          throw error;
        }
      }

      return docRef.id;
    } catch (error) {
      console.error("Error sending message:", error);
      throw error;
    }
  };

  // ── Delete single message — HARD DELETE for BOTH users ───────────────────
  // This is triggered by the per-message dustbin icon
  // It permanently deletes the document so NEITHER user sees it anymore
  const deleteMessage = async (messageId: string) => {
    try {
      const chunksSnapshot = await getDocs(collection(db, collectionName, messageId, "codeChunks"));
      if (!chunksSnapshot.empty) {
        for (let i = 0; i < chunksSnapshot.docs.length; i += 500) {
          const batch = writeBatch(db);
          chunksSnapshot.docs.slice(i, i + 500).forEach((chunk) => batch.delete(chunk.ref));
          await batch.commit();
        }
      }
      await deleteDoc(doc(db, collectionName, messageId));
    } catch (error) {
      console.error("Error deleting message:", error);
      throw error;
    }
  };

  // ── Clear ALL messages — SOFT DELETE for THIS user only ──────────────────
  // This is triggered by the header dustbin icon
  // It adds nickname to deletedFor so only THIS user's view is cleared
  // The other user still sees all their messages
  const clear = async () => {
    isClearingRef.current = true;

    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }

    // Clear UI immediately for this user
    setMsgs([]);

    try {
      const snapshot = await getDocs(collection(db, collectionName));

      if (!snapshot.empty) {
        console.log(`Marking ${snapshot.docs.length} messages as deleted for ${nickname}`);

        const docs = snapshot.docs;
        for (let i = 0; i < docs.length; i += 500) {
          const batch = writeBatch(db);
          const chunk = docs.slice(i, i + 500);
          chunk.forEach((d) => {
            batch.update(doc(db, collectionName, d.id), {
              deletedFor: arrayUnion(nickname),
            });
          });
          await batch.commit();
        }
        console.log(`✅ All messages hidden for ${nickname} only`);
      }

      await new Promise(resolve => setTimeout(resolve, 800));

    } catch (error) {
      console.error("Error clearing messages:", error);
      setMsgs([]);
      throw error;
    } finally {
      isClearingRef.current = false;
      subscribe();
      setLoading(false);
    }
  };

  return { msgs, send, clear, deleteMessage, loading };
}