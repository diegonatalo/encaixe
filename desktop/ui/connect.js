// @ts-check
const SITE = "https://dn-encaixe.vercel.app";
const TIMEOUT = 15_000;

const title = /** @type {HTMLElement} */ (document.querySelector("h1"));
const text = /** @type {HTMLElement} */ (document.querySelector("p"));
const retry = /** @type {HTMLButtonElement} */ (document.querySelector("button"));

const showOffline = () => {
  title.textContent = "Sem conexão";
  text.textContent = "O Encaixe precisa de internet para abrir a sua agenda. Confira a rede e tente de novo.";
  retry.hidden = false;
  retry.focus();
};

/** Só abre o site depois que ele responde: sem rede, a janela mostraria o erro do navegador. */
const connect = async () => {
  title.textContent = "Abrindo o Encaixe…";
  text.textContent = "";
  retry.hidden = true;
  try {
    await fetch(`${SITE}/icon.svg`, { mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
    location.replace(`${SITE}/app`);
  } catch {
    showOffline();
  }
};

retry.addEventListener("click", connect);
window.addEventListener("online", connect);

// O app volta para cá com este endereço quando o site cai no meio do uso (src-tauri/src/offline.rs).
if (location.hash === "#sem-conexao") showOffline();
else connect();
