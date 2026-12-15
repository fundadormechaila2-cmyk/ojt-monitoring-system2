import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

export async function updateAccountEmail(uid, email) {
  const callable = httpsCallable(functions, "updateAccountEmail");
  const response = await callable({ uid, email });
  return response.data;
}
