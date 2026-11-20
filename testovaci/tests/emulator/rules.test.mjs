import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where } from "firebase/firestore";

const env = await initializeTestEnvironment({
  projectId: "demo-krizik",
  firestore: { rules: readFileSync("/Users/filip/Desktop/test_exam/firestore.rules", "utf8"), host: "127.0.0.1", port: 8189 }
});

const tok = (email) => ({ email, email_verified: true });
const admin = env.authenticatedContext("adm", tok("filip.hanel@skolakrizik.cz")).firestore();
const stud = env.authenticatedContext("stu1", tok("jan.novak@skolakrizik.cz")).firestore();
const outsider = env.authenticatedContext("out", tok("x@gmail.com")).firestore();

await env.withSecurityRulesDisabled(async (ctx) => {
  const d = ctx.firestore();
  await setDoc(doc(d, "tests/active1"), { title: "A", isActive: true, questions: [] });
  await setDoc(doc(d, "tests/hidden1"), { title: "H", isActive: false, questions: [] });
  await setDoc(doc(d, "testAnswers/active1"), { answers: [{ a: 1 }] });
});

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); console.log("✔", name); pass++; } catch (e) { console.log("✘", name, "-", e.message.split("\n")[0]); fail++; }
}

await t("Admin: skryto -> aktivní (update isActive)", () => assertSucceeds(updateDoc(doc(admin, "tests/hidden1"), { isActive: true })));
await t("Admin: aktivní -> skryto", () => assertSucceeds(updateDoc(doc(admin, "tests/active1"), { isActive: false })));
await t("Admin: čte všechny testy (list bez filtru)", () => assertSucceeds(getDocs(collection(admin, "tests"))));
await t("Admin: čte testAnswers", () => assertSucceeds(getDoc(doc(admin, "testAnswers/active1"))));
// obnovit stav
await updateDoc(doc(admin, "tests/active1"), { isActive: true });
await updateDoc(doc(admin, "tests/hidden1"), { isActive: false });

await t("Student: dotaz where(isActive==true) projde", () => assertSucceeds(getDocs(query(collection(stud, "tests"), where("isActive", "==", true)))));
await t("Student: čte aktivní test", () => assertSucceeds(getDoc(doc(stud, "tests/active1"))));
await t("Student: NEČTE skrytý test", () => assertFails(getDoc(doc(stud, "tests/hidden1"))));
await t("Student: NEMŮŽE listovat všechny testy bez filtru", () => assertFails(getDocs(collection(stud, "tests"))));
await t("Student: NEČTE testAnswers", () => assertFails(getDoc(doc(stud, "testAnswers/active1"))));
await t("Student: NEMŮŽE měnit isActive", () => assertFails(updateDoc(doc(stud, "tests/hidden1"), { isActive: true })));
await t("Student: vytvoří svůj profil users/stu1", () => assertSucceeds(setDoc(doc(stud, "users/stu1"), { role: "student", attemptCount: {} })));
await t("Student: čte svůj profil", () => assertSucceeds(getDoc(doc(stud, "users/stu1"))));
await t("Student: dotaz na vlastní attempts (uid==)", () => assertSucceeds(getDocs(query(collection(stud, "attempts"), where("uid", "==", "stu1"), where("testId", "==", "active1")))));
await t("Student: NEČTE cizí attempts", () => assertFails(getDocs(query(collection(stud, "attempts"), where("uid", "==", "other")))));
await t("Cizí doména: nic nečte", () => assertFails(getDocs(query(collection(outsider, "tests"), where("isActive", "==", true)))));

console.log(`\nVýsledek: ${pass} OK, ${fail} selhalo`);
await env.cleanup();
process.exit(fail ? 1 : 0);
