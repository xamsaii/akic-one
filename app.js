import { auth, db, firebaseConfig } from "./firebase-config.js";
const U = "https://www.gstatic.com/firebasejs/10.12.2/";
const { createUserWithEmailAndPassword: cu, signInWithEmailAndPassword: si, signOut, onAuthStateChanged, getAuth, sendPasswordResetEmail, updatePassword, reauthenticateWithCredential, EmailAuthProvider, deleteUser } = await import(U + "firebase-auth.js");
const { initializeApp, deleteApp } = await import(U + "firebase-app.js");
const { collection, addDoc, setDoc, doc, getDoc, getDocs, deleteDoc, query, where, serverTimestamp, deleteField } = await import(U + "firebase-firestore.js");

const $ = i => document.getElementById(i);
const e = s => String(s ?? "").replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`);
const D = ["Accountancy","International Relations","Biology","Computer Studies","Engineering","Criminology","Education"].map(x => "Department of " + x);
const T = ["1st Trimester", "2nd Trimester", "3rd Trimester"];
const ROLES = ["pending","student","faculty","chair","registrar","cashier","dean","hr","scholarship","adviser","admin","superadmin"];
const ROLE_LABEL = { pending:"Pending approval", student:"Student", faculty:"Faculty", chair:"Dept. Chairperson", registrar:"Registrar", cashier:"Cashier", dean:"Dean's Office", hr:"HR Personnel", scholarship:"Scholarship Focal", adviser:"Club Adviser", admin:"Admin (President / Board)", superadmin:"Super Admin" };
const toast = m => { const t = document.createElement("div"); t.className = "toast"; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 1800); };
const F = (k, l, t = "text", o) => ({ k, l, t, o });   // o = optional field (not required)
const dep = F("dept", "Department", D), term = F("term", "Term", T), stu = F("student", "Student", "stu"), fac = F("faculty", "Faculty", "fac");
const act = [F("title","Title"),F("date","Date","date"),F("venue","Venue"),F("status","Status",["Planned","Ongoing","Done"])];

// ---- Module registry: r = who can view, w = who can edit, c = Firestore collection, sc = row-scoped by role
const M = [
 {id:"dash",t:"Dashboard",i:"📊",r:["admin"],x:"dash"},
 {id:"curr",t:"Curriculum",i:"🎓",r:["student"],x:"curr"},
 {id:"enrollments",t:"Enrollment",i:"📚",r:["registrar","chair","student","dean"],w:["registrar"],c:"enrollments",sc:1,f:[stu,F("code","Subject Code"),F("title","Subject"),term,dep,F("status","Status",["Enrolled","Dropped","Completed"])]},
 {id:"grades",t:"Grades",i:"📝",r:["dean","chair","faculty","student","scholarship"],w:["faculty"],c:"grades",sc:1,f:[stu,F("code","Subject Code"),F("title","Subject"),term,F("grade","Grade","num"),dep]},
 {id:"billing",t:"Billing",i:"🧾",r:["cashier","student","scholarship"],w:["cashier"],c:"billing",sc:1,f:[stu,term,F("amount","Amount","num"),F("status","Status",["Unpaid","Partial","Paid"])]},
 {id:"admissions",t:"Admissions",i:"🧑‍🎓",r:["registrar"],w:["registrar"],c:"admissions",x:"admissions"},
 {id:"records",t:"Records",i:"🗂️",r:["registrar"],w:["registrar"],c:"records",f:[stu,F("doc","Record / Document"),F("remarks","Remarks","text",1)]},
 {id:"payments",t:"Payments",i:"💳",r:["cashier"],w:["cashier"],c:"payments",f:[stu,F("or","OR No."),F("amount","Amount","num"),F("method","Method",["Cash","GCash","Bank","Check"]),F("date","Date","date")]},
 {id:"cashouts",t:"Cash Out",i:"💸",r:["cashier"],w:["cashier"],c:"cashouts",f:[F("payee","Payee"),F("purpose","Purpose"),F("amount","Amount","num"),F("date","Date","date")]},
 {id:"cash",t:"Cash Reports",i:"📈",r:["cashier"],x:"cash"},
 {id:"payroll",t:"Payroll",i:"💰",r:["hr","cashier"],w:["hr"],c:"payroll",calc:d=>({net:(d.gross||0)-(d.deductions||0)}),f:[F("employee","Employee"),F("period","Period"),F("gross","Gross","num"),F("deductions","Deductions","num",1),F("net","Net Pay (auto)","auto")]},
 {id:"employees",t:"Employees",i:"👥",r:["hr"],w:["hr"],c:"employees",f:[F("name","Name"),F("position","Position"),F("office","Office"),F("status","Status",["Active","On Leave","Resigned"]),F("hired","Date Hired","date")]},
 {id:"attendance",t:"Attendance",i:"⏱️",r:["hr"],w:["hr"],c:"attendance",f:[F("employee","Employee"),F("date","Date","date"),F("tin","Time In","time"),F("tout","Time Out","time"),F("remarks","Remarks","text",1)]},
 {id:"leaves",t:"Leave",i:"🏖️",r:["hr"],w:["hr"],c:"leaves",f:[F("employee","Employee"),F("type","Type",["Vacation","Sick","Emergency","Maternity/Paternity"]),F("from","From","date"),F("to","To","date"),F("status","Status",["Pending","Approved","Denied"])]},
 {id:"offerings",t:"Course Offering",i:"📖",r:["dean","chair"],w:["dean"],c:"offerings",sc:1,f:[F("code","Code"),F("title","Title"),F("units","Units","num"),term,dep]},
 {id:"schedules",t:"Class Schedule",i:"🗓️",r:["dean","chair"],w:["dean"],c:"schedules",sc:1,f:[F("code","Subject Code"),F("day","Day",["Mon","Tue","Wed","Thu","Fri","Sat"]),F("time","Time"),F("room","Room"),fac,dep]},
 {id:"handling",t:"Course Handling",i:"👩‍🏫",r:["dean","chair","faculty"],w:["dean"],c:"handling",sc:1,f:[fac,F("code","Subject Code"),F("title","Subject"),term,dep]},
 {id:"lessonplans",t:"Lesson Plans",i:"🧠",r:["faculty"],w:["faculty"],c:"lessonplans",sc:1,f:[F("code","Subject Code"),F("title","Topic"),F("week","Week","num"),F("objectives","Objectives","text",1)]},
 {id:"programs",t:"Programs",i:"🏫",r:["dean","registrar","chair"],w:["dean"],c:"programs",f:[dep,F("code","Program Code"),F("name","Program Name")]},
 {id:"prospectus",t:"Courses (Prospectus)",i:"📘",r:["faculty","dean","chair","registrar"],w:["dean"],c:"prospectus",f:[F("program","Program","prog"),F("year","Year",["1","2","3","4"]),term,F("code","Code"),F("title","Title"),F("units","Units","num")]},
 {id:"deptact",t:"Dept. Activities",i:"🏛️",r:["chair"],w:["chair"],c:"deptActivities",sc:1,f:act},
 {id:"scholar",t:"Scholarships",i:"🏅",r:["scholarship"],w:["scholarship"],c:"scholarships",f:[stu,F("type","Scholarship"),F("discount","Discount %","num"),F("deductions","Deductions","num",1),F("status","Status",["Active","Probation","Lapsed"])]},
 {id:"clubact",t:"Club Activities",i:"🎯",r:["adviser"],w:["adviser"],c:"clubActivities",sc:1,f:act},
 {id:"clubann",t:"Announcements",i:"📣",r:["adviser"],w:["adviser"],c:"clubAnnouncements",sc:1,f:[F("title","Title"),F("message","Message")]},
 {id:"clubmem",t:"Members",i:"🧑‍🤝‍🧑",r:["adviser"],w:["adviser"],c:"clubMembers",sc:1,f:[F("name","Name"),F("position","Position"),F("status","Status",["Active","Inactive"])]},
 {id:"clubexp",t:"Budget & Expenses",i:"🪙",r:["adviser"],w:["adviser"],c:"clubExpenses",sc:1,f:[F("item","Item"),F("type","Type",["Budget","Expense"]),F("amount","Amount","num"),F("date","Date","date")]},
 {id:"access",t:"Access Control",i:"🛡️",r:[],x:"access"},
 {id:"users",t:"Users & Access",i:"🔐",r:[],x:"users"}
];

let me, mods, cur, grants = {};   // grants: Super Admin overrides, { "role__moduleId": "none" | "view" | "edit" }
const isSuper = () => me.role === "superadmin";
const defLvl = (r, m) => r === "superadmin" ? "edit" : ["users", "access"].includes(m.id) ? "none" : (m.w || []).includes(r) ? "edit" : m.r.includes(r) ? "view" : "none";
const lvl = m => { if (isSuper()) return "edit"; if (["users", "access"].includes(m.id)) return "none"; const l = grants[me.role + "__" + m.id] || defLvl(me.role, m); return l === "edit" && !m.c ? "view" : l; };
const can = m => lvl(m) === "edit" && !!m.c;
const tbl = (h, rows) => `<div class="tw"><table><thead><tr>${h.map(x=>`<th>${e(x)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
const val = (r, f) => f.t === "stu" ? r.studentName : f.t === "fac" ? r.facultyName : r[f.k];
const money = n => "₱" + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2 });
const stat = (l, v) => `<div class="card stat"><b>${e(v)}</b><span>${e(l)}</span></div>`;

async function list(m) {
  const k = [], r = me.role;
  if (m.sc && !grants[r + "__" + m.id]) {   // own-records only, unless the Super Admin gave this role module-wide access
    if (r === "chair") k.push(where("dept", "==", me.department || "-"));
    if (r === "faculty") k.push(where("facultyUid", "==", me.id));
    if (r === "adviser") k.push(where("clubId", "==", me.clubId || "-"));
    if (r === "student") k.push(where("studentUid", "==", me.id));
  }
  const s = await getDocs(query(collection(db, m.c), ...k));
  return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}
const all = async c => { try { return (await getDocs(collection(db, c))).docs.map(d => d.data()); } catch (x) { return []; } };
const sum = (a, k) => a.reduce((t, x) => t + (+x[k] || 0), 0);

// ---- Views
async function grid(m) {
  const rows = await list(m), w = can(m);
  $("view").innerHTML = `<div class="bar"><input id="q" placeholder="Filter this list…">${w ? '<button class="pri" id="add">＋ New record</button>' : ""}</div>` +
    tbl([...m.f.map(f => f.l), ...(w ? [""] : [])], "");
  const draw = q => {
    $("view").querySelector("tbody").innerHTML = rows.filter(r => JSON.stringify(r).toLowerCase().includes(q)).map(r =>
      `<tr data-id="${r.id}">${m.f.map(f => `<td data-l="${e(f.l)}">${e(val(r, f))}</td>`).join("")}${w ? '<td data-l=""><button class="mini">✎ Edit</button></td>' : ""}</tr>`).join("") ||
      `<tr><td class="mu">No records yet.</td></tr>`;
  };
  draw(""); $("q").oninput = ev => draw(ev.target.value.toLowerCase());
  if (w) {
    $("add").onclick = () => form(m);
    $("view").querySelector("tbody").onclick = ev => { const tr = ev.target.closest("tr[data-id]"); if (tr) form(m, rows.find(r => r.id === tr.dataset.id)); };
  }
}

async function form(m, row) {
  const pick = {};
  for (const f of m.f) if (f.t === "prog") {
    const s = await getDocs(collection(db, "programs")), names = s.docs.map(d => d.data()).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    pick[f.k] = `<option value="">— Select program${names.length ? "" : " (none yet — add one under Programs first)"} —</option>` + names.map(p => `<option ${row && row[f.k] === p.name ? "selected" : ""} value="${e(p.name)}">${e(p.name)}</option>`).join("");
  }
  for (const f of m.f) if (f.t === "stu" || f.t === "fac") {
    const s = await getDocs(query(collection(db, "users"), where("role", "==", f.t === "stu" ? "student" : "faculty")));
    pick[f.k] = `<option value="">— Select ${f.t === "stu" ? "student" : "faculty"}${s.docs.length ? "" : f.t === "stu" ? " (none yet — admit a student in Admissions)" : " (none yet — create the account in Users & Access)"} —</option>` + s.docs.map(d => `<option value="${d.id}" ${row && row[f.k + "Uid"] === d.id ? "selected" : ""}>${e(d.data().name || d.data().email)}</option>`).join("");
  }
  const inp = f => {
    if (f.t === "auto") return "";
    const v = row ? e(row[f.k]) : "";
    const ctl = f.t === "prog" ? `<select name="${f.k}" required>${pick[f.k]}</select>` : f.t === "stu" || f.t === "fac" ? `<select name="${f.k}" required>${pick[f.k]}</select>`
      : Array.isArray(f.t) ? `<select name="${f.k}">${f.t.map(o => `<option ${row && row[f.k] === o ? "selected" : ""}>${e(o)}</option>`).join("")}</select>`
      : `<input name="${f.k}" type="${f.t === "num" ? "number" : f.t}" step="any" value="${v}" ${f.o ? "" : "required"}>`;
    return `<div><label>${e(f.l)}</label>${ctl}</div>`;
  };
  const md = $("modal"); md.hidden = false;
  md.innerHTML = `<form class="card"><h3>${row ? "Edit" : "Add"} ${e(m.t)}</h3>${m.f.map(inp).join("")}
   <div class="row"><button type="button" id="cx">Cancel</button>${row ? '<button type="button" id="del" class="danger">Delete</button>' : ""}<button class="pri">Save</button></div></form>`;
  $("cx").onclick = () => md.hidden = true;
  if (row) $("del").onclick = async () => { if (confirm("Delete this record?")) { await deleteDoc(doc(db, m.c, row.id)); md.hidden = true; show(cur); } };
  md.firstChild.onsubmit = async ev => {
    ev.preventDefault();
    const d = {};
    for (const f of m.f) {
      if (f.t === "auto") continue;
      const el = ev.target.elements[f.k];
      if (f.t === "stu" || f.t === "fac") { d[f.k + "Uid"] = el.value; d[f.k + "Name"] = el.selectedOptions[0]?.text || ""; }
      else d[f.k] = f.t === "num" ? +el.value : el.value;
    }
    if (me.role === "chair") d.dept = me.department;
    if (me.role === "faculty") { d.facultyUid = me.id; d.facultyName = me.name; if (me.department) d.dept = me.department; }
    if (me.role === "adviser") d.clubId = me.clubId;
    if (m.calc) Object.assign(d, m.calc(d));
    try {
      if (row) await setDoc(doc(db, m.c, row.id), d, { merge: true });
      else await addDoc(collection(db, m.c), { ...d, createdAt: serverTimestamp(), by: me.id });
      md.hidden = true; show(cur);
    } catch (x) { alert("Not allowed or failed: " + x.message); }
  };
}

async function dash() {
  const C = ["admissions","enrollments","employees","offerings","grades","scholarships","clubActivities"];
  const [a, en, em, of, gr, sch, ca, bl, pay, co, pr] = await Promise.all([...C.map(all), all("billing"), all("payments"), all("cashouts"), all("payroll")]);
  $("view").innerHTML = `<div class="stats">${stat("Applicants", a.length)}${stat("Enrollment records", en.length)}${stat("Employees", em.length)}${stat("Courses offered", of.length)}${stat("Grades submitted", gr.length)}${stat("Scholars", sch.length)}${stat("Club activities", ca.length)}${stat("Total billed", money(sum(bl, "amount")))}${stat("Collected", money(sum(pay, "amount")))}${stat("Cash-outs", money(sum(co, "amount")))}${stat("Payroll (net)", money(sum(pr, "net")))}</div>`;
}
async function cash() {
  const [bl, pay, co] = await Promise.all([all("billing"), all("payments"), all("cashouts")]);
  const p = sum(pay, "amount"), o = sum(co, "amount");
  $("view").innerHTML = `<div class="stats">${stat("Total billed", money(sum(bl, "amount")))}${stat("Collections", money(p))}${stat("Cash-outs", money(o))}${stat("Net cash", money(p - o))}${stat("Receivable", money(sum(bl, "amount") - p))}</div>`;
}
async function curr() {
  const [p, en, gr] = await Promise.all([getDocs(query(collection(db, "prospectus"), where("program", "==", me.program || "-"))), list({ c: "enrollments", sc: 1 }), list({ c: "grades", sc: 1 })]);
  const g = {}; gr.forEach(x => g[x.code] = x);
  const enr = new Set(en.filter(x => x.status === "Enrolled").map(x => x.code));
  const rows = p.docs.map(d => d.data()).sort((a, b) => (a.year + a.term).localeCompare(b.year + b.term)).map(s => ({ ...s,
    st: g[s.code] ? (g[s.code].grade > 0 && g[s.code].grade <= 3 ? "Passed" : "Failed") : enr.has(s.code) ? "Enrolled" : "Remaining", gr: g[s.code]?.grade ?? "" }));
  const n = s => rows.filter(r => r.st === s).length;
  $("view").innerHTML = `<div class="stats">${stat("Passed", n("Passed"))}${stat("Enrolled", n("Enrolled"))}${stat("Remaining", n("Remaining"))}${stat("Failed", n("Failed"))}</div>` +
    tbl(["Year","Term","Code","Title","Units","Grade","Status"], rows.map(r => `<tr>${[r.year,r.term,r.code,r.title,r.units,r.gr,r.st].map((x,i)=>`<td data-l="${["Year","Term","Code","Title","Units","Grade","Status"][i]}">${e(x)}</td>`).join("")}</tr>`).join("") || `<tr><td class="mu">No prospectus found for your program.</td></tr>`);
}
let ut = "pending";   // active tab on Users & Access
const setBadge = n => { const a = document.querySelector('#nav a[data-id="users"]'); if (!a) return; let b = a.querySelector(".bd"); if (!n) return b && b.remove(); if (!b) { b = document.createElement("i"); b.className = "bd"; a.appendChild(b); } b.textContent = n; };
let lockModal = false;   // true while a dialog must not be dismissed by clicking outside it
const tmpPw = () => { const c = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; return [...crypto.getRandomValues(new Uint32Array(10))].map(n => c[n % c.length]).join(""); };

// Creates a login (Firebase Auth) + profile for someone WITHOUT signing the current user out
// (uses a temporary second Firebase app instance). The temporary password is returned once and never stored.
async function makeAccount(p) {
  const app2 = initializeApp(firebaseConfig, "sec" + Date.now() + Math.random().toString(36).slice(2, 6)), temp = tmpPw(), email = String(p.email).trim().toLowerCase();
  try {
    const a2 = getAuth(app2);
    const c = await cu(a2, email, temp);
    try {
      await setDoc(doc(db, "users", c.user.uid), { name: p.name, email, role: p.role, status: "active", department: p.department || "", program: p.program || "", clubId: p.clubId || "", studentNo: p.studentNo || "", admissionId: p.admissionId || "", mustChangePassword: true, createdAt: serverTimestamp(), createdBy: me.id });
    } catch (x) { await deleteUser(c.user).catch(() => {}); throw x; }   // roll back the login if the profile could not be saved
    await signOut(a2);
    return { uid: c.user.uid, email, temp };
  } finally { deleteApp(app2).catch(() => {}); }
}

function showCreds(c, name) {
  const md = $("modal"); md.hidden = false; lockModal = true;
  const txt = `ONE-AKIC login\nName: ${name}\nWebsite: ${location.origin}\nEmail: ${c.email}\nTemporary password: ${c.temp}\nYou will be asked to choose your own password the first time you log in.`;
  md.innerHTML = `<form class="card"><h3>✓ Account created</h3>
    <p class="mu">Give these login details to <b>${e(name)}</b>. The temporary password is shown <b>only once</b> and is not saved anywhere.</p>
    <div class="cred"><div><label>Login email</label><b>${e(c.email)}</b></div><div><label>Temporary password</label><code id="tp">${e(c.temp)}</code></div></div>
    <small class="mu" id="cm"></small>
    <div class="row"><button type="button" id="cp">📋 Copy login details</button><button type="button" id="rs">✉ Email a reset link instead</button></div>
    <div class="row"><button class="pri">Done</button></div></form>`;
  $("cp").onclick = async () => { try { await navigator.clipboard.writeText(txt); $("cm").textContent = "Copied ✓"; } catch (x) { $("cm").textContent = "Copy failed — select the password above and copy it by hand."; } };
  $("rs").onclick = async () => { try { await sendPasswordResetEmail(auth, c.email); $("cm").textContent = "Reset link emailed to " + c.email + " ✓"; } catch (x) { $("cm").textContent = x.code + " – " + x.message; } };
  md.firstChild.onsubmit = ev => { ev.preventDefault(); lockModal = false; md.hidden = true; };
}

async function users() {
  const us = (await getDocs(collection(db, "users"))).docs.map(d => ({ id: d.id, ...d.data() }));
  const isPend = u => (u.role || "pending") === "pending" && u.status !== "rejected";
  const pend = us.filter(isPend).sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
  setBadge(pend.length);
  $("view").onchange = null;
  $("view").innerHTML = `<div class="tabs"><button data-t="pending" class="${ut === "pending" ? "on" : ""}">Awaiting approval <b>${pend.length}</b></button><button data-t="all" class="${ut === "all" ? "on" : ""}">All users <b>${us.length}</b></button></div><div id="tab"></div>`;
  $("view").querySelectorAll(".tabs button").forEach(b => b.onclick = () => { ut = b.dataset.t; users(); });
  const opt = (list, v) => list.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${e(val)}" ${val === (v || "") ? "selected" : ""}>${e(lab)}</option>`; }).join("");
  const RL = ROLES.map(r => [r, ROLE_LABEL[r]]);
  const save = async (u, patch) => { await setDoc(doc(db, "users", u.id), patch, { merge: true }); Object.assign(u, patch); };

  // ---------- TAB 1: leftover accounts without a role (not created through Admissions / by the Super Admin) ----------
  if (ut === "pending") {
    const AR = ROLES.filter(r => r !== "pending" && r !== "superadmin").map(r => [r, ROLE_LABEL[r]]);
    $("tab").innerHTML = pend.length ? `<div class="apps">${pend.map(u => `<div class="card app" data-id="${u.id}">
      <div class="who"><b>${e(u.name)}</b><span>${e(u.email)}</span><small class="mu">Applied ${u.createdAt?.seconds ? new Date(u.createdAt.seconds * 1000).toLocaleDateString() : "recently"}</small></div>
      <div class="fields">
        <div><label>Assign role *</label><select class="ar"><option value="">Choose role…</option>${opt(AR)}</select></div>
        <div class="fd" hidden><label>Department</label><select class="adp">${opt([["", "—"], ...D])}</select></div>
        <div class="fp" hidden><label>Program</label><input class="apr"></div>
        <div class="fc" hidden><label>Club ID *</label><input class="acl"></div>
      </div>
      <div class="row"><button class="danger rej">✕ Reject</button><button class="pri apv">✓ Approve</button></div></div>`).join("")}</div>`
      : `<div class="card stat"><b>🎉 Nothing waiting</b><span>Students get their accounts from the Registrar's Office (Admissions page). Staff accounts are created here with “＋ Create account” on the All users tab.</span></div>`;
    $("tab").onchange = ev => {
      if (!ev.target.classList.contains("ar")) return;
      const c = ev.target.closest(".app"), r = ev.target.value;
      c.querySelector(".fd").hidden = !["chair", "faculty", "student"].includes(r);
      c.querySelector(".fp").hidden = r !== "student";
      c.querySelector(".fc").hidden = r !== "adviser";
    };
    $("tab").onclick = async ev => {
      const btn = ev.target.closest("button"), c = ev.target.closest(".app");
      if (!btn || !c) return;
      const u = us.find(x => x.id === c.dataset.id);
      try {
        if (btn.classList.contains("apv")) {
          const role = c.querySelector(".ar").value, department = c.querySelector(".adp").value, program = c.querySelector(".apr").value.trim(), clubId = c.querySelector(".acl").value.trim();
          if (!role) return alert("Choose a role for " + u.name + " first.");
          if (role === "chair" && !department) return alert("A Department Chairperson needs a department.");
          if (role === "adviser" && !clubId) return alert("A Club Adviser needs a Club ID.");
          btn.disabled = true;
          await save(u, { role, status: "active", department, program, clubId, approvedBy: me.id });
          toast("Approved ✓ " + u.name + " can now log in");
        } else if (btn.classList.contains("rej")) {
          if (!confirm("Reject the account of " + u.name + " (" + u.email + ")?")) return;
          btn.disabled = true;
          await save(u, { status: "rejected", rejectedBy: me.id });
          toast("Rejected");
        } else return;
        users();
      } catch (x) { btn.disabled = false; alert("Could not save: " + x.message); }
    };
    return;
  }

  // ---------- TAB 2: everyone (edit role / status / scope) ----------
  const sel = (id, k, list, v) => `<select data-id="${id}" data-k="${k}">${opt(list, v)}</select>`;
  us.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  $("tab").innerHTML = `<div class="bar"><input id="q" placeholder="Filter by name or email…"><select id="rf" class="fit"><option value="">All roles</option>${opt(RL)}</select><button class="pri" id="addUser">＋ Create account</button></div>` + tbl(["Name","Email","Role","Status","Department","Program","Club ID"], "");
  const draw = () => {
    const q = $("q").value.toLowerCase(), rf = $("rf").value;
    $("tab").querySelector("tbody").innerHTML = us.filter(u => (!rf || (u.role || "pending") === rf) && (String(u.name) + " " + u.email).toLowerCase().includes(q)).map(u => `<tr><td data-l="Name">${e(u.name)}</td><td data-l="Email">${e(u.email)}</td>
     <td data-l="Role">${sel(u.id, "role", RL, u.role || "pending")}</td><td data-l="Status">${sel(u.id, "status", ["active", "disabled", "rejected"], u.status || "active")}</td>
     <td data-l="Department">${sel(u.id, "department", [["", "—"], ...D], u.department)}</td>
     <td data-l="Program"><input data-id="${u.id}" data-k="program" value="${e(u.program)}"></td><td data-l="Club ID"><input data-id="${u.id}" data-k="clubId" value="${e(u.clubId)}"></td></tr>`).join("") || `<tr><td class="mu">No users found.</td></tr>`;
  };
  draw(); $("q").oninput = draw; $("rf").onchange = draw; $("addUser").onclick = addUser;
  $("view").onchange = async ev => {
    const t = ev.target, u = us.find(x => x.id === t.dataset.id);
    if (!u) return;
    const k = t.dataset.k, prev = u[k] ?? (k === "status" ? "active" : k === "role" ? "pending" : "");
    if (u.id === me.id && ((k === "role" && t.value !== "superadmin") || (k === "status" && t.value !== "active"))) { t.value = prev; return alert("You can't remove your own Super Admin access or disable your own account. Ask another Super Admin."); }
    try {
      await save(u, { [k]: t.value }); toast("Saved ✓");
      if ((k === "role" && (prev === "pending" || t.value === "pending")) || (k === "status" && (prev === "rejected" || t.value === "rejected"))) users();
    } catch (x) { t.value = prev; alert("Could not save: " + x.message); }
  };
}

