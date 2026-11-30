import type { FirebaseApp } from "firebase/app";
import { getAuth, onAuthStateChanged, signInAnonymously, signOut } from "firebase/auth";
import { collection, deleteDoc, doc, getDocs, getFirestore, limit, orderBy, query, setDoc, updateDoc } from "firebase/firestore/lite";
import { z } from "zod";
import type { AuditFlag } from "@/types/marrow";

const states = ["reviewing", "called_billing", "appeal_sent", "resolved"] as const;
export const resolutionLabels = { reviewing: "Reviewing", called_billing: "Called billing", appeal_sent: "Appeal sent", resolved: "Resolved" } as const;
export const ruleIds = [
  "RULE_1_DUPLICATE_CHARGE", "RULE_2_BENCHMARK_SPIKE", "RULE_3_NCCI_UNBUNDLING",
  "RULE_4_ER_ACUITY_MISMATCH", "RULE_5_WRONGFUL_DENIAL",
] as const satisfies readonly AuditFlag["ruleId"][];

export const savedReviewSchema = z.object({
  title: z.literal("Medical bill checklist"),
  currency: z.string().regex(/^[A-Z]{3}$/),
  potentialSavingsMinor: z.number().int().min(0).max(100_000_000).nullable(),
  countryCode: z.string().regex(/^[A-Z]{2}$/).nullable(),
  ruleIds: z.array(z.enum(ruleIds)).max(ruleIds.length).refine((rules) => new Set(rules).size === rules.length),
  lineCount: z.number().int().min(1).max(10_000),
  resolutionStatus: z.enum(states),
  updatedAtMs: z.number().int().min(0).max(4_102_444_800_000),
}).strict();

export type SavedReview = z.infer<typeof savedReviewSchema>;
const pendingSessions = new WeakMap<FirebaseApp, Promise<string>>();

export function watchVaultSession(app: FirebaseApp, callback: (uid: string | null) => void) {
  return onAuthStateChanged(getAuth(app), (user) => callback(user?.isAnonymous ? user.uid : null));
}

async function sessionUid(app: FirebaseApp, create = false) {
  const auth = getAuth(app);
  await auth.authStateReady();
  if (auth.currentUser?.isAnonymous) return auth.currentUser.uid;
  if (auth.currentUser || !create) return null;
  let pending = pendingSessions.get(app);
  if (!pending) {
    pending = signInAnonymously(auth).then(({ user }) => user.uid).finally(() => pendingSessions.delete(app));
    pendingSessions.set(app, pending);
  }
  return pending;
}

export async function resetVaultSession(app: FirebaseApp) {
  await getAuth(app).authStateReady();
  if (getAuth(app).currentUser?.isAnonymous) await signOut(getAuth(app));
}

export async function saveReview(app: FirebaseApp, payload: SavedReview) {
  const data = savedReviewSchema.parse(payload);
  const uid = await sessionUid(app, true);
  if (!uid) throw new Error("An anonymous session is required.");
  const ref = doc(collection(getFirestore(app), "users", uid, "savedReviews"));
  await setDoc(ref, data);
  return ref.id;
}

export async function listSavedReviews(app: FirebaseApp) {
  const uid = await sessionUid(app);
  if (!uid) return [];
  const reviews = collection(getFirestore(app), "users", uid, "savedReviews");
  const snapshot = await getDocs(query(reviews, orderBy("updatedAtMs", "desc"), limit(100)));
  return snapshot.docs.flatMap((entry) => {
    const result = savedReviewSchema.safeParse(entry.data());
    return result.success ? [{ id: entry.id, ...result.data }] : [];
  });
}

export async function countSavedReviews(app: FirebaseApp) {
  const uid = await sessionUid(app);
  if (!uid) return 0;
  const { getCountFromServer, collection, getFirestore } = await import("firebase/firestore");
  return (await getCountFromServer(collection(getFirestore(app), "users", uid, "savedReviews"))).data().count;
}

export async function updateSavedReview(app: FirebaseApp, id: string, status: SavedReview["resolutionStatus"]) {
  const uid = await sessionUid(app);
  const resolutionStatus = z.enum(states).parse(status);
  if (!uid || !/^[A-Za-z0-9]{20}$/.test(id)) throw new Error("Invalid saved checklist.");
  await updateDoc(doc(getFirestore(app), "users", uid, "savedReviews", id), { resolutionStatus, updatedAtMs: Date.now() });
}

export async function deleteSavedReview(app: FirebaseApp, id: string) {
  const uid = await sessionUid(app);
  if (!uid || !/^[A-Za-z0-9]{20}$/.test(id)) throw new Error("Invalid saved checklist.");
  await deleteDoc(doc(getFirestore(app), "users", uid, "savedReviews", id));
}
