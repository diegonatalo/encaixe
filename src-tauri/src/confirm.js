// Whether to close anyway. A webview that cannot ask (macOS) answers at once, and that closes the window.
(() => {
  const asked = performance.now();
  const leave = window.confirm("Há alterações que ainda não foram salvas. Fechar mesmo assim?");
  return leave || performance.now() - asked < 300;
})();