// Super Admin creates STAFF accounts (students are created by the Registrar through Admissions)
function addUser() {
  const md = $("modal"); md.hidden = false;
  const o = (v, l) => `<option value="${e(v)}">${e(l)}</option>`;
  md.innerHTML = `<form class="card"><h3>Create account</h3>
   <p class="mu">For staff and officers. A temporary password is generated for you to hand over; the person must choose their own password at first login. <b>Students</b> get their accounts from the Registrar's Office (Admissions page).</p>
   <div><label>Full name *</label><input name="name" required></div>
   <div><label>Email *</label><input name="email" type="email" required></div>
   <div><label>Role *</label><select name="role">${ROLES.filter(r => r !== "pending" && r !== "student").map(r => o(r, ROLE_LABEL[r])).join("")}</select></div>
   <div><label>Department (chairpersons / faculty)</label><select name="department"><option value="">—</option>${D.map(d => o(d, d)).join("")}</select></div>
   <div><label>Club ID (club advisers)</label><input name="clubId"></div>
   <small class="mu" id="aumsg"></small>
   <div class="row"><button type="button" id="cx">Cancel</button><button class="pri">Create account</button></div></form>`;
  $("cx").onclick = () => md.hidden = true;
  md.firstChild.onsubmit = async ev => {
    ev.preventDefault();
    const f = ev.target.elements, btn = ev.submitter, name = f.name.value.trim();
    if (f.role.value === "chair" && !f.department.value) return $("aumsg").textContent = "A Department Chairperson needs a department.";
    if (f.role.value === "adviser" && !f.clubId.value.trim()) return $("aumsg").textContent = "A Club Adviser needs a Club ID.";
    btn.disabled = true; $("aumsg").textContent = "Creating…";
    try {
      const c = await makeAccount({ name, email: f.email.value, role: f.role.value, department: f.department.value, clubId: f.clubId.value.trim() });
      users(); showCreds(c, name);
    } catch (x) { $("aumsg").textContent = (x.code || "") + " – " + x.message; btn.disabled = false; }
  };
}

