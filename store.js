import { firebaseConfig } from './config.js';
const EMAIL = u => u + '@sitio-palmeirinha.app';
export const teste = !firebaseConfig.apiKey;
export const limparUsuario = u => String(u).trim().toLowerCase().normalize('NFD').replace(/[^a-z0-9._-]/g, '');

function local() {
  const K = 'sitio-teste';
  let db = { cfg: null, usuarios: {} }, atual = null, onUser = () => {};
  try { db = JSON.parse(localStorage.getItem(K)) || db; atual = localStorage.getItem(K + '-u'); } catch {}
  const subs = [];
  const salvar = () => { try { localStorage.setItem(K, JSON.stringify(db)); } catch {} subs.forEach(f => f()); };
  const entrar = id => { atual = id; try { id ? localStorage.setItem(K + '-u', id) : localStorage.removeItem(K + '-u'); } catch {} onUser(id ? db.usuarios[id] : null); };
  return {
    async temCadastro() { return !!db.cfg; },
    aoMudarUsuario(f) { onUser = f; f(atual ? db.usuarios[atual] || null : null); },
    async primeiro(u, senha, nome) { db.cfg = { dono: u, gestao: [u] }; db.usuarios[u] = { id: u, usuario: u, senha, nome, perfil: 'gestao', ativo: true }; salvar(); entrar(u); },
    async login(u, senha) { const x = db.usuarios[u]; if (!x || x.senha !== senha || !x.ativo) throw new Error('login'); entrar(u); },
    async sair() { entrar(null); },
    async config() { return db.cfg; },
    async criar(u, senha, nome, perfil) {
      if (db.usuarios[u]) throw new Error('existe');
      if (perfil === 'gestao') { if (db.cfg.gestao.length >= 3) throw new Error('limite'); db.cfg.gestao.push(u); }
      db.usuarios[u] = { id: u, usuario: u, senha, nome, perfil, ativo: true }; salvar();
    },
    async ativar(x, ativo) {
      if (x.perfil === 'gestao') { if (ativo && db.cfg.gestao.length >= 3) throw new Error('limite'); db.cfg.gestao = db.cfg.gestao.filter(i => i !== x.id); if (ativo) db.cfg.gestao.push(x.id); }
      db.usuarios[x.id].ativo = ativo; salvar();
    },
    observar(col, f) { const g = () => f(Object.entries(db[col] || {}).map(([id, d]) => ({ ...d, id }))); subs.push(g); g(); return () => subs.splice(subs.indexOf(g), 1); },
    async gravar(col, id, d) { (db[col] ||= {})[id || crypto.randomUUID()] = d; salvar(); },
    async apagar(col, id) { delete (db[col] || {})[id]; salvar(); }
  };
}

async function nuvem() {
  const V = 'https://www.gstatic.com/firebasejs/10.12.5/';
  const [A, Au, F] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(V + 'firebase-' + m + '.js')));
  const app = A.initializeApp(firebaseConfig), auth = Au.getAuth(app), db = F.getFirestore(app);
  const ref = (c, i) => F.doc(db, c, i), ler = async (c, i) => (await F.getDoc(ref(c, i))).data();
  let montando = false, onUser = () => {};
  const avisar = async u => {
    if (!u) return onUser(null);
    const d = await ler('usuarios', u.uid).catch(() => null);
    if (d && d.ativo) onUser({ ...d, id: u.uid }); else { await Au.signOut(auth); }
  };
  return {
    async temCadastro() { return !!(await ler('sistema', 'config')); },
    aoMudarUsuario(f) { onUser = f; Au.onAuthStateChanged(auth, u => { if (!montando) avisar(u); }); },
    async primeiro(u, senha, nome) {
      montando = true;
      try {
        let c;
        try { c = await Au.createUserWithEmailAndPassword(auth, EMAIL(u), senha); }
        catch (e) { if (e.code !== 'auth/email-already-in-use') throw e; c = await Au.signInWithEmailAndPassword(auth, EMAIL(u), senha); }
        const b = F.writeBatch(db), id = c.user.uid;
        b.set(ref('sistema', 'config'), { dono: id, gestao: [id] });
        b.set(ref('usuarios', id), { usuario: u, nome, perfil: 'gestao', ativo: true });
        await b.commit(); await avisar(c.user);
      } finally { montando = false; }
    },
    async login(u, senha) { await Au.signInWithEmailAndPassword(auth, EMAIL(u), senha); },
    async sair() { await Au.signOut(auth); },
    async config() { return ler('sistema', 'config'); },
    async criar(u, senha, nome, perfil) {
      const cfg = await ler('sistema', 'config');
      if (perfil === 'gestao' && cfg.gestao.length >= 3) throw new Error('limite');
      // segunda instância: cria a conta sem deslogar quem está cadastrando
      const outro = A.initializeApp(firebaseConfig, 'cad' + Date.now()), a2 = Au.initializeAuth(outro, { persistence: Au.inMemoryPersistence });
      try {
        const c = await Au.createUserWithEmailAndPassword(a2, EMAIL(u), senha), b = F.writeBatch(db);
        b.set(ref('usuarios', c.user.uid), { usuario: u, nome, perfil, ativo: true });
        if (perfil === 'gestao') b.update(ref('sistema', 'config'), { gestao: F.arrayUnion(c.user.uid) });
        await b.commit();
      } finally { await A.deleteApp(outro); }
    },
    async ativar(x, ativo) {
      const b = F.writeBatch(db);
      if (x.perfil === 'gestao') {
        if (ativo && (await ler('sistema', 'config')).gestao.length >= 3) throw new Error('limite');
        b.update(ref('sistema', 'config'), { gestao: (ativo ? F.arrayUnion : F.arrayRemove)(x.id) });
      }
      b.update(ref('usuarios', x.id), { ativo }); await b.commit();
    },
    observar(col, f, erro) { return F.onSnapshot(F.collection(db, col), s => f(s.docs.map(d => ({ ...d.data(), id: d.id }))), erro); },
    async gravar(col, id, d) { await F.setDoc(id ? ref(col, id) : F.doc(F.collection(db, col)), d); },
    async apagar(col, id) { await F.deleteDoc(ref(col, id)); }
  };
}
export const criarStore = async () => teste ? local() : nuvem();
