import { firebaseConfig } from './config.js';
// n > 1: nome de usuário reaproveitado depois de um cadastro apagado
const EMAIL = (u, n = 1) => u + (n > 1 ? '+' + n : '') + '@sitio-palmeirinha.app';
const VEZES = 6;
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
    async login(u, senha) { const x = Object.values(db.usuarios).find(y => y.usuario === u); if (!x || x.senha !== senha || !x.ativo) throw new Error('login'); entrar(x.id); },
    async sair() { entrar(null); },
    async config() { return db.cfg; },
    async criar(u, senha, nome, perfil) {
      const id = db.usuarios[u] ? u + Date.now() : u;
      if (perfil === 'gestao') { if (db.cfg.gestao.length >= 3) throw new Error('limite'); db.cfg.gestao.push(id); }
      db.usuarios[id] = { id, usuario: u, senha, nome, perfil, ativo: true }; salvar();
    },
    async ativar(x, ativo) {
      if (x.perfil === 'gestao') { if (ativo && db.cfg.gestao.length >= 3) throw new Error('limite'); db.cfg.gestao = db.cfg.gestao.filter(i => i !== x.id); if (ativo) db.cfg.gestao.push(x.id); }
      db.usuarios[x.id].ativo = ativo; salvar();
    },
    async permitirApagarDia(x, v) { db.usuarios[x.id].apagaDia = v; salvar(); },
    async remover(x) { delete db.usuarios[x.id]; salvar(); },
    async conferirSenha(senha) { if (db.usuarios[atual].senha !== senha) throw new Error('senha'); },
    async trocarSenha(velha, nova) { if (db.usuarios[atual].senha !== velha) throw new Error('senha'); db.usuarios[atual].senha = nova; salvar(); },
    async listar(col) { return Object.entries(db[col] || {}).map(([id, d]) => ({ ...d, id })); },
    observar(col, f) { const g = () => f(Object.entries(db[col] || {}).map(([id, d]) => ({ ...d, id }))); subs.push(g); g(); return () => subs.splice(subs.indexOf(g), 1); },
    async gravar(col, id, d) { (db[col] ||= {})[id || crypto.randomUUID()] = d; salvar(); },
    async gravarNet(col, id, d) { if (!navigator.onLine) throw new Error('rede'); return this.gravar(col, id, d); },
    async apagar(col, id) { delete (db[col] || {})[id]; salvar(); }
  };
}

async function nuvem() {
  const V = 'https://www.gstatic.com/firebasejs/10.12.5/';
  const [A, Au, F] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(V + 'firebase-' + m + '.js')));
  const app = A.initializeApp(firebaseConfig), auth = Au.getAuth(app), db = (() => { try { return F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); } catch { return F.getFirestore(app); } })();
  const solto = p => { p.catch(() => {}); return navigator.onLine === false ? Promise.resolve() : Promise.race([p, new Promise(ok => setTimeout(ok, 2500))]); };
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
    async login(u, senha) {
      montando = true;
      try {
        for (let n = 1; n <= VEZES; n++) {
          let c;
          try { c = await Au.signInWithEmailAndPassword(auth, EMAIL(u, n), senha); }
          catch (e) { if (['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(e.code)) continue; throw e; }
          const d = await ler('usuarios', c.user.uid).catch(() => null);
          if (d && d.ativo) return await avisar(c.user);
          await Au.signOut(auth);
        }
        throw new Error('login');
      } finally { montando = false; }
    },
    async sair() { await Au.signOut(auth); },
    async config() { return ler('sistema', 'config'); },
    async criar(u, senha, nome, perfil) {
      const cfg = await ler('sistema', 'config');
      if (perfil === 'gestao' && cfg.gestao.length >= 3) throw new Error('limite');
      // segunda instância: cria a conta sem deslogar quem está cadastrando
      const outro = A.initializeApp(firebaseConfig, 'cad' + Date.now()), a2 = Au.initializeAuth(outro, { persistence: Au.inMemoryPersistence });
      try {
        let c;
        for (let n = 1; !c; n++) {
          try { c = await Au.createUserWithEmailAndPassword(a2, EMAIL(u, n), senha); }
          catch (e) { if (e.code !== 'auth/email-already-in-use' || n >= VEZES) throw e; }
        }
        const b = F.writeBatch(db);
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
    async permitirApagarDia(x, v) { await F.updateDoc(ref('usuarios', x.id), { apagaDia: v }); },
    async remover(x) { await F.deleteDoc(ref('usuarios', x.id)); },
    async conferirSenha(senha) { await Au.reauthenticateWithCredential(auth.currentUser, Au.EmailAuthProvider.credential(auth.currentUser.email, senha)); },
    async trocarSenha(velha, nova) { await Au.reauthenticateWithCredential(auth.currentUser, Au.EmailAuthProvider.credential(auth.currentUser.email, velha)); await Au.updatePassword(auth.currentUser, nova); },
    async listar(col) { return (await F.getDocs(F.collection(db, col))).docs.map(d => ({ ...d.data(), id: d.id })); },
    observar(col, f, erro) { return F.onSnapshot(F.collection(db, col), s => f(s.docs.map(d => ({ ...d.data(), id: d.id }))), erro); },
    // sem internet o Firestore guarda no aparelho e envia depois; por isso não esperamos a confirmação do servidor
    async gravar(col, id, d) { await solto(F.setDoc(id ? ref(col, id) : F.doc(F.collection(db, col)), d)); },
    async apagar(col, id) { await solto(F.deleteDoc(ref(col, id))); },
    // exige confirmação do servidor (fechar o dia)
    async gravarNet(col, id, d) { if (!navigator.onLine) throw new Error('rede'); await Promise.race([F.setDoc(id ? ref(col, id) : F.doc(F.collection(db, col)), d), new Promise((_, no) => setTimeout(() => no(new Error('rede')), 12000))]); }
  };
}
export const criarStore = async () => teste ? local() : nuvem();
