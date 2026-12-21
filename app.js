import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, addDoc, deleteDoc, updateDoc, onSnapshot, query, where, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// ▼▼▼ REMPLACEZ CE BLOC par la configuration de VOTRE projet Firebase ▼▼▼
const firebaseConfig = {
  apiKey: "AIzaSyD--H1BKtDm0cBIWYI7Ss43R-P-MSH7SNY",
  authDomain: "english-club-fcb06.firebaseapp.com",
  projectId: "english-club-fcb06",
  storageBucket: "english-club-fcb06.firebasestorage.app",
  messagingSenderId: "843247382137",
  appId: "1:843247382137:web:62338ae18b6aa088206ea8",
  measurementId: "G-K951X2LM1M"
};

// ▲▲▲

const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const el = (tag, text = "", cls = "") => Object.assign(document.createElement(tag), { textContent: text, className: cls });
const say = t => $("msg").textContent = t;
const fail = e => { console.error(e); say("Action impossible. Vérifiez les informations et la connexion. (" + (e.code || e.message) + ")"); };
let me = null, signup = false, pendingName = "", stopMe = null, stops = [], tab = "";

$("switch").onclick = () => {
  signup = !signup;
  $("name").hidden = !signup;
  $("name").required = signup;
  $("authTitle").textContent = signup ? "Créer un compte" : "Connexion";
  $("go").textContent = signup ? "Créer mon compte" : "Se connecter";
  $("switch").textContent = signup ? "J’ai déjà un compte" : "Créer un compte";
};
$("auth").onsubmit = async e => {
  e.preventDefault(); say(""); $("go").disabled = true;
  try {
    pendingName = $("name").value.trim();
    if (signup && pendingName.length < 2) say("Écrivez votre prénom et votre nom.");
    else await (signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, $("email").value, $("pass").value);
  } catch (err) { fail(err); }
  $("go").disabled = false;
};
$("reset").onclick = () => $("email").value
  ? sendPasswordResetEmail(auth, $("email").value).then(() => say("Si ce compte existe, un e-mail a été envoyé (regardez aussi les spams)."), fail)
  : say("Écrivez d’abord votre adresse e-mail.");
$("logout").onclick = () => signOut(auth);

const clear = () => { stops.forEach(s => s()); stops = []; $("view").replaceChildren(); };

onAuthStateChanged(auth, user => {
  stopMe?.(); stopMe = null; clear(); me = null; tab = ""; say("");
  $("auth").hidden = !!user; $("logout").hidden = !user; $("nav").hidden = true;
  if (!user) return;
  $("email").value = $("pass").value = $("name").value = "";
  const ref = doc(db, "users", user.uid);
  stopMe = onSnapshot(ref, snap => {
    if (!snap.exists()) {
      if (!snap.metadata.fromCache) {
        const name = (pendingName.length >= 2 ? pendingName : "Membre " + user.uid.slice(0, 4)).slice(0, 40);
        setDoc(ref, { name, email: user.email, role: "eleve", blocked: false }).catch(fail);
      }
      return;
    }
    const before = me;
    me = { id: user.uid, ...snap.data() };
    $("nav").hidden = me.blocked;
    if (me.blocked) { clear(); say("Votre compte est bloqué. Parlez à un responsable du club."); return; }
    if (!before || before.blocked || before.role !== me.role) { say(""); menu(); show("Accueil"); }
  }, fail);
});

function menu() {
  const tabs = ["Accueil", "Calendrier", "Leçons", "Annonces", "Forum"];
  if (me.role === "admin") tabs.push("Membres");
  $("nav").replaceChildren(...tabs.map(t => { const b = el("button", t); b.onclick = () => show(t); return b; }));
}

const today = () => new Date().toLocaleDateString("sv");
const when = t => t ? t.toDate().toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "";
const T = ["title", "Titre"], B = ["body", "Texte", "textarea"];
const types = {
  events: { fields: [T, ["date", "Date", "date"], B], q: () => [where("date", ">=", today()), orderBy("date"), limit(30)] },
  announcements: { fields: [T, B], q: () => [orderBy("createdAt", "desc"), limit(15)] },
  lessons: { fields: [T, ["category", "Catégorie", ["Grammaire", "Expression"]], B], q: () => [orderBy("createdAt", "desc"), limit(50)] },
  posts: { fields: [["body", "Votre message (1000 caractères maximum)", "textarea"]], q: () => [orderBy("createdAt", "desc"), limit(30)] }
};