// =====================================================================
// ACCESS CONTROL (Super Admin): give or take away module access per user type (role)
// =====================================================================
let accRole = "registrar";
const CFG_ROLES = ["registrar", "cashier", "dean", "hr", "scholarship", "admin", "faculty", "chair", "adviser"];
const LVL_LABEL = { none: "No access", view: "View only", edit: "Can add / edit" };
async function access() {
  try { const c = await getDoc(doc(db, "config", "access")); grants = c.exists() ? (c.data().grants || {}) : {}; } catch (x) {}
  const gm = M.filter(m => !["users", "access", "curr"].includes(m.id));
  const render = () => {
    const mine = Object.keys(grants).filter(k => k.startsWith(accRole + "__")).length;
    $("view").innerHTML = `<div class="bar"><div class="grow"><label class="mu small">User type (role)</label><select id="ar">${CFG_ROLES.map(r => `<option value="${r}" ${r === accRole ? "selected" : ""}>${e(ROLE_LABEL[r])}</option>`).join("")}</select></div>${mine ? `<button class="ghost" id="rst">↺ Reset ${mine} change${mine > 1 ? "s" : ""} to default</button>` : ""}</div>
      <div class="card note">Choose a user type, then set what they can do in each module. <b>Default</b> is what the role normally gets. Changes apply to everyone with that role the next time they log in or refresh.${["faculty", "chair", "adviser"].includes(accRole) ? "<br>⚠ " + e(ROLE_LABEL[accRole]) + " normally sees only their own records in a module. Giving <b>View</b> or <b>Can edit</b> shows <b>all</b> records of that module." : ""}</div>` +
      tbl(["Module", "Default for this role", "Access"], gm.map(m => {
        const dv = defLvl(accRole, m), cv = grants[accRole + "__" + m.id] || "default", viewOnly = !m.c;
        return `<tr class="${cv !== "default" ? "chg" : ""}"><td data-l="Module">${m.i} ${e(m.t)}</td><td data-l="Default for this role">${LVL_LABEL[dv]}</td><td data-l="Access"><select data-m="${m.id}"><option value="default" ${cv === "default" ? "selected" : ""}>Default (${LVL_LABEL[dv]})</option><option value="none" ${cv === "none" ? "selected" : ""}>${LVL_LABEL.none}</option><option value="view" ${cv === "view" ? "selected" : ""}>${LVL_LABEL.view}</option>${viewOnly ? "" : `<option value="edit" ${cv === "edit" ? "selected" : ""}>${LVL_LABEL.edit}</option>`}</select></td></tr>`;
      }).join(""));
    if ($("rst")) $("rst").onclick = async () => {
      if (!confirm("Reset all access changes for " + ROLE_LABEL[accRole] + " back to default?")) return;
      const patch = {}; Object.keys(grants).filter(k => k.startsWith(accRole + "__")).forEach(k => patch[k] = deleteField());
      try { await setDoc(doc(db, "config", "access"), { grants: patch }, { merge: true }); Object.keys(patch).forEach(k => delete grants[k]); toast("Reset ✓"); render(); } catch (x) { alert("Could not save: " + x.message); }
    };
  };
  $("view").onchange = async ev => {
    const t = ev.target;
    if (t.id === "ar") { accRole = t.value; return render(); }
    if (!t.dataset.m) return;
    const key = accRole + "__" + t.dataset.m;
    try {
      await setDoc(doc(db, "config", "access"), { grants: { [key]: t.value === "default" ? deleteField() : t.value } }, { merge: true });
      if (t.value === "default") delete grants[key]; else grants[key] = t.value;
      toast("Saved ✓"); render();
    } catch (x) { alert("Could not save: " + x.message); render(); }
  };
  render();
}

// =====================================================================
// ADMISSIONS (Registrar): full application form + clear list with filters
// =====================================================================
const STRANDS = ["STEM", "ABM", "HUMSS", "GAS", "TVL", "Arts and Design", "Sports", "Other"];
const REQ_ALL = ["PSA Birth Certificate", "Form 138 / SHS Report Card", "Good Moral Certificate", "2x2 ID Photos"];
const REQ_TRF = ["Transcript of Records (TOR)", "Honorable Dismissal / Transfer Credential"];
const short = d => String(d || "").replace("Department of ", "");

async function admissions() {
  const m = mods.find(x => x.id === "admissions"), w = can(m), rows = await list(m);
  let progs = []; try { progs = (await getDocs(collection(db, "programs"))).docs.map(d => d.data()); } catch (x) {}
  let tab = "All";
  const TABS = ["All", "Pending", "Admitted", "Rejected"];
  $("view").innerHTML = `<div class="tabs" id="at"></div><div class="bar"><input id="q" placeholder="Filter by name, program, app no. or email…"><select id="df" class="fit"><option value="">All departments</option>${D.map(d => `<option value="${e(d)}">${e(short(d))}</option>`).join("")}</select>${w ? '<button class="pri" id="add">＋ New admission</button>' : ""}</div>` +
    tbl(["App No.", "Applicant", "Type", "Department", "Program", "Entry", "Status", ""], "");
  const draw = () => {
    const q = $("q").value.toLowerCase(), df = $("df").value;
    $("at").innerHTML = TABS.map(t => `<button data-t="${t}" class="${t === tab ? "on" : ""}">${t} <b>${t === "All" ? rows.length : rows.filter(r => (r.status || "Pending") === t).length}</b></button>`).join("");
    const vis = rows.filter(r => (tab === "All" || (r.status || "Pending") === tab) && (!df || r.dept === df) && JSON.stringify(r).toLowerCase().includes(q));
    $("view").querySelector("tbody").innerHTML = vis.map(r => `<tr data-id="${r.id}">
      <td data-l="App No."><span class="mu">${e(r.appNo || "—")}</span></td><td data-l="Applicant"><b>${e(r.name)}</b></td>
      <td data-l="Type">${e(r.type || "Freshman")}</td><td data-l="Department">${e(short(r.dept))}</td><td data-l="Program">${e(r.program)}</td>
      <td data-l="Entry">${e((r.yearLevel || "") + (r.entryTerm ? " · " + r.entryTerm : ""))}</td>
      <td data-l="Status"><span class="pill ${e((r.status || "Pending").toLowerCase())}">${e(r.status || "Pending")}</span>${r.accountUid ? ' <span class="pill admitted" title="Login account created">🔑</span>' : ""}</td>
      <td data-l=""><button class="mini">${w ? "Open / Edit" : "View"}</button></td></tr>`).join("") || `<tr><td class="mu">No applications found.</td></tr>`;
  };
  draw();
  $("at").onclick = ev => { const b = ev.target.closest("button"); if (b) { tab = b.dataset.t; draw(); } };
  $("q").oninput = draw; $("df").onchange = draw;
  if (w) {
    $("add").onclick = () => admForm(null, rows, progs);
    $("view").querySelector("tbody").onclick = ev => { const tr = ev.target.closest("tr[data-id]"); if (tr) admForm(rows.find(r => r.id === tr.dataset.id), rows, progs); };
  }
}