function show(name) {
  clear(); say(""); tab = name;
  [...$("nav").children].forEach(b => b.setAttribute("aria-current", b.textContent === name));
  if (name === "Accueil") {
    $("view").append(el("h2", "Welcome, " + me.name + " !"));
    list("announcements", "Dernières annonces", 3);
    list("events", "Prochains événements", 3);
  }
  if (name === "Calendrier") list("events", "Calendrier des événements");
  if (name === "Leçons") list("lessons", "Leçons");
  if (name === "Annonces") list("announcements", "Annonces");
  if (name === "Forum") list("posts", "Forum");
  if (name === "Membres") members();
}

function form(type) {
  const f = el("form", "", "card");
  for (const [key, label, kind] of types[type].fields) {
    let input;
    if (Array.isArray(kind)) { input = el("select"); input.append(...kind.map(o => el("option", o))); }
    else if (kind === "textarea") { input = el("textarea"); input.rows = 4; input.maxLength = type === "posts" ? 1000 : 10000; }
    else { input = el("input"); input.type = kind || "text"; input.maxLength = 120; }
    input.name = key; input.required = true; input.placeholder = label; input.ariaLabel = label;
    f.append(input);
  }
  const send = el("button", "Publier"); f.append(send);
  f.onsubmit = async e => {
    e.preventDefault();
    const data = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]));
    if (Object.values(data).some(v => !v)) return say("Remplissez tous les champs.");
    send.disabled = true;
    if (type === "posts") Object.assign(data, { uid: me.id, name: me.name });
    try { await addDoc(collection(db, type), { ...data, createdAt: serverTimestamp() }); f.reset(); say("Publié."); }
    catch (err) { fail(err); }
    send.disabled = false;
  };
  return f;
}

function remove(type, id) {
  const b = el("button", "Supprimer", "link");
  b.onclick = () => confirm("Supprimer définitivement ?") && deleteDoc(doc(db, type, id)).catch(fail);
  return b;
}

function list(type, title, max) {
  const box = el("div"), admin = me.role === "admin";
  $("view").append(el("h2", title));
  if (!max && (admin || type === "posts")) $("view").append(form(type));
  $("view").append(box);
  stops.push(onSnapshot(query(collection(db, type), ...types[type].q()), snap => {
    box.replaceChildren(...snap.docs.slice(0, max).map(d => {
      const x = d.data(), card = el("article", "", "card");
      if (type === "events") {
        const day = new Date(x.date + "T12:00"), badge = el("div", "", "date");
        badge.append(el("span", day.toLocaleDateString("fr-FR", { month: "short" })), el("b", day.getDate()));
        card.classList.add("event");
        card.append(badge, el("h3", x.title), el("small", day.toLocaleDateString("fr-FR", { dateStyle: "full" })));
      } else {
        card.append(el("h3", type === "posts" ? x.name : x.title), el("small", [x.category, when(x.createdAt)].filter(Boolean).join(", ")));
      }
      card.append(el("p", x.body));
      if (admin || x.uid === me.id) card.append(remove(type, d.id));
      return card;
    }));
    if (snap.empty) box.append(el("p", "Rien pour le moment."));
  }, fail));
}

function members() {
  const search = el("input"), box = el("div");
  search.placeholder = "Chercher un nom ou un e-mail";
  let docs = [];
  const draw = () => box.replaceChildren(...docs
    .filter(d => (d.data().name + " " + d.data().email).toLowerCase().includes(search.value.toLowerCase()))
    .slice(0, 50).map(d => {
      const u = d.data(), card = el("article", "", "card");
      card.append(el("h3", u.name), el("small", u.email));
      if (u.role === "admin") card.append(el("p", "Responsable"));
      else {
        const b = el("button", u.blocked ? "Débloquer" : "Bloquer");
        b.onclick = () => updateDoc(d.ref, { blocked: !u.blocked }).catch(fail);
        card.append(b);
      }
      return card;
    }));
  search.oninput = draw;
  $("view").append(el("h2", "Membres"), search, box);
  stops.push(onSnapshot(collection(db, "users"), s => { docs = s.docs; draw(); }, fail));
}