function admForm(row, rows, progs = []) {
  const y = new Date().getFullYear();
  const r = { type: "Freshman", yearLevel: "1st Year", entryTerm: "1st Trimester", schoolYear: `${y}-${y + 1}`, nationality: "Filipino", status: "Pending", ...row };
  const md = $("modal"), v = k => e(r[k]);
  const inp = (k, l, o = {}) => `<div class="${o.c || ""}"><label>${l}${o.req ? " *" : ""}</label><input name="${k}" type="${o.t || "text"}" value="${v(k)}" ${o.req ? "required" : ""} ${o.x || ""}></div>`;
  const sl = (k, l, list, o = {}) => `<div><label>${l}${o.req ? " *" : ""}</label><select name="${k}" ${o.req ? "required" : ""}>${o.ph ? `<option value="">${o.ph}</option>` : ""}${list.map(x => `<option ${r[k] === x ? "selected" : ""}>${e(x)}</option>`).join("")}</select></div>`;
  const chk = a => a.map(x => `<label class="ck"><input type="checkbox" name="reqs" value="${e(x)}" ${(r.reqs || []).includes(x) ? "checked" : ""}> ${e(x)}</label>`).join("");
  md.hidden = false;
  md.innerHTML = `<form class="card wide"><h3>${row ? "Application " + e(r.appNo || "") + " — " + e(r.name) : "New admission application"}</h3>
   <fieldset><legend>1 · Admission details</legend><div class="g2">
     ${sl("type", "Applicant type", ["Freshman", "Transferee"], { req: 1 })}
     ${sl("dept", "Department", D, { req: 1, ph: "Select department…" })}
     <div><label>Program / course *</label><select name="program" required></select></div>
     ${sl("yearLevel", "Year level entering", ["1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year"], { req: 1 })}
     ${sl("entryTerm", "Entry term", T, { req: 1 })}
     ${inp("schoolYear", "School year", { req: 1, x: 'placeholder="2026-2027"' })}
   </div></fieldset>
   <fieldset><legend>2 · Personal information</legend><div class="g2">
     ${inp("lastName", "Last name", { req: 1 })}${inp("firstName", "First name", { req: 1 })}
     ${inp("middleName", "Middle name")}${inp("suffix", "Suffix (Jr., III …)")}
     ${sl("sex", "Sex", ["Female", "Male"], { req: 1, ph: "Select…" })}${inp("birthDate", "Date of birth", { t: "date", req: 1 })}
     ${inp("birthPlace", "Place of birth")}${sl("civilStatus", "Civil status", ["Single", "Married", "Other"])}
     ${inp("nationality", "Nationality")}${inp("lrn", "LRN (Learner Reference No.)", { x: 'inputmode="numeric" maxlength="12"' })}
   </div></fieldset>
   <fieldset><legend>3 · Contact and parent / guardian</legend><div class="g2">
     ${inp("mobile", "Mobile number", { req: 1, t: "tel" })}${inp("email", "Student's email (their login will be created with it)", { req: 1, t: "email", x: r.accountUid ? "readonly" : "" })}
     ${inp("address", "Home address (house no., street, barangay)", { req: 1, c: "full" })}
     ${inp("city", "City / municipality")}${inp("province", "Province")}
     ${inp("guardianName", "Parent / guardian name", { req: 1 })}${inp("guardianRelation", "Relationship")}${inp("guardianMobile", "Guardian mobile number")}
   </div></fieldset>
   <fieldset><legend>4 · Senior High School</legend><div class="g2">
     ${inp("shsName", "Senior High School graduated from", { req: 1, c: "full" })}
     ${sl("shsStrand", "Strand", STRANDS, { ph: "Select…" })}${inp("shsYear", "Year graduated", { req: 1, t: "number", x: `min="1990" max="${y + 1}"` })}
     ${inp("shsAve", "General average (optional)", { t: "number", x: 'step="any" min="0" max="100"' })}
   </div></fieldset>
   <fieldset id="trf"><legend>5 · Previous college (transferees only)</legend><div class="g2">
     ${inp("prevSchool", "College / university transferring from", { c: "full" })}
     ${inp("prevProgram", "Program taken")}${inp("prevLastTerm", "Last term attended (e.g. 2nd Sem AY 2025-2026)")}
     ${inp("prevUnits", "Units earned (if known)", { t: "number", x: 'step="any" min="0"' })}${inp("prevReason", "Reason for transfer")}
   </div></fieldset>
   <fieldset><legend>Requirements submitted</legend><div class="ckg">${chk(REQ_ALL)}</div><div class="ckg" id="trq">${chk(REQ_TRF)}</div></fieldset>
   <fieldset><legend>Registrar</legend><div class="g2">
     ${sl("status", "Application status", ["Pending", "Admitted", "Rejected"], { req: 1 })}${inp("studentNo", "Student number (auto-generated if left blank)")}
     ${inp("remarks", "Registrar's remarks", { c: "full" })}
     ${r.accountUid ? `<div class="card note ok full">🔑 Student account exists: <b>${e(r.accountEmail || r.email)}</b> <button type="button" class="mini" id="rsp">✉ Email password-reset link</button><small class="mu" id="rspm"></small></div>` : `<div class="card note full">Press <b>Admit &amp; create account</b> to admit this applicant. ONE-AKIC will create the student's login with the email above and show you a temporary password to hand over. The student must choose their own password at first login.</div>`}
   </div></fieldset>
   <div class="row sticky"><button type="button" id="cx">Cancel</button>${row ? '<button type="button" id="del" class="danger">Delete</button>' : ""}<button class="${r.accountUid ? "pri" : ""}">Save application</button>${r.accountUid ? "" : '<button class="pri" id="adm">✓ Admit &amp; create account</button>'}</div></form>`;
  const fm = md.firstChild, el = fm.elements;
  const sync = () => {
    const t = el.type.value === "Transferee";
    $("trf").hidden = !t; $("trq").hidden = !t; el.prevSchool.required = t;
    const d = el.dept.value, keep = el.program.value || (d === r.dept ? r.program : "");
    const names = progs.filter(p => p.dept === d).map(p => p.name).sort(); if (keep && d === r.dept && !names.includes(keep)) names.push(keep);
    el.program.innerHTML = `<option value="">${!d ? "Select department first…" : names.length ? "Select program…" : "No programs yet — the Dean's Office must add them"}</option>` + names.map(n => `<option ${n === keep ? "selected" : ""}>${e(n)}</option>`).join("");
  };
  if ($("rsp")) $("rsp").onclick = async () => { try { await sendPasswordResetEmail(auth, r.accountEmail || r.email); $("rspm").textContent = " Sent ✓"; } catch (x) { $("rspm").textContent = " " + x.code; } };
  el.type.onchange = el.dept.onchange = sync; sync();
  $("cx").onclick = () => md.hidden = true;
  if (row) $("del").onclick = async () => { if (confirm("Delete this application permanently?")) { await deleteDoc(doc(db, "admissions", row.id)); md.hidden = true; show(cur); } };
  fm.onsubmit = async ev => {
    ev.preventDefault();
    const admit = ev.submitter?.id === "adm", d = {}, t = el.type.value === "Transferee";
    ["type", "dept", "program", "yearLevel", "entryTerm", "schoolYear", "lastName", "firstName", "middleName", "suffix", "sex", "birthDate", "birthPlace", "civilStatus", "nationality", "lrn", "mobile", "email", "address", "city", "province", "guardianName", "guardianRelation", "guardianMobile", "shsName", "shsStrand", "status", "studentNo", "remarks"].forEach(k => d[k] = el[k].value.trim());
    d.email = d.email.toLowerCase();
    if (admit) { d.status = "Admitted"; if (!d.studentNo) d.studentNo = y + "-" + Math.floor(10000 + Math.random() * 90000); }
    d.shsYear = +el.shsYear.value; d.shsAve = el.shsAve.value === "" ? "" : +el.shsAve.value;
    ["prevSchool", "prevProgram", "prevLastTerm", "prevReason"].forEach(k => d[k] = t ? el[k].value.trim() : "");
    d.prevUnits = t && el.prevUnits.value !== "" ? +el.prevUnits.value : "";
    d.reqs = [...fm.querySelectorAll("input[name=reqs]:checked")].map(x => x.value);
    d.name = `${d.lastName}, ${d.firstName} ${d.middleName} ${d.suffix}`.replace(/\s+/g, " ").trim();
    if (!row && rows.some(x => (d.email && x.email === d.email) || (d.lrn && x.lrn === d.lrn)) && !confirm("An application with the same email or LRN already exists. Save another one anyway?")) return;
    const miss = [...REQ_ALL, ...(t ? REQ_TRF : [])].filter(x => !d.reqs.includes(x));
    if (d.status === "Admitted" && miss.length && !confirm("These requirements are not marked as submitted:\n• " + miss.join("\n• ") + "\n\nAdmit anyway?")) return;
    let c = null;
    try {
      if (admit) {
        if (!confirm(`Admit ${d.name} and create a login for ${d.email}?`)) return;
        ev.submitter.disabled = true;
        c = await makeAccount({ name: d.name, email: d.email, role: "student", department: d.dept, program: d.program, studentNo: d.studentNo });
        Object.assign(d, { accountUid: c.uid, accountEmail: c.email, accountCreatedAt: serverTimestamp() });
      }
      if (row) await setDoc(doc(db, "admissions", row.id), d, { merge: true });
      else await addDoc(collection(db, "admissions"), { ...d, appNo: "ADM-" + String(y).slice(2) + "-" + Math.floor(1000 + Math.random() * 9000), createdAt: serverTimestamp(), by: me.id });
      md.hidden = true; show(cur);
      if (c) showCreds(c, d.name); else toast("Application saved ✓");
    } catch (x) {
      if (ev.submitter) ev.submitter.disabled = false;
      if (c) { md.hidden = true; show(cur); showCreds(c, d.name); alert("The login was created but saving the application failed (" + x.message + "). Give the student the details shown, then open the application and save it again."); }
      else alert(x.code === "auth/email-already-in-use" ? "That email already has a ONE-AKIC login. Use a different email, or ask the Super Admin to check Users & Access." : "Not allowed or failed: " + x.message);
    }
  };
}

const X = { dash, curr, cash, users, admissions, access };
async function show(id) {
  const m = mods.find(x => x.id === id) || mods[0]; cur = m?.id;
  document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.dataset.id === cur));
  if (!m) { $("title").textContent = "Awaiting access"; $("view").innerHTML = `<div class="card stat"><b>Account pending</b><span>A Super Admin must assign your role before you can use ONE-AKIC.</span></div>`; return; }
  $("title").textContent = m.t; $("view").onchange = null; $("view").innerHTML = '<p class="mu">Loading…</p>';
  try { await (m.x ? X[m.x]() : grid(m)); } catch (x) { $("view").innerHTML = `<p class="danger">Error: ${e(x.message)}</p>`; }
}

// ---- Auth & boot
$("login").onclick = () => { $("msg").textContent = "Please wait…"; si(auth, $("email").value.trim(), $("password").value).then(() => $("msg").textContent = "").catch(x => { $("msg").textContent = x.code + " – " + x.message; }); };
$("fp").onclick = async ev => {
  ev.preventDefault(); const em = $("email").value.trim();
  if (!em) return $("msg").textContent = "Type your email above first, then click “Forgot password?”.";
  try { await sendPasswordResetEmail(auth, em); $("msg").textContent = "If that email has an account, a reset link is on its way. Check your inbox and spam folder."; } catch (x) { $("msg").textContent = x.code + " – " + x.message; }
};
$("ttl").textContent = "Log in to your account";
$("password").onkeydown = ev => { if (ev.key === "Enter") $("login").click(); };

// Change password (forced = first login with a temporary password)
function pwDialog(forced) {
  return new Promise(res => {
    const md = $("modal"); md.hidden = false; lockModal = forced;
    md.innerHTML = `<form class="card"><h3>${forced ? "Choose your own password" : "Change password"}</h3>${forced ? '<p class="mu">You are using a temporary password. Please set a new one to continue.</p>' : ""}
      <div><label>${forced ? "Temporary password" : "Current password"}</label><input name="cur" type="password" required autocomplete="current-password"></div>
      <div><label>New password (at least 8 characters)</label><input name="n1" type="password" minlength="8" required autocomplete="new-password"></div>
      <div><label>Repeat new password</label><input name="n2" type="password" minlength="8" required autocomplete="new-password"></div>
      <small class="mu" id="pwm"></small>
      <div class="row">${forced ? '<button type="button" id="pwo">Log out</button>' : '<button type="button" id="cx">Cancel</button>'}<button class="pri">Save password</button></div></form>`;
    if (forced) $("pwo").onclick = () => { lockModal = false; md.hidden = true; signOut(auth); res(false); };
    else $("cx").onclick = () => { md.hidden = true; res(false); };
    md.firstChild.onsubmit = async ev => {
      ev.preventDefault();
      const f = ev.target.elements, btn = ev.submitter;
      if (f.n1.value !== f.n2.value) return $("pwm").textContent = "The two new passwords do not match.";
      if (f.n1.value === f.cur.value) return $("pwm").textContent = "The new password must be different from the old one.";
      btn.disabled = true; $("pwm").textContent = "Saving…";
      try {
        await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, f.cur.value));
        await updatePassword(auth.currentUser, f.n1.value);
        if (me.mustChangePassword) { await setDoc(doc(db, "users", me.id), { mustChangePassword: false }, { merge: true }); me.mustChangePassword = false; }
        lockModal = false; md.hidden = true; toast("Password changed ✓"); res(true);
      } catch (x) {
        btn.disabled = false;
        $("pwm").textContent = ["auth/invalid-credential", "auth/wrong-password"].includes(x.code) ? "The " + (forced ? "temporary" : "current") + " password is not correct." : x.code + " – " + x.message;
      }
    };
  });
}
$("pw").onclick = () => pwDialog(false);
$("logout").onclick = () => signOut(auth);
const setTheme = t => { document.documentElement.dataset.theme = t; localStorage.th = t; };
setTheme(localStorage.th || "dark");
$("theme").onclick = $("theme0").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
$("modal").onclick = ev => { if (ev.target.id === "modal" && !lockModal) $("modal").hidden = true; };
window.onhashchange = () => me && show(location.hash.slice(1));

onAuthStateChanged(auth, async u => { try {
  $("auth").hidden = !!u; $("app").hidden = !u;
  if (!u) { me = null; return; }
  const ref = doc(db, "users", u.uid);
  let s = await getDoc(ref);
  if (!s.exists()) { alert("This login has no ONE-AKIC profile. Students are enrolled by the Registrar's Office; staff accounts are created by the Super Admin. Please contact the school."); return signOut(auth); }
  me = { id: u.uid, ...s.data() };
  if (me.status === "disabled") { alert("Your account is disabled. Please contact the school administrator."); return signOut(auth); }
  if (me.status === "rejected") { alert("This account is not active. Please contact the school administrator."); return signOut(auth); }
  if (me.role === "pending") { alert("Your account has no role yet. Please contact the school administrator."); return signOut(auth); }
  if (me.mustChangePassword && !(await pwDialog(true))) return;
  try { const c = await getDoc(doc(db, "config", "access")); grants = c.exists() ? (c.data().grants || {}) : {}; } catch (x) { grants = {}; }
  mods = M.filter(m => lvl(m) !== "none");
  $("who").textContent = `${me.name} · ${me.role}`;
  $("nav").innerHTML = `<h1>ONE-<b>AKIC</b></h1>` + mods.map(m => `<a href="#${m.id}" data-id="${m.id}"><span>${m.i}</span>${e(m.t)}</a>`).join("");
  if (isSuper()) getDocs(query(collection(db, "users"), where("role", "==", "pending"))).then(r => setBadge(r.docs.filter(d => d.data().status !== "rejected").length)).catch(() => {});
  show(location.hash.slice(1));
} catch (x) { alert("Startup error: " + x.message); console.error(x); } });
